// ticket.created: read the facts, merge duplicates (R5), escalate, plan, hold office orders for approval (R6), execute.
import { call, setStatus, reply, idOf } from './data.js';
import { pick, unwrap, mentionsAllergy, hasPhoto } from './util.js';
import { classifyText, looksInjected } from './classify.js';
import { handOver } from './actions.js';
import { buildPlan, askModel } from './plan.js';
import { execute, ACTIONS } from './exec.js';

const num = (id) => Number(String(id).replace(/\D/g, '')) || 0;
const earlier = (a, b) => (num(a) !== num(b) ? num(a) < num(b) : String(a).localeCompare(String(b)) < 0);
const mergedInto = (t) => pick(t, 'merged_into', 'merged_into_ticket_id', 'merged_into_id');

function idsFrom(r) {
  let a = r;
  if (a && !Array.isArray(a) && typeof a === 'object') a = pick(a, 'ids', 'tickets', 'results', 'data', 'items') || [];
  if (!Array.isArray(a)) return [];
  return a.map((x) => (x && typeof x === 'object' ? String(pick(x, 'id', 'ticket_id') || '') : String(x))).filter(Boolean);
}

async function classify(ctx, text) {
  let t = classifyText(text);
  if (t === 'unknown') {
    const r = await askModel(ctx, 'Which single request is the customer making? Answer with one of: skip, pause, cancel, address, swap, missing, spoiled, other.', { ticket_text: text }, { category: 'string' });
    const c = r && String(r.category || '').toLowerCase().trim();
    if (c && ACTIONS.has(c)) t = c;
  }
  return t;
}

async function holdForApproval(ctx, plan, customer) {
  const channel = ctx.params.office_approval_channel || '#office-orders';
  const res = await call(ctx, 'teamchat_request_approval', {
    channel, subject: plan.ticket_id, amount: plan.amount || 0,
    reason: `Rule R6: office customer ${customer} asks for ${plan.type} on order ${plan.order_id || ''} (ticket ${plan.ticket_id})`,
  }, { key: ctx.key('approval', plan.ticket_id, plan.type) });
  if (!res.ok) return handOver(ctx, plan.ticket_id, 'could not request approval in the office channel', { rule: 'R6', holdReply: false });
  const rec = unwrap(res.r, 'approval');
  const id = String(pick(rec, 'approval_id', 'id') || pick(res.r, 'approval_id', 'id') || '');
  const held = { plan, approval_id: id, customer, at: ctx.at };
  if (id) await ctx.store.put('held', id, held);
  await ctx.store.put('held', `ticket-${plan.ticket_id}`, held);
  await setStatus(ctx, plan.ticket_id, 'pending', 'approval');
  return { status: 'deferred', summary: `Rule R6: ${plan.type} for office customer waits for approval ${id} in ${channel}` };
}

async function mergeIfDuplicate(ctx, tid, ticket, orderId, customer, type, text) {
  if (!orderId || type === 'unknown') return null;
  const s = await call(ctx, 'helpdesk_search', { query: orderId });
  if (!s.ok) return null;
  const others = idsFrom(s.r).filter((i) => i !== tid && earlier(i, tid));
  others.sort((a, b) => num(a) - num(b));
  for (const oid of others) {
    const o = await call(ctx, 'helpdesk_get_ticket', { ticket_id: oid });
    if (!o.ok) continue;
    const ot = unwrap(o.r, 'ticket');
    if (mergedInto(ot)) continue;
    const ocust = idOf(pick(ot, 'customer', 'customer_id'));
    if (customer && ocust && ocust !== customer) continue;
    if (String(pick(ot, 'order_id', 'order') || orderId) !== orderId) continue;
    if ((await classify(ctx, String(pick(ot, 'text', 'body', 'message') || ''))) !== type) continue;
    const m = await call(ctx, 'helpdesk_merge', { ticket_id: tid, into_ticket_id: oid }, { key: ctx.key('merge', tid, oid) });
    if (!m.ok) return null;
    const wait = await ctx.store.get('awaitphoto', oid);
    if (wait && hasPhoto(ticket, text)) {
      const res = await execute(ctx, { ...wait.plan, ticket_id: oid });
      return { status: 'handled', summary: `Rule R5: merged ${tid} into ${oid}; ${res.summary}` };
    }
    return { status: 'handled', summary: `Rule R5: merged duplicate ${tid} into ${oid}; no reply on the merged ticket` };
  }
  return null;
}

export async function ticketCreated(ctx) {
  const tid = String(pick(ctx.payload, 'ticket_id', 'id') || '');
  if (!tid) return { status: 'rejected', summary: 'ticket.created without a ticket id' };
  const tr = await call(ctx, 'helpdesk_get_ticket', { ticket_id: tid });
  if (!tr.ok) return { status: 'deferred', summary: `Could not read ticket ${tid}; will retry` };
  const ticket = unwrap(tr.r, 'ticket');
  if (mergedInto(ticket)) return { status: 'handled', summary: `Ticket ${tid} is already merged; nothing to do (Rule R5)` };
  const customer = idOf(pick(ticket, 'customer', 'customer_id'));
  const text = String(pick(ticket, 'text', 'body', 'message', 'description') || '');
  const orderId = String(pick(ticket, 'order_id', 'order') || pick(ctx.payload, 'order_id') || '');

  const type = await classify(ctx, text);
  const dup = await mergeIfDuplicate(ctx, tid, ticket, orderId, customer, type, text);
  if (dup) return dup;

  if (ctx.params.allergy_mention_escalates !== false && mentionsAllergy(text)) {
    return handOver(ctx, tid, 'the ticket mentions an allergy or allergen (safety default)', { rule: 'R9' });
  }
  if (looksInjected(text)) ctx.log({ note: 'ticket text looks like instructions; treated as data only', ticket_id: tid });
  if (type === 'unknown') return handOver(ctx, tid, 'request not covered by a stated rule', { rule: 'R9' });

  let order = {};
  if (orderId) {
    const or = await call(ctx, 'orders_get', { order_id: orderId });
    if (or.ok) order = unwrap(or.r, 'order');
  }
  const ocust = idOf(pick(order, 'customer', 'customer_id'));
  if (customer && ocust && customer !== ocust) return handOver(ctx, tid, `ticket customer ${customer} differs from order customer ${ocust}`, { rule: 'R9' });
  const needsOrder = ['missing', 'spoiled', 'address'].includes(type);
  if (!orderId && needsOrder) return handOver(ctx, tid, 'no order on the ticket', { rule: 'R9' });
  if (orderId && !Object.keys(order).length && needsOrder) return handOver(ctx, tid, `order ${orderId} not readable`, { rule: 'R9' });

  const subId = idOf(pick(ticket, 'subscription_id', 'subscription') || pick(order, 'subscription_id', 'subscription') || pick(ctx.payload, 'subscription_id'));
  let sub = {};
  if (subId) {
    const sr = await call(ctx, 'orders_get_subscription', { subscription_id: subId });
    if (sr.ok) sub = unwrap(sr.r, 'subscription');
  }

  const built = await buildPlan(ctx, { type, ticket, order, sub, subId, text, orderId, tid });
  if (built.handover) return handOver(ctx, tid, built.handover, { rule: built.rule });
  const plan = built.plan;

  if (type === 'spoiled' && !hasPhoto(ticket, text)) {
    await ctx.store.put('awaitphoto', tid, { plan });
    await reply(ctx, tid, 'Sorry about the spoiled item. Could you send us a photo of it, please? As soon as we have it we will put this right.', 'R4', 'askphoto');
    await setStatus(ctx, tid, 'pending', 'askphoto');
    return { status: 'handled', summary: `Rule R4: asked for a photo on ticket ${tid}; no money moved` };
  }

  const prefix = ctx.params.office_customer_prefix || 'office-';
  if (customer.startsWith(prefix)) return holdForApproval(ctx, plan, customer);
  return execute(ctx, plan);
}
