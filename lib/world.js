// Client for the Sim Hours world (an MCP server). Shared by the harness and by
// every product it builds. It:
//  - reads the world's tool schemas at runtime and resolves our canonical tool
//    names (e.g. "payments_refund") to the world's real names;
//  - maps our canonical argument names to the schema's names (and dollars to
//    cents when a schema asks for cents);
//  - injects the token where a schema asks for it as an argument;
//  - retries transient failures (503, timeouts) with backoff inside a budget;
//  - returns parsed JSON (structuredContent, or the text content parsed).
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';

export class WorldError extends Error {
  constructor(message, { transient = false, tool, cause } = {}) {
    super(message); this.name = 'WorldError'; this.transient = transient; this.tool = tool; if (cause) this.cause = cause;
  }
}

const TRANSIENT = /\b(5\d\d|429|unavailable|temporar\w*|time ?out|timed out|try again|overloaded|ECONNRESET|ECONNREFUSED|EPIPE|socket hang up|fetch failed|network)\b/i;
export const isTransientText = (s) => TRANSIENT.test(String(s || ''));

export const ALIASES = {
  ticket_id: ['ticketId', 'ticket', 'id'],
  order_id: ['orderId', 'order_number', 'orderNumber', 'order', 'id'],
  line_id: ['lineId', 'line', 'item_id', 'itemId', 'line_item_id', 'sku'],
  amount: ['amount_usd', 'amount_dollars', 'value', 'amount_cents', 'amountCents'],
  email: ['customer_email', 'customerEmail', 'customer', 'email_address'],
  days: ['last_days', 'window_days', 'period_days', 'within_days', 'lookback_days'],
  body: ['text', 'message', 'content', 'reply', 'note'],
  status: ['state', 'new_status'],
  channel: ['channel_id', 'channelId', 'room'],
  summary: ['text', 'message', 'description', 'reason'],
  reason: ['note', 'memo', 'description'],
  idempotency_key: ['idempotencyKey', 'Idempotency-Key', 'request_key', 'dedupe_key', 'key'],
  persona_id: ['persona', 'person_id', 'person', 'personaId'],
  question: ['text', 'message', 'prompt'],
  approval_id: ['approvalId', 'id'],
  free: ['free_label', 'prepaid', 'is_free'],
  line_ids: ['lines', 'items'],
};
const TOKEN_PROPS = /^(token|auth_token|access_token|factory_token|app_token|world_token)$/i;

function normName(s) { return String(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }

export function resolveToolName(canonical, names) {
  if (names.includes(canonical)) return canonical;
  const suffix = names.find(n => n.endsWith('_' + canonical) || n.endsWith('.' + canonical) || n.endsWith('/' + canonical) || n.endsWith('__' + canonical));
  if (suffix) return suffix;
  const nc = normName(canonical);
  const norm = names.find(n => normName(n) === nc);
  if (norm) return norm;
  const toks = canonical.toLowerCase().split(/[_.\-/]+/);
  const all = names.filter(n => toks.every(t => n.toLowerCase().includes(t)));
  if (all.length === 1) return all[0];
  return null;
}

/** Map canonical args onto a JSON schema's property names. Pure; exported for tests. */
export function mapArgs(schema, args, { token, centsTool = false } = {}) {
  const props = schema && schema.properties ? schema.properties : null;
  if (!props || Object.keys(props).length === 0) return { ...args };
  const out = {};
  const used = new Set();
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined) continue;
    const cands = [k, ...(ALIASES[k] || [])];
    const target = cands.find(c => c in props && !used.has(c));
    if (target) {
      used.add(target);
      let val = v;
      const p = props[target] || {};
      // The app works in dollars; a tool described as "in cents" takes cents.
      const wantsCents = /cents/i.test(target) || /\bcents\b/i.test(p.description || '') || (k === 'amount' && centsTool);
      if (k === 'amount' && wantsCents && typeof v === 'number') val = Math.round(v * 100);
      if (p.type === 'string' && typeof val === 'number') val = String(val);
      if (p.type === 'integer' && typeof val === 'number' && !wantsCents) val = Math.round(val);
      out[target] = val;
    } else if (schema.additionalProperties !== false) {
      // keep unknown keys only when the schema does not forbid them
      if (!(k in out)) out[k] = v;
    }
  }
  for (const name of Object.keys(props)) {
    if (!(name in out) && TOKEN_PROPS.test(name) && token) out[name] = token;
  }
  const missing = (schema.required || []).filter(r => !(r in out));
  return missing.length ? { ...out, __missing: missing } : out;
}

export function parseResult(res) {
  if (res && res.structuredContent && typeof res.structuredContent === 'object') return unwrapEnvelope(res.structuredContent);
  const texts = (res && res.content ? res.content : []).filter(c => c.type === 'text').map(c => c.text);
  const joined = texts.join('\n');
  try { return unwrapEnvelope(JSON.parse(joined)); } catch { return { text: joined }; }
}

// Sim Hours wraps every result: { ok, data, error, grade }, and service calls put the answer in
// data.response. Returns the answer; ok:false is returned as { __error } for call() to throw.
export function unwrapEnvelope(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r) || !('ok' in r) || !('error' in r)) return r;
  if (r.ok === false) return { __error: r.error || 'request refused' };
  const d = r.data;
  return d && typeof d === 'object' && 'response' in d && 'tool' in d ? d.response : (d ?? r);
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export class WorldClient {
  constructor({ url, token, name = 'trp2-harness', retryBudgetMs = 45000, callTimeoutMs = 30000, log = () => {} }) {
    this.url = url; this.token = token; this.name = name;
    this.retryBudgetMs = retryBudgetMs; this.callTimeoutMs = callTimeoutMs; this.log = log;
    this.client = null; this.toolList = null; this.connecting = null;
  }

  async connect() {
    if (this.client) return this.client;
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      const headers = this.token ? { Authorization: `Bearer ${this.token}` } : {};
      const url = new URL(this.url);
      let lastErr;
      for (const kind of ['streamable', 'sse']) {
        const client = new Client({ name: this.name, version: '1.0.0' });
        const transport = kind === 'streamable'
          ? new StreamableHTTPClientTransport(url, { requestInit: { headers } })
          : new SSEClientTransport(url, { requestInit: { headers }, eventSourceInit: { fetch: (u, init) => fetch(u, { ...init, headers: { ...(init?.headers || {}), ...headers } }) } });
        try { await client.connect(transport); this.client = client; return client; }
        catch (e) { lastErr = e; try { await client.close(); } catch {} }
      }
      throw new WorldError(`cannot connect to world at ${this.url}: ${lastErr?.message}`, { transient: true, cause: lastErr });
    })();
    try { return await this.connecting; } finally { this.connecting = null; }
  }

  async tools() {
    if (this.toolList) return this.toolList;
    const c = await this.connect();
    const out = []; let cursor;
    do { const r = await c.listTools(cursor ? { cursor } : {}); out.push(...r.tools); cursor = r.nextCursor; } while (cursor);
    this.toolList = out;
    return out;
  }

  async has(canonical) { const t = await this.tools(); return !!resolveToolName(canonical, t.map(x => x.name)); }

  async tool(canonical) {
    const t = await this.tools();
    const name = resolveToolName(canonical, t.map(x => x.name));
    if (!name) throw new WorldError(`world has no tool like "${canonical}" (has: ${t.map(x => x.name).join(', ')})`, { tool: canonical });
    return t.find(x => x.name === name);
  }

  /** Call a tool by canonical name. Retries transient failures within budgetMs. */
  async call(canonical, args = {}, { budgetMs = this.retryBudgetMs, retry = true } = {}) {
    const start = Date.now();
    let attempt = 0, delay = 400;
    for (;;) {
      attempt++;
      try {
        const tool = await this.tool(canonical);
        // A world that states amounts in cents on any tool uses cents on every tool: Sim Hours says
        // "in cents" on payments but not on teamchat_request_approval, which then asked $4.12 for a $412 refund.
        const saysCents = (t) => /\bcents\b/i.test(t.description || '');
        const centsTool = saysCents(tool) || (await this.tools()).some(saysCents);
        const mapped = mapArgs(tool.inputSchema, args, { token: this.token, centsTool });
        if (mapped.__missing) throw new WorldError(`${tool.name}: missing required ${mapped.__missing.join(', ')}`, { tool: canonical });
        const c = await this.connect();
        const res = await c.callTool({ name: tool.name, arguments: mapped }, undefined, { timeout: this.callTimeoutMs });
        const parsed = parseResult(res);
        if (parsed && parsed.__error !== undefined && !res.isError) {
          const msg = typeof parsed.__error === 'string' ? parsed.__error : JSON.stringify(parsed.__error);
          throw new WorldError(`${tool.name}: ${msg}`, { transient: isTransientText(msg), tool: canonical });
        }
        if (res.isError) {
          const msg = (parsed && (parsed.error || parsed.message || parsed.text)) || JSON.stringify(parsed);
          throw new WorldError(`${tool.name}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`, { transient: isTransientText(msg), tool: canonical });
        }
        this.log({ ev: 'world_call', tool: canonical, attempt, ms: Date.now() - start, ok: true });
        return parsed;
      } catch (e) {
        const transient = e instanceof WorldError ? e.transient : isTransientText(e.message) || e.code === -32001;
        this.log({ ev: 'world_call', tool: canonical, attempt, ms: Date.now() - start, ok: false, transient, error: String(e.message).slice(0, 300) });
        if (!transient || !retry || Date.now() - start + delay > budgetMs) {
          throw e instanceof WorldError ? e : new WorldError(String(e.message), { transient, tool: canonical, cause: e });
        }
        if (/connect|ECONNRESET|socket|session/i.test(e.message)) { try { await this.client?.close(); } catch {} this.client = null; }
        await sleep(delay + Math.random() * 200);
        delay = Math.min(delay * 2, 8000);
      }
    }
  }

  async close() { try { await this.client?.close(); } catch {} this.client = null; }
}
