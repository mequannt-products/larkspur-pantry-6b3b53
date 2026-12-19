// Small helpers: defensive field reading, replies, allergy and photo detection.
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const pick = (o, ...names) => {
  if (!o || typeof o !== 'object') return undefined;
  for (const n of names) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
  return undefined;
};

// Tool results may be wrapped ({ticket:{...}}, {result:{...}}): unwrap to the record itself.
export function unwrap(r, ...keys) {
  let x = r;
  for (let i = 0; i < 3 && x && typeof x === 'object'; i++) {
    const k = [...keys, 'result', 'data'].find((n) => x[n] && typeof x[n] === 'object' && !Array.isArray(x[n]));
    if (!k) break;
    x = x[k];
  }
  return x || {};
}

export const failed = (r) => !r || (typeof r === 'object' && (r.error || r.ok === false || r.status === 'error'));

export const money = (minor) => `\u20ac${(Number(minor) / 100).toFixed(2)}`;

export function sign(ctx, body) {
  const sig = (ctx.params && ctx.params.reply_signature) || 'The Larkspur Pantry team';
  return `${String(body).trim()}\n\n${sig}`;
}

const ALLERGY = /\ballerg\w*|\banaphyla\w*|\bcoeliac\b|\bceliac\b/i;
export const mentionsAllergy = (t) => ALLERGY.test(String(t || ''));

const IMG = /\.(jpe?g|png|gif|webp|heic)\b|\[photo|photo attached|image attached|\bhttps?:\/\/\S+\/(photo|image|img)/i;
export function hasPhoto(...sources) {
  for (const s of sources) {
    if (!s) continue;
    if (typeof s === 'string') { if (IMG.test(s)) return true; continue; }
    for (const k of ['photo', 'photos', 'photo_url', 'image', 'images', 'attachments', 'attachment', 'has_photo']) {
      const v = s[k];
      if (v === true || (typeof v === 'string' && v) || (Array.isArray(v) && v.length) || (v && typeof v === 'object' && Object.keys(v).length)) return true;
    }
  }
  return false;
}
