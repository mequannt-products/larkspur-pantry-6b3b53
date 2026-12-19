// Tiny JSON-over-HTTP helpers used by product apps (no framework).
import http from 'node:http';

export function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function sendJson(res, code, obj) {
  const s = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s) });
  res.end(s);
}

/** Serve the product-app contract: GET /health and POST /deliver. */
export function serveApp({ port, version, onDeliver, onHealth }) {
  let inflight = 0;
  const server = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url.startsWith('/health')) {
        const extra = onHealth ? await onHealth() : {};
        return sendJson(res, 200, { ok: true, version, inflight, ...extra });
      }
      if (req.method === 'POST' && req.url.startsWith('/deliver')) {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
        inflight++;
        try { return sendJson(res, 200, await onDeliver(body)); }
        finally { inflight--; }
      }
      sendJson(res, 404, { error: 'not found' });
    } catch (e) {
      sendJson(res, 500, { error: String(e && e.message || e) });
    }
  });
  server.keepAliveTimeout = 65000;
  return new Promise(resolve => server.listen(port, '127.0.0.1', () => resolve(server)));
}
