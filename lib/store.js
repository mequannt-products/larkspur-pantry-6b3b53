// File-backed key/value store shared by every version of a product.
// One JSON file per key, written atomically (tmp + rename). `claim` uses
// exclusive create ('wx') so exactly one caller wins, across processes.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export function safeKey(key) {
  const s = String(key);
  const clean = s.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80);
  if (clean === s) return clean;
  return clean + '-' + crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
}

export class Store {
  constructor(dir) { this.dir = dir; }
  file(ns, key) { return path.join(this.dir, safeKey(ns), safeKey(key) + '.json'); }

  async get(ns, key) {
    try { return JSON.parse(await fs.readFile(this.file(ns, key), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return undefined; throw e; }
  }

  async put(ns, key, value) {
    const f = this.file(ns, key);
    await fs.mkdir(path.dirname(f), { recursive: true });
    const tmp = `${f}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(value, null, 2));
    await fs.rename(tmp, f);
    return value;
  }

  /** Create the key only if it does not exist. Returns true if this caller created it. */
  async claim(ns, key, value) {
    const f = this.file(ns, key);
    await fs.mkdir(path.dirname(f), { recursive: true });
    try { await fs.writeFile(f, JSON.stringify(value, null, 2), { flag: 'wx' }); return true; }
    catch (e) { if (e.code === 'EEXIST') return false; throw e; }
  }

  async list(ns) {
    try {
      const names = await fs.readdir(path.join(this.dir, safeKey(ns)));
      const out = [];
      for (const n of names) if (n.endsWith('.json')) {
        try { out.push(JSON.parse(await fs.readFile(path.join(this.dir, safeKey(ns), n), 'utf8'))); } catch { /* partial */ }
      }
      return out;
    } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  }

  /** Serialise read-modify-write on one key with a lock directory. */
  async update(ns, key, fn, { timeoutMs = 15000 } = {}) {
    const lock = this.file(ns, key) + '.lock';
    await fs.mkdir(path.dirname(lock), { recursive: true });
    const start = Date.now();
    for (;;) {
      try { await fs.mkdir(lock); break; }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try { const st = await fs.stat(lock); if (Date.now() - st.mtimeMs > 30000) { await fs.rm(lock, { recursive: true, force: true }); continue; } } catch {}
        if (Date.now() - start > timeoutMs) throw new Error(`lock timeout on ${ns}/${key}`);
        await new Promise(r => setTimeout(r, 15 + Math.random() * 30));
      }
    }
    try {
      const cur = await this.get(ns, key);
      const next = await fn(cur);
      if (next !== undefined) await this.put(ns, key, next);
      return next;
    } finally { await fs.rm(lock, { recursive: true, force: true }); }
  }
}
