// World-call wrappers that never throw, plus small reply/status/chat/log helpers.
import { failed, sign, pick } from './util.js';

export async function call(ctx, tool, args, opts) {
  try {
    const r = await ctx.world.call(tool, args, opts);
    ctx.log({ tool, args, result: r });
    return { ok: !failed(r), r, err: failed(r) ? r : null };
  } catch (e) {
    ctx.log({ tool, args, error: String((e && e.message) || e) });
    return { ok: false, r: null, err: String((e && e.message) || e) };
  }
}

export const idOf = (v) => {
  if (v && typeof v === 'object') return String(pick(v, 'id', 'customer_id', 'subscription_id', 'order_id') || '');
  return v === undefined || v === null ? '' : String(v);
};

export async function reply(ctx, ticketId, body, ruleId, keyPart) {
  const text = sign(ctx, `${body}${ruleId ? ` (Rule ${ruleId})` : ''}`);
  return call(ctx, 'helpdesk_reply', { ticket_id: ticketId, text }, { key: ctx.key('reply', ticketId, keyPart || ruleId || 'r') });
}

export async function setStatus(ctx, ticketId, status, keyPart) {
  return call(ctx, 'helpdesk_set_status', { ticket_id: ticketId, status }, { key: ctx.key('status', ticketId, status, keyPart || '') });
}

export const CARE_CHANNEL = '#customer-care';
export async function tellTeam(ctx, channel, text, keyPart) {
  return call(ctx, 'teamchat_post', { channel, text }, { key: ctx.key('chat', channel, keyPart) });
}

// Per-week log of changes applied, read by the Monday packing report. Writes are serialised.
let chain = Promise.resolve();
export function addLog(ctx, week, entry) {
  const run = async () => {
    const cur = (await ctx.store.get('changelog', week)) || [];
    if (cur.some((e) => e.id === entry.id)) return cur;
    cur.push(entry);
    await ctx.store.put('changelog', week, cur);
    return cur;
  };
  const p = chain.then(run, run);
  chain = p.catch(() => {});
  return p;
}
export async function readLog(ctx, week) {
  return (await ctx.store.get('changelog', week)) || [];
}
