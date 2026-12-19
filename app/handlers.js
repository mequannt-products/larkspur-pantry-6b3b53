// approval.decided, refund.settled and schedule.* handlers.
import { call, reply, setStatus, tellTeam, CARE_CHANNEL } from './data.js';
import { pick, unwrap } from './util.js';
import { execute } from './exec.js';
import { currentWeek, readLedger } from './rules.js';

const idsFrom = (r) => {
  let a = r;
  if (a && !Array.isArray(a) && typeof a === 'object') a = pick(a, 'ids', 'tickets', 'results', 'data', 'items') || [];
  if (!Array.isArray(a)) return [];
  return a.map((x) => (x && typeof x === 'object' ? String(pick(x, 'id', 'ticket_id') || '') : String(x))).filter(Boolean);
};

export async function approvalDecided(ctx) {
  const p = ctx.payload || {};
  const id = String(pick(p, 'approval_id', 'id') || '');
  if (!id) return { status: 'rejected', summary: 'approval.decided without an approval id (Rule R7)' };
  if (ctx.verified === false || ctx.signature_ok === false) return { status: 'rejected', summary: 'Signature not valid; ignored (Rule R7)' };
  const first = await ctx.store.claim('approval-seen', id, { at: ctx.at });
  if (!first) return { status: 'handled', summary: `Rule R7: approval ${id} already handled; duplicate changes nothing` };

  let status = String(pick(p, 'status', 'decision') || '').toLowerCase();
  const chk = await call(ctx, 'teamchat_get_approval', { approval_id: id });
  if (chk.ok) {
    const rec = unwrap(chk.r, 'approval');
    const s = String(pick(rec, 'status', 'decision') || '').toLowerCase();
    if (s === 'approved' || s === 'rejected') status = s;
  }
  const subject = String(pick(p, 'subject') || '');
  const held = (await ctx.store.get('held', id)) || (subject ? await ctx.store.get('held', `ticket-${subject}`) : null);
  if (!held || !held.plan) {
    await tellTeam(ctx, CARE_CHANNEL, `Approval ${id} (${status}) for ${subject} arrived but nothing is held for it (Rule R7).`, `noheld-${id}`);
    return { status: 'deferred', summary: `Rule R7: approval ${id} has no held action; passed to a person` };
  }
  const plan = held.plan;
  const tid = plan.ticket_id;
  if (status === 'approved') {
    const res = await execute(ctx, plan, { approved: true });
    return { status: res.status || 'handled', summary: `Rule R6/R7: approval ${id} approved; ${res.summary}` };
  }
  if (status === 'rejected') {
    await reply(ctx, tid, 'Thanks for your patience. Your request needs sign-off from the office team and it was not approved, so we have made no changes. One of our team will be in touch to talk it through.', 'R6', 'rejected');
    await tellTeam(ctx, CARE_CHANNEL, `Approval ${id} for ticket ${tid} was rejected (Rule R6). No action taken; please follow up.`, `rejected-${id}`);
    await setStatus(ctx, tid, 'open', 'rejected');
    return { status: 'handled', summary: `Rule R6: approval ${id} rejected; no money or order action taken, handed to a person` };
  }
  return { status: 'deferred', summary: `Rule R7: approval ${id} still ${status || 'undecided'}; waiting` };
}

export async function refundSettled(ctx) {
  const p = ctx.payload || {};
  const orderId = String(pick(p, 'order_id') || '');
  const amount = pick(p, 'amount');
  if (!orderId) return { status: 'rejected', summary: 'refund.settled without an order id' };
  if (ctx.verified === false || ctx.signature_ok === false) return { status: 'rejected', summary: 'Signature not valid; ignored' };
  const first = await ctx.store.claim('settled-seen', ctx.key('settled', orderId, amount), { at: ctx.at });
  if (!first) return { status: 'handled', summary: `Settlement for ${orderId} already recorded; nothing more to do` };
  await ctx.store.put('settlements', orderId, { orderId, amount, status: pick(p, 'status'), at: ctx.at });

  const s = await call(ctx, 'helpdesk_search', { query: orderId });
  const ids = s.ok ? idsFrom(s.r) : [];
  for (const tid of ids) {
    const t = await call(ctx, 'helpdesk_get_ticket', { ticket_id: tid });
    if (!t.ok) continue;
    const rec = unwrap(t.r, 'ticket');
    if (pick(rec, 'merged_into', 'merged_into_ticket_id', 'merged_into_id')) continue;
    const st = String(pick(rec, 'status') || '').toLowerCase();
    if (st === 'solved' || st === 'closed') return { status: 'handled', summary: `Rule R3: refund for ${orderId} settled; ticket ${tid} already ${st}` };
    await reply(ctx, tid, 'Good news: your refund has now settled and should show on your card soon.', 'R3', 'settled');
    await setStatus(ctx, tid, 'solved', 'settled');
    return { status: 'handled', summary: `Rule R3: refund for ${orderId} settled; confirmed to customer on ${tid}, no second refund` };
  }
  return { status: 'handled', summary: `Refund for ${orderId} settled and recorded; no open ticket found` };
}

export async function scheduled(ctx) {
  const kind = String(ctx.kind || '');
  if (!/packing_report/.test(kind) && !pick(ctx.payload, 'week')) {
    return { status: 'deferred', summary: `Scheduled job ${kind} is not covered by a rule; recorded for a person` };
  }
  const week = String(pick(ctx.payload, 'week') || currentWeek(ctx) || 'unknown');
  const led = await readLedger(ctx, week);
  const entries = Object.values(led);
  const by = {};
  for (const e of entries) by[e.type || 'change'] = (by[e.type || 'change'] || 0) + 1;
  const parts = ['skip', 'pause', 'swap', 'address'].map((t) => `${by[t] || 0} ${t}${t === 'address' ? ' changes' : 's'}`);
  const lines = entries.map((e) => `${e.type || 'change'} ${e.subscription || e.order || e.id || ''} (${e.rule || 'R1'})`).slice(0, 40);
  const summary = `Rule R10: packing report for ${week}. Applied before the cutoffs: ${parts.join(', ')}.${lines.length ? ` Details: ${lines.join('; ')}.` : ''}`.slice(0, 1900);
  const r = await call(ctx, 'kitchen_file_packing_report', { week, summary }, { key: ctx.key('packing-report', week) });
  if (!r.ok) return { status: 'deferred', summary: `Rule R10: could not file packing report for ${week}; will retry` };
  return { status: 'handled', summary: `Rule R10: filed packing report for ${week}` };
}
