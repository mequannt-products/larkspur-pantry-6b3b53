// Carrying out a decided plan (used by tickets and by approvals). Every change carries a business key and names its rule.
import { call, reply, setStatus, tellTeam } from './data.js';
import { pick, unwrap, money } from './util.js';
import { recordChange } from './rules.js';
import { handOver } from './actions.js';

export const ACTIONS = new Set(['skip', 'pause', 'swap', 'cancel', 'address', 'missing', 'spoiled']);
export const RULE = { skip: 'R1', pause: 'R1', swap: 'R1', cancel: 'R6', address: 'R6', missing: 'R3', spoiled: 'R4' };

export async function remainingOf(ctx, orderId) {
  const p = await call(ctx, 'payments_get', { order_id: orderId });
  if (!p.ok) return null;
  const rec = unwrap(p.r, 'payment', 'payments');
  const v = pick(rec, 'remaining', 'remaining_amount', 'remaining_minor');
  return v === undefined ? null : Number(v);
}

const lateNote = (p) => (p.late ? ` Our cutoff for your ${p.day} box (${p.cutoffText}, Irish time) had already passed, so this applies to the following week's box (${p.week}).` : '');

export async function execute(ctx, plan, opts = {}) {
  const t = plan.ticket_id;
  const o = opts.approved ? { approved: true } : {};
  const k = (...parts) => ({ key: ctx.key(...parts), ...o });
  const rule = RULE[plan.type];
  let r; let body; let ledger = false;
  if (plan.type === 'missing' || plan.type === 'spoiled') {
    const rem = await remainingOf(ctx, plan.order_id);
    if (rem !== null && plan.amount > rem) {
      return handOver(ctx, t, `refund of ${money(plan.amount)} is above the remaining ${money(rem)} on ${plan.order_id}`, { rule });
    }
  }
  if (plan.type === 'skip') {
    r = await call(ctx, 'subscription_skip', { subscription_id: plan.subscription_id, week: plan.week }, k('skip', plan.subscription_id, plan.week));
    body = `Your box for ${plan.week} is skipped.${lateNote(plan)}`; ledger = true;
  } else if (plan.type === 'pause') {
    r = await call(ctx, 'subscription_pause', { subscription_id: plan.subscription_id, until_week: plan.until_week }, k('pause', plan.subscription_id, plan.week, plan.until_week));
    body = `Your subscription is paused from the ${plan.week} box until ${plan.until_week}.${lateNote(plan)}`; ledger = true;
  } else if (plan.type === 'swap') {
    r = await call(ctx, 'subscription_swap', { subscription_id: plan.subscription_id, meal: plan.meal }, k('swap', plan.subscription_id, plan.week, plan.meal));
    body = `We've swapped in ${plan.meal} for your ${plan.week} box.${lateNote(plan)}`; ledger = true;
  } else if (plan.type === 'cancel') {
    r = await call(ctx, 'subscription_cancel', { subscription_id: plan.subscription_id }, k('cancel', plan.subscription_id));
    body = 'Your subscription is cancelled. We are sorry to see you go.';
  } else if (plan.type === 'address') {
    r = await call(ctx, 'orders_update_address', { order_id: plan.order_id, address: plan.address }, k('address', plan.order_id, t));
    body = 'Your delivery address is updated.'; ledger = true;
  } else if (plan.type === 'missing') {
    r = await call(ctx, 'payments_refund', { order_id: plan.order_id, amount: plan.amount, reason: `Rule R3: missing item, ticket ${t}` }, k('refund', t, plan.order_id, 'missing'));
    body = `Sorry about the missing item. We've refunded ${money(plan.amount)} to your original card; it can take a few days to show.`;
    await ctx.store.put('refundmap', plan.order_id, { ticket_id: t, replied: true, at: ctx.at });
  } else if (plan.type === 'spoiled') {
    r = await call(ctx, 'payments_issue_credit', { order_id: plan.order_id, amount: plan.amount, reason: `Rule R4: spoiled item with photo, ticket ${t}` }, k('credit', t, plan.order_id, 'spoiled'));
    body = `Sorry about the spoiled item. Thanks for the photo; we've added ${money(plan.amount)} store credit to your account.`;
  } else {
    return handOver(ctx, t, `no action for ${plan.type}`, { rule: 'R9' });
  }
  if (!r.ok) return handOver(ctx, t, `${plan.type} call failed: ${JSON.stringify(r.err).slice(0, 200)}`, { rule, holdReply: false });
  if (ledger && plan.week) {
    await recordChange(ctx, plan.week, { id: `${t}:${plan.type}`, type: plan.type, ticket_id: t, subscription_id: plan.subscription_id, order_id: plan.order_id, meal: plan.meal, until_week: plan.until_week, late: !!plan.late });
  }
  await reply(ctx, t, body, rule, plan.type);
  await setStatus(ctx, t, 'solved', plan.type);
  await tellTeam(ctx, '#customer-care', `Ticket ${t}: ${plan.type} done (Rule ${rule}).`, `done-${t}-${plan.type}`);
  return { status: 'handled', summary: `Rule ${rule}: ${plan.type} done for ticket ${t}` };
}
