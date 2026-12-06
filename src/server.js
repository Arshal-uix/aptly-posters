#!/usr/bin/env node
// Small HTTP API (no framework) so your platform can fetch posters directly.
//
//   GET /health
//   GET /posters?date=YYYY-MM-DD            → JSON list: clinic, doctors, caption, image URL
//   GET /posters/:clinicId.png?date=&part=  → the poster image
//   GET /posters/:clinicId.html?date=&part= → the poster as HTML (preview / debugging)
//   GET /posters/:clinicId/caption?date=    → WhatsApp caption (text/plain)
//
// date defaults to today (Asia/Kolkata). Add &refresh=1 to skip the cache.
// If POSTER_API_KEY is set, send it as ?key=… or header x-api-key.
import http from 'node:http';
import { config } from './config.js';
import { buildPosters, nowInZone, closeBrowser } from './index.js';

const cache = new Map(); // date → { at, posters }
const pngCache = new Map(); // `${date}:${clinicId}:${part}` → Buffer

async function postersFor(date, refresh) {
  const hit = cache.get(date);
  if (hit && !refresh && Date.now() - hit.at < config.cacheTtl * 1000) return hit.posters;
  const posters = await buildPosters({ date });
  cache.set(date, { at: Date.now(), posters });
  for (const k of pngCache.keys()) if (k.startsWith(`${date}:`)) pngCache.delete(k);
  return posters;
}

const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body, null, 2));
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/health') return send(res, 200, { ok: true });

    if (config.apiKey && (url.searchParams.get('key') || req.headers['x-api-key']) !== config.apiKey) {
      return send(res, 401, { error: 'unauthorized' });
    }

    const date = url.searchParams.get('date') || nowInZone().date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: 'date must be YYYY-MM-DD' });
    const refresh = url.searchParams.get('refresh') === '1';
    const part = Number(url.searchParams.get('part') || 1);
    const base = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`;
    const keyQs = config.apiKey ? `&key=${encodeURIComponent(url.searchParams.get('key') || '')}` : '';

    if (url.pathname === '/posters') {
      const posters = await postersFor(date, refresh);
      return send(res, 200, {
        date,
        count: posters.length,
        posters: posters.map(p => ({
          clinicId: p.clinicId, clinic: p.clinic, part: p.part, parts: p.parts, link: p.link,
          doctors: p.doctors.map(d => ({ name: d.name, specialties: d.specialties, sessions: d.sessions.map(s => s.label) })),
          caption: p.caption,
          imageUrl: `${base}/posters/${p.clinicId}.png?date=${date}&part=${p.part}${keyQs}`,
        })),
      });
    }

    const m = url.pathname.match(/^\/posters\/([0-9a-f-]{36})(\.png|\.html|\/caption)$/i);
    if (m) {
      const [, clinicId, kind] = m;
      const posters = await postersFor(date, refresh);
      const p = posters.find(x => x.clinicId === clinicId && x.part === part);
      if (!p) return send(res, 404, { error: 'no doctors available at this clinic on this date' });
      if (kind === '/caption') return send(res, 200, p.caption, 'text/plain; charset=utf-8');
      if (kind === '.html') return send(res, 200, p.html, 'text/html; charset=utf-8');
      const key = `${date}:${clinicId}:${part}`;
      if (!pngCache.has(key)) pngCache.set(key, await p.png());
      return send(res, 200, pngCache.get(key), 'image/png');
    }

    return send(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(config.port, () => console.log(`Aptly poster service on http://localhost:${config.port}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { server.close(); await closeBrowser(); process.exit(0); });
