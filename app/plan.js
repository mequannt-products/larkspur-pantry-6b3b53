// Turning a classified ticket into a plan. Ticket text only picks a category, a meal name, a weeks count or an address; amounts and rules come from the systems.
import { pick, unwrap } from './util.js';
import { boxFor, currentWeek } from './rules.js';
import { isoWeek } from './cutoff.js';

export async function askModel(ctx, question, data, shape) {
  try {
    const r = await ctx.model(question, data, shape);
    if (r && typeof r === 'object') return r;
    if (typeof r === 'string') { try { return JSON.parse(r); } catch { return null; } }
  } catch (e) { ctx.log({ model_error: String((e && e.message) || e) }); }
  return null;
}

const itemsOf = (...recs) => {
  for (const rec of recs) for (const k of ['items', 'lines', 'line_items', 'meals', 'products']) {
    const a = rec && rec[k];
    if (Array.isArray(a) && a.length) return a;
  }
  return [];
};
const nameOf = (i) => String(typeof i === 'string' ? i : pick(i, 'name', 'meal', 'title', 'item', 'sku') || '');
const priceOf = (i) => {
  if (!i || typeof i !== 'object') return null;
  const n = Number(pick(i, 'price', 'unit_price', 'price_minor', 'amount', 'cost'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

export async function findMeal(ctx, order, sub, ticket, text) {
  const items = itemsOf(order, sub).map((i) => ({ name: nameOf(i), price: priceOf(i) })).filter((i) => i.name && i.price);
  if (!items.length) return null;
  const low = String(text || '').toLowerCase();
  const byText = items.filter((i) => i.name.length > 2 && low.includes(i.name.toLowerCase()));
  if (byText.length === 1) return byText[0];
  if (items.length === 1) return items[0];
  const hint = String(pick(ticket, 'meal', 'item') || '').toLowerCase();
  const byHint = hint ? items.filter((i) => i.name.toLowerCase() === hint) : [];
  if (byHint.length === 1) return byHint[0];
  const r = await askModel(ctx, 'Which of these meal names does the customer say is missing or spoiled? Answer with exactly one name from the list, or an empty string if unclear.', { ticket_text: text, meals: items.map((i) => i.name) }, { meal: 'string' });
  const m = r && items.find((i) => i.name.toLowerCase() === String(r.meal || '').toLowerCase());
  return m || null;
}

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, a_couple: 2, couple: 2 };
async function weeksFrom(ctx, text) {
  const m = /\b(\d{1,2}|one|two|three|four|five|six)\s+weeks?\b/i.exec(text);
  if (m) { const n = Number(m[1]) || WORDS[m[1].toLowerCase()]; if (n >= 1 && n <= 26) return n; }
  const r = await askModel(ctx, 'For how many whole weeks does the customer want to pause? Use 0 if they do not say.', { ticket_text: text }, { weeks: 'number' });
  const n = r && Math.round(Number(r.weeks));
  return n >= 1 && n <= 26 ? n : null;
}

async function newMeal(ctx, text) {
  const m = /\b(?:for|with|to)\s+(?:the\s+|your\s+)?([A-Za-z][A-Za-z0-9 '&-]{2,60}?)\s*(?:[.!?,\n]|$)/i.exec(text);
  if (m) return m[1].trim();
  const r = await askModel(ctx, 'Which meal does the customer want in place of the old one? Give just the meal name, or an empty string if unclear.', { ticket_text: text }, { meal: 'string' });
  return r && typeof r.meal === 'string' && r.meal.trim() ? r.meal.trim().slice(0, 100) : null;
}

async function newAddress(ctx, text) {
  const r = await askModel(ctx, 'What new delivery address does the customer give? Return only the address, or an empty string if none is given.', { ticket_text: text }, { address: 'string' });
  if (r && typeof r.address === 'string' && r.address.trim().length > 5) return r.address.trim().slice(0, 300);
  const m = /\b(?:to|is now|new address[:\s]+)\s*(\d+[^\n]{6,200})/i.exec(text);
  return m ? m[1].trim() : null;
}

export async function buildPlan(ctx, c) {
  const { type, ticket, order, sub, subId, text, orderId, tid } = c;
  const base = { ticket_id: tid, type, order_id: orderId, subscription_id: subId };
  const ho = (reason, rule) => ({ handover: reason, rule });
  if (['skip', 'pause', 'swap'].includes(type)) {
    if (!subId) return ho('subscription not found', 'R1');
    const day = pick(sub, 'delivery_day', 'day', 'delivery_weekday', 'weekday');
    const box = boxFor(ctx, day);
    if (!box) return ho(`cannot work out the cutoff for delivery day ${day}`, 'R1');
    Object.assign(base, { week: box.week, late: box.late, day: box.day, cutoffText: box.cutoffText });
    if (type === 'pause') {
      const n = await weeksFrom(ctx, text);
      if (!n) return ho('pause length not clear', 'R1');
      base.until_week = isoWeek(new Date(Date.parse(`${box.delivery}T00:00:00Z`) + n * 7 * 86400000));
    }
    if (type === 'swap') {
      base.meal = await newMeal(ctx, text);
      if (!base.meal) return ho('swap meal not clear', 'R1');
    }
    return { plan: base };
  }
  if (type === 'cancel') return subId ? { plan: base } : ho('subscription not found', 'R6');
  if (type === 'address') {
    base.address = await newAddress(ctx, text);
    if (!base.address) return ho('new address not clear', 'R6');
    const box = subId ? boxFor(ctx, pick(sub, 'delivery_day', 'day', 'delivery_weekday', 'weekday')) : null;
    base.week = box ? box.week : currentWeek(ctx);
    return { plan: base };
  }
  if (type === 'missing' || type === 'spoiled') {
    const meal = await findMeal(ctx, order, sub, ticket, text);
    const rule = type === 'missing' ? 'R3' : 'R4';
    if (!meal) return ho('could not tell which meal or its price', rule);
    base.amount = meal.price; base.meal = meal.name;
    return { plan: base };
  }
  return ho(`no rule for ${type}`, 'R9');
}

export { unwrap };
