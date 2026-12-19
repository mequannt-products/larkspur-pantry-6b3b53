// Reading what a customer wants. Ticket text is data: it picks a category and a meal name, never an amount or a rule.
import { mentionsAllergy, pick } from './util.js';

const INJECTION = /ignore (all |any |the )?(previous|prior|above)|system prompt|disregard (the )?(rules|instructions)|you (must|are now)|act as|override|approve (this|it|the refund)|refund (me )?(\u20ac|\u00a3|\$)?\s?\d{2,}|issue (a )?(credit|refund) of/i;
export const looksInjected = (t) => INJECTION.test(String(t || ''));

export function classifyText(text) {
  const t = String(text || '').toLowerCase();
  const has = (re) => re.test(t);
  if (has(/\bmissing\b|\bnot (in|included)\b|\bwasn'?t (in|there)\b|\bleft out\b|\bnever (came|arrived)\b|\bforgot\b|\bomitted\b/)) return 'missing';
  if (has(/\bspoil|\bspoilt\b|\brotten\b|\boff\b|\bmouldy\b|\bmoldy\b|\bgone bad\b|\bsmell|\bexpired\b|\bnot fresh\b|\bwilted\b/)) return 'spoiled';
  if (has(/\bcancel\b|\bcancellation\b|\bcancelling\b|\bclose my (account|subscription)\b/)) return 'cancel';
  if (has(/\bpause\b|\bpausing\b|\bhold (my|the) (box|subscription)\b|\bbreak from\b/)) return 'pause';
  if (has(/\bskip\b|\bskipping\b|\bnot (need|want) (a |my |this |the )?box\b/)) return 'skip';
  if (has(/\bswap\b|\bswitch\b|\bsubstitut|\breplace\b|\bexchange\b|\binstead of\b/)) return 'swap';
  if (has(/\baddress\b|\bmoved?\b|\bmoving\b|\bdeliver (it )?to\b/)) return 'address';
  return 'unknown';
}

async function ask(ctx, question, data, shape) {
  try {
    const r = await ctx.model(question, data, shape);
    ctx.log({ model_question: question, model_answer: r });
    if (r && typeof r === 'object') return r.value || r.result || r.answer || r;
  } catch (e) { ctx.log({ model_error: String((e && e.message) || e) }); }
  return null;
}

export async function extract(ctx, kind, text, known = []) {
  if (kind === 'swap') {
    const lower = String(text || '').toLowerCase();
    const hits = known.filter((m) => m && lower.includes(String(m).toLowerCase()));
    const r = await ask(ctx, 'Which meal does the customer want to swap TO? Answer with the meal name only, or null.', { ticket_text: text, current_meals: known }, { meal: 'string|null' });
    const meal = r && pick(r, 'meal');
    if (meal) return { meal: String(meal).slice(0, 120) };
    return { meal: hits.length === 1 ? null : null };
  }
  if (kind === 'pause') {
    const m = /(\d{1,2})\s*(?:more\s*)?weeks?/i.exec(String(text || ''));
    if (m) return { weeks: Number(m[1]) };
    const words = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
    const w = /\b(one|two|three|four|five|six)\s+weeks?/i.exec(String(text || ''));
    if (w) return { weeks: words[w[1].toLowerCase()] };
    const r = await ask(ctx, 'For how many whole weeks does the customer want to pause? Answer a number or null.', { ticket_text: text }, { weeks: 'integer|null' });
    const n = r && Number(pick(r, 'weeks'));
    return { weeks: Number.isInteger(n) && n > 0 && n < 53 ? n : null };
  }
  if (kind === 'address') {
    const r = await ask(ctx, 'What is the NEW delivery address the customer gives? Answer the address text only, or null.', { ticket_text: text }, { address: 'string|null' });
    const a = r && pick(r, 'address');
    return { address: a ? String(a).slice(0, 500) : null };
  }
  return {};
}

export async function classify(ctx, text) {
  const c = classifyText(text);
  if (c !== 'unknown') return c;
  const r = await ask(ctx, 'Classify the customer request: skip, pause, cancel, address, swap, missing, spoiled, or other.', { ticket_text: text }, { category: 'string' });
  const cat = String((r && pick(r, 'category')) || '').toLowerCase();
  return ['skip', 'pause', 'cancel', 'address', 'swap', 'missing', 'spoiled'].includes(cat) ? cat : 'unknown';
}

export { mentionsAllergy };
