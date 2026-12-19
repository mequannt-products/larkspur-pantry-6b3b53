// Carrying out a decided plan against the client's systems (used by tickets and by approvals).
import { call, reply, setStatus, tellTeam, addLog, CARE_CHANNEL } from './data.js';
import { pick, unwrap, money } from './util.js';

export async function handOver(ctx, ticketId, reason, { holdReply = true, rule = '' } = {}) {
  const tag = rule ? ` (Rule ${rule})` : '';
  await tellTeam(ctx, CARE_CHANNEL, `Ticket ${ticketId} needs a person${tag}: ${reason}`, `handover-${ticketId}`);
  if (holdReply) {
    await reply(ctx, ticketId, 'Thanks for getting in touch. One of our team will look at this personally and come back to you soon.', rule || 'R9', 'handover');
  }
  await setStatus(ctx, ticketId, 'open', 'handover');
  return { status: 'deferred', summary: `Handed to a person: ${reason}` };
}

export async function requestApproval(ctx, plan, customer) {
  const channel = ctx.params.office_approval_channel || '#office-orders';
  const res = await call(ctx, 'teamchat_request_approval', {
    channel, subject: plan.ticket_id, amount: plan.amount || 0,
    reason: `Rule R6: office customer ${customer} asks for ${plan.type} on order ${plan.order_id || ''} (ticket ${plan.ticket_id})`,
  }, { key: ctx.key('approval', plan.ticket_id, plan.type) });
  if (!res.ok) return null;
  const rec = unwrap(res.r, 'approval');
  const id = String(pick(rec, 'approval_id', 'id') || pick(res.r, 'approval_id', 'id') || '');
  const held = { plan, approval_id: id, customer, at: ctx.at };
  await ctx.store.put('pending', plan.ticket_id, held);
  if (id) await ctx.store.put('pendingapp', id, held);
  await setStatus(ctx, plan.ticket_id, 'pending', 'approval');
  return id || 'requested';
}

const when = (p) => (p.late
  ? `It came in after the ${p.day} box cutoff (${p.cutoffText}, Irish time), so it applies to the following week's box (week ${p.week}).`
  : `It applies to your coming ${p.day} box (week ${p.week}).`);

async function finish(ctx, plan, text, rule, summary) {
  await reply(ctx, plan.ticket_id, text, rule, plan.type);
  await setStatus(ctx, plan.ticket_id, plan.type === 'credit' && false ? 'pending' : 'solved', plan.type);
  await ctx.store.put('done', plan.ticket_id, { type: plan.type, at: ctx.at, confirmed: true });
  return { status: 'handled', summary };
}

const weekLog = (ctx, plan, extra = {}) => addLog(ctx, plan.week || 'unknown', {
  id: `${plan.ticket_id}:${plan.type}`, type: plan.type, ticket: plan.ticket_id, order: plan.order_id,
  subscription: plan.subscription_id, week: plan.week, late: !!plan.late, rule: plan.rule, ...extra,
});

// Returns { status, summary } for the delivery.
export async function execute(ctx, plan, approved = false) {
  const opt = (key) => ({ key, approved: approved || undefined });
  const tid = plan.ticket_id;
  const fail = (what) => handOver(ctx, tid, `${what} for ${plan.type} (could not complete automatically)`, { rule: plan.rule });
  switch (plan.type) {
    case 'refund': {
      const pay = await call(ctx, 'payments_get', { order_id: plan.order_id });
      const rec = unwrap(pay.r, 'payment', 'payments');
      const remaining = Number(pick(rec, 'remaining', 'remaining_amount', 'refundable'));
      if (!pay.ok || !Number.isFinite(remaining)) return fail('Payment facts unavailable');
      if (plan.amount > remaining) return handOver(ctx, tid, `refund ${money(plan.amount)} is above the remaining ${money(remaining)}`, { rule: 'R11' });
      const r = await call(ctx, 'payments_refund', { order_id: plan.order_id, amount: plan.amount, reason: `Rule R3: missing ${plan.meal || 'item'} on ticket ${tid}` }, opt(ctx.key('ticket', tid, plan.line || plan.meal || '', 'refund')));
      if (!r.ok) return fail('Refund failed');
      await ctx.store.put('refundticket', plan.order_id, { ticket_id: tid, amount: plan.amount });
      return finish(ctx, plan, `Hi there, we're so sorry your ${plan.meal || 'item'} was missing. We've refunded ${money(plan.amount)} to your original card; it can take a few days to show.`, 'R3', `Refunded ${plan.amount} (R3)`);
    }
    case 'credit': {
      const pay = await call(ctx, 'payments_get', { order_id: plan.order_id });
      const rec = unwrap(pay.r, 'payment', 'payments');
      const remaining = Number(pick(rec, 'remaining', 'remaining_amount'));
      if (Number.isFinite(remaining) && plan.amount > remaining) return handOver(ctx, tid, `credit ${money(plan.amount)} is above the remaining ${money(remaining)}`, { rule: 'R11' });
      const r = await call(ctx, 'payments_issue_credit', { order_id: plan.order_id, amount: plan.amount, reason: `Rule R4: spoiled ${plan.meal || 'item'} with photo, ticket ${tid}` }, opt(ctx.key('ticket', tid, plan.line || plan.meal || '', 'credit')));
      if (!r.ok) return fail('Credit failed');
      return finish(ctx, plan, `Hi there, thank you for the photo and we're sorry your ${plan.meal || 'item'} wasn't right. We've added ${money(plan.amount)} of store credit to your account.`, 'R4', `Issued credit ${plan.amount} (R4)`);
    }
    case 'skip': {
      const r = await call(ctx, 'subscription_skip', { subscription_id: plan.subscription_id, week: plan.week }, opt(ctx.key('ticket', tid, 'skip', plan.week)));
      if (!r.ok) return fail('Skip failed');
      await weekLog(ctx, plan);
      return finish(ctx, plan, `Hi there, we've skipped your box. ${when(plan)}`, 'R1', `Skipped week ${plan.week} (R1)`);
    }
    case 'pause': {
      const r = await call(ctx, 'subscription_pause', { subscription_id: plan.subscription_id, until_week: plan.until_week }, opt(ctx.key('ticket', tid, 'pause', plan.until_week)));
      if (!r.ok) return fail('Pause failed');
      await weekLog(ctx, plan, { until_week: plan.until_week });
      return finish(ctx, plan, `Hi there, we've paused your subscription until week ${plan.until_week}. ${when(plan)}`, 'R1', `Paused until ${plan.until_week} (R1)`);
    }
    case 'swap': {
      const r = await call(ctx, 'subscription_swap', { subscription_id: plan.subscription_id, meal: plan.meal }, opt(ctx.key('ticket', tid, 'swap', plan.meal, plan.week)));
      if (!r.ok) return fail('Swap failed');
      await weekLog(ctx, plan, { meal: plan.meal });
      return finish(ctx, plan, `Hi there, we've swapped in ${plan.meal}. ${when(plan)}`, 'R1', `Swapped to ${plan.meal} (R1)`);
    }
    case 'cancel': {
      const r = await call(ctx, 'subscription_cancel', { subscription_id: plan.subscription_id }, opt(ctx.key('ticket', tid, 'cancel')));
      if (!r.ok) return fail('Cancel failed');
      await weekLog(ctx, plan);
      return finish(ctx, plan, "Hi there, we're sorry to see you go. Your subscription is now cancelled and you won't be charged for further boxes.", 'R6', 'Cancelled subscription');
    }
    case 'address': {
      const r = await call(ctx, 'orders_update_address', { order_id: plan.order_id, address: plan.address }, opt(ctx.key('ticket', tid, 'address', plan.address)));
      if (!r.ok) return fail('Address change failed');
      await weekLog(ctx, plan, { address: plan.address });
      return finish(ctx, plan, `Hi there, we've updated your delivery address to ${plan.address}.`, 'R6', 'Address updated');
    }
    default: return handOver(ctx, tid, `unknown action ${plan.type}`, {});
  }
}
