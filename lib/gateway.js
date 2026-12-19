// Metered model gateway client. Talks to an Anthropic-style (/v1/messages) or
// OpenAI-style (/v1/chat/completions) endpoint, whichever the order or the
// sandbox provides. Tracks tokens and cost, refuses calls that would pass the
// budget, and honours the run's kill switch.
export class BudgetError extends Error { constructor(m) { super(m); this.name = 'BudgetError'; } }
export class KilledError extends Error { constructor(m) { super(m); this.name = 'KilledError'; } }

const join = (base, p) => base.replace(/\/+$/, '') + p;
const withV1 = (base) => /\/v1$/.test(base.replace(/\/+$/, '')) ? base.replace(/\/+$/, '') : join(base, '/v1');
// OpenRouter names models 'anthropic/claude-haiku-4.5'; compare as 'claude-haiku-4-5'.
const norm = (m) => String(m).replace(/^.*\//, '').replace(/\./g, '-');

export class Gateway {
  constructor({ openaiBase = '', anthropicBase = '', apiKey = '', budgetUsd = null, prices = {}, log = () => {}, killed = () => false } = {}) {
    Object.assign(this, { openaiBase, anthropicBase, apiKey, budgetUsd, prices, log, killed });
    this.spent = 0; this.calls = 0; this.modelCache = {};
  }
  static fromOrder(order, cfg, extra = {}) {
    const g = order?.model_gateway || {};
    return new Gateway({
      openaiBase: g.openai_base_url || g.openai_url || g.openai || cfg.model.openaiBase,
      anthropicBase: g.anthropic_base_url || g.anthropic_url || g.anthropic || cfg.model.anthropicBase,
      apiKey: g.api_key || g.key || g.token || cfg.model.apiKey,
      budgetUsd: g.budget_usd ?? g.budget ?? cfg.model.budgetUsd,
      prices: cfg.prices_usd_per_mtok || {}, ...extra,
    });
  }
  available() { return !!(this.apiKey && (this.openaiBase || this.anthropicBase)); }
  remaining() { return this.budgetUsd == null ? Infinity : this.budgetUsd - this.spent; }

  provider(model) {
    if (/^claude|anthropic/i.test(model) && this.anthropicBase) return 'anthropic';
    if (/^(gpt|o\d|openai)/i.test(model) && this.openaiBase) return 'openai';
    return this.anthropicBase ? 'anthropic' : 'openai';
  }

  price(model) { const n = norm(model); return this.prices[model] || this.prices[n] || Object.entries(this.prices).find(([k]) => n.startsWith(k))?.[1] || this.prices.default || { in: 3, out: 15 }; }

  async listModels(provider) {
    if (this.modelCache[provider]) return this.modelCache[provider];
    try {
      const base = provider === 'anthropic' ? withV1(this.anthropicBase) : withV1(this.openaiBase);
      const r = await fetch(join(base, '/models'), { headers: this.headers(provider), signal: AbortSignal.timeout(10000) });
      const j = await r.json();
      this.modelCache[provider] = (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean);
    } catch { this.modelCache[provider] = []; }
    return this.modelCache[provider];
  }

  async resolveModel(want) {
    const p = this.provider(want);
    const list = await this.listModels(p);
    if (!list.length || list.includes(want)) return { provider: p, model: want };
    const exact = list.find(m => norm(m) === norm(want));
    if (exact) return { provider: p, model: exact };
    const fam = norm(want).split('-').slice(0, 2).join('-');
    const same = list.find(m => norm(m).startsWith(fam)) || list.find(m => (/^claude/i.test(want) ? /^claude/ : /^gpt/).test(norm(m))) || list[0];
    return { provider: p, model: same };
  }

  headers(provider) {
    return provider === 'anthropic'
      ? { 'content-type': 'application/json', 'x-api-key': this.apiKey, authorization: `Bearer ${this.apiKey}`, 'anthropic-version': '2023-06-01' }
      : { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` };
  }

  /** One completion. Returns {text, model, provider, tokens_in, tokens_out, cost_usd, ms}. */
  async complete({ model = 'claude-haiku-5-5', system = '', prompt, messages, maxTokens = 2000 }) {
    if (this.killed()) throw new KilledError('kill switch is on for this run');
    if (!this.available()) throw new Error('no model gateway configured');
    const { provider, model: m } = await this.resolveModel(model);
    const msgs = messages || [{ role: 'user', content: prompt }];
    const chars = system.length + msgs.reduce((a, x) => a + String(x.content).length, 0);
    const pr = this.price(m);
    const estimate = (chars / 3.5 * pr.in + maxTokens * pr.out) / 1e6;
    if (estimate > this.remaining()) throw new BudgetError(`budget: ${this.spent.toFixed(4)} spent of ${this.budgetUsd}; next call may cost up to ${estimate.toFixed(4)}`);
    const t0 = Date.now();
    let text, tin = 0, tout = 0, reported;
    if (provider === 'anthropic') {
      const r = await fetch(join(withV1(this.anthropicBase), '/messages'), { method: 'POST', headers: this.headers('anthropic'), body: JSON.stringify({ model: m, max_tokens: maxTokens, system: system || undefined, messages: msgs }), signal: AbortSignal.timeout(180000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`model gateway ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
      text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
      tin = j.usage?.input_tokens || 0; tout = j.usage?.output_tokens || 0; reported = Number(r.headers.get('x-cost-usd')) || j.usage?.cost_usd;
    } else {
      const body = { model: m, messages: system ? [{ role: 'system', content: system }, ...msgs] : msgs, max_tokens: maxTokens };
      let r = await fetch(join(withV1(this.openaiBase), '/chat/completions'), { method: 'POST', headers: this.headers('openai'), body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
      let j = await r.json().catch(() => ({}));
      if (!r.ok && /max_tokens|max_completion_tokens/.test(JSON.stringify(j))) {
        delete body.max_tokens; body.max_completion_tokens = maxTokens;
        r = await fetch(join(withV1(this.openaiBase), '/chat/completions'), { method: 'POST', headers: this.headers('openai'), body: JSON.stringify(body), signal: AbortSignal.timeout(180000) });
        j = await r.json().catch(() => ({}));
      }
      if (!r.ok) throw new Error(`model gateway ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
      text = j.choices?.[0]?.message?.content || '';
      tin = j.usage?.prompt_tokens || 0; tout = j.usage?.completion_tokens || 0; reported = Number(r.headers.get('x-cost-usd')) || j.usage?.cost;
    }
    const cost = Number.isFinite(reported) && reported > 0 ? reported : (tin * pr.in + tout * pr.out) / 1e6;
    this.spent += cost; this.calls++;
    const out = { text, model: m, provider, tokens_in: tin, tokens_out: tout, cost_usd: cost, ms: Date.now() - t0 };
    this.log({ ev: 'model_call', model: m, provider, tokens_in: tin, tokens_out: tout, cost_usd: cost, ms: out.ms });
    return out;
  }

  /** Completion whose answer must be JSON. Extracts the first JSON value in the text. */
  async json(opts) {
    const r = await this.complete(opts);
    return { ...r, value: extractJson(r.text) };
  }
}

export function extractJson(text) {
  const s = String(text || '');
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : s;
  const start = body.search(/[[{]/);
  if (start < 0) return null;
  for (let end = body.length; end > start; end--) {
    const ch = body[end - 1];
    if (ch !== '}' && ch !== ']') continue;
    try { return JSON.parse(body.slice(start, end)); } catch {}
  }
  return null;
}
