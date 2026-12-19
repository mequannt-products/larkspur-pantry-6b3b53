// Irish-time cutoff arithmetic for R1, driven only by ctx.params and ctx.at (virtual time).
import { DAYS } from './util.js';

const d3 = (v) => { const s = String(v || '').trim().toLowerCase().slice(0, 3); return DAYS.findIndex((d) => d.toLowerCase().startsWith(s)); };

function localNaive(date, tz) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date);
  const g = (t) => Number(parts.find((p) => p.type === t).value);
  return new Date(Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')));
}
const startOfDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}

export function parseCut(s) {
  const m = /^\s*([A-Za-z]+)\s+(\d{1,2}):(\d{2})/.exec(String(s || ''));
  if (!m) return null;
  const day = d3(m[1]);
  return day < 0 ? null : { day, h: Number(m[2]), m: Number(m[3]) };
}

export function nowLocal(ctx) {
  const at = ctx.at ? new Date(ctx.at) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  return localNaive(at, (ctx.params && ctx.params.timezone) || 'Europe/Dublin');
}

export const weekOfNow = (ctx) => { const n = nowLocal(ctx); return n ? isoWeek(n) : 'unknown'; };

// ISO week that is n weeks after the given yyyy-mm-dd date.
export function weekAfter(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  return isoWeek(addDays(d, 7 * n));
}

// deliveryDay: 'Tuesday' | 'Thursday' | 'Saturday'. Returns null when it cannot be worked out.
export function cutoffInfo(ctx, deliveryDay) {
  const p = ctx.params || {};
  const idx = d3(deliveryDay);
  if (idx < 0) return null;
  const dn = DAYS[idx];
  const allowed = Array.isArray(p.delivery_days) ? p.delivery_days : null;
  if (allowed && !allowed.includes(dn)) return null;
  const cutText = p[`cutoff_${dn.toLowerCase()}_box`];
  const cut = parseCut(cutText);
  const now = nowLocal(ctx);
  if (!cut || !now) return null;
  const today = startOfDay(now);
  const delivery = addDays(today, (idx - today.getUTCDay() + 7) % 7);
  const back = (idx - cut.day + 7) % 7;
  const cutoffAt = new Date(addDays(delivery, -back).getTime() + (cut.h * 60 + cut.m) * 60000);
  const late = now.getTime() >= cutoffAt.getTime();
  const applied = late ? addDays(delivery, 7) : delivery;
  return {
    late, day: dn, cutoffText: cutText,
    deliveryDate: delivery.toISOString().slice(0, 10),
    appliedDate: applied.toISOString().slice(0, 10),
    week: isoWeek(applied),
  };
}
