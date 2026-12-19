// R1 cutoff arithmetic (Irish local time from ctx.at and ctx.params) and the per-week change ledger.
import { isoWeek, parseCut } from './cutoff.js';
import { DAYS } from './util.js';

export const dayIdx = (v) => {
  const s = String(v || '').trim().toLowerCase().slice(0, 3);
  return DAYS.findIndex((d) => d.toLowerCase().startsWith(s));
};

function localNaive(at, tz) {
  const d = at ? new Date(at) : null;
  if (!d || Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(d);
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return new Date(Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')));
}
const startOfDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
const iso = (d) => d.toISOString().slice(0, 10);

export function currentWeek(ctx) {
  const now = localNaive(ctx.at, ctx.params.timezone || 'Europe/Dublin');
  return now ? isoWeek(now) : null;
}

// Which box does a change arriving at ctx.at reach, for a subscription delivering on dayName?
export function boxFor(ctx, dayName) {
  const now = localNaive(ctx.at, ctx.params.timezone || 'Europe/Dublin');
  const dd = dayIdx(dayName);
  if (!now || dd < 0) return null;
  const cutText = ctx.params[`cutoff_${DAYS[dd].toLowerCase()}_box`];
  const cut = parseCut(cutText);
  if (!cut) return null;
  const cutoffOf = (D) => {
    const back = (dd - cut.day + 7) % 7;
    return new Date(addDays(D, -back).getTime() + (cut.h * 60 + cut.m) * 60000);
  };
  const today = startOfDay(now);
  let D = addDays(today, (dd - today.getUTCDay() + 7) % 7);
  let late = false;
  if (now.getTime() >= cutoffOf(D).getTime()) { late = true; D = addDays(D, 7); }
  return {
    late, day: DAYS[dd], cutoffText: cutText, delivery: iso(D), week: isoWeek(D),
    nextWeek: isoWeek(addDays(D, 7)),
  };
}

// Ledger of changes applied, per box week; read by the Monday packing report.
let chain = Promise.resolve();
export function recordChange(ctx, week, entry) {
  const run = chain.then(async () => {
    const cur = (await ctx.store.get('ledger', week)) || {};
    cur[entry.id] = entry;
    await ctx.store.put('ledger', week, cur);
  });
  chain = run.catch(() => {});
  return run;
}
export async function readLedger(ctx, week) {
  return (await ctx.store.get('ledger', week)) || {};
}
