#!/usr/bin/env node
// Sends today's posters to each clinic on WhatsApp (Meta WhatsApp Cloud API, approved template).
//
//   node src/send.js --posters site/posters.json [--resend]
//
// Settings (GitHub → Settings → Secrets and variables → Actions):
//   Secrets:   WHATSAPP_TOKEN            permanent (system user) access token
//              WHATSAPP_PHONE_NUMBER_ID  the sender number's Phone number ID (not the phone number)
//   Variables: WHATSAPP_MODE             off | test | live      (default off)
//              WHATSAPP_TEST_TO          your own number, e.g. 919876543210 (test mode sends everything here)
//              WHATSAPP_TEMPLATE         template name           (default daily_doctors)
//              WHATSAPP_LANG             template language code  (default en)
//              WHATSAPP_SKIP             clinic IDs to skip, comma separated (optional)
//              SITE_URL                  Pages URL (default https://arshal-uix.github.io/aptly-posters)
//
// Each clinic gets at most one message per day; state/sent.json remembers who got what.
// --resend sends again even if already sent today.
import { readFile, writeFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const arg = n => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const flag = n => process.argv.includes(`--${n}`);
const env = (k, d = '') => (process.env[k] || d).trim();

const MODE = env('WHATSAPP_MODE', 'off').toLowerCase();
const TOKEN = env('WHATSAPP_TOKEN');
const PHONE_ID = env('WHATSAPP_PHONE_NUMBER_ID');
const TEMPLATE = env('WHATSAPP_TEMPLATE', 'daily_doctors');
const LANG = env('WHATSAPP_LANG', 'en');
const GRAPH = env('GRAPH_VERSION', 'v23.0');
const TEST_TO = env('WHATSAPP_TEST_TO').replace(/\D/g, '');
const SKIP = new Set(env('WHATSAPP_SKIP').split(',').map(s => s.trim()).filter(Boolean));
const SITE = env('SITE_URL', 'https://arshal-uix.github.io/aptly-posters').replace(/\/$/, '');
const POSTERS = arg('posters') || 'site/posters.json';
const STATE = arg('state') || 'state/sent.json';
const DRY = flag('dry-run');
const RESEND = flag('resend') || env('RESEND') === 'true';

const summary = [];
const log = s => { console.log(s); summary.push(s); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// WhatsApp template variables: no newlines/tabs, no 4+ spaces, keep it short.
const clean = (s, max = 900) => {
  s = String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
};

export function buildMessage(p, to, site = SITE) {
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: TEMPLATE,
      language: { code: LANG },
      components: [
        { type: 'header', parameters: [{ type: 'image', image: { link: `${site}/img/${p.slug}.png?v=${p.hash}` } }] },
        { type: 'body', parameters: [
          { type: 'text', text: clean(p.parts > 1 ? `${p.clinic} (${p.part}/${p.parts})` : p.clinic, 60) },
          { type: 'text', text: clean(p.dateLabel, 30) },
          { type: 'text', text: clean(p.doctorsLine, 700) },
        ] },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: p.clinicId }] },
      ],
    },
  };
}

async function waitForImage(url) {
  for (let i = 0; i < 18; i++) {           // up to ~3 minutes for Pages to go live
    try { const r = await fetch(url, { method: 'HEAD' }); if (r.ok) return true; } catch {}
    await sleep(10_000);
  }
  return false;
}

// posters.json from a file, or from the live site (waits until the new build is published)
async function loadPosters(src) {
  if (!/^https?:/.test(src)) return JSON.parse(await readFile(src, 'utf8'));
  const want = env('EXPECT_DATE');
  for (let i = 0; i < 18; i++) {
    try {
      const r = await fetch(`${src}?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); if (!want || j.date === want) return j; }
    } catch {}
    await sleep(10_000);
  }
  throw new Error(`Could not load ${src}${want ? ` for ${want}` : ''}`);
}

async function send(body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await fetch(`https://graph.facebook.com/${GRAPH}/${PHONE_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, id: j.messages?.[0]?.id };
    const err = j.error ? `${j.error.code} ${j.error.message}${j.error.error_data?.details ? ' — ' + j.error.error_data.details : ''}` : `HTTP ${r.status}`;
    if (r.status >= 500 || r.status === 429) { await sleep(2000 * attempt); continue; }
    return { ok: false, err };
  }
  return { ok: false, err: 'gave up after retries' };
}

async function main() {
  if (!['test', 'live'].includes(MODE)) { log(`WhatsApp sending is off (WHATSAPP_MODE=${MODE}). Nothing sent.`); return; }
  if (!DRY && (!TOKEN || !PHONE_ID)) throw new Error('WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID secrets are missing.');
  if (MODE === 'test' && !TEST_TO) throw new Error('WHATSAPP_MODE=test needs WHATSAPP_TEST_TO (your own number).');

  const { date, posters } = await loadPosters(POSTERS);
  let state = {};
  try { state = JSON.parse(await readFile(STATE, 'utf8')); } catch {}
  // keep only the last 7 days
  for (const d of Object.keys(state).sort().slice(0, -7)) delete state[d];
  const key = MODE === 'test' ? `${date}:test` : date;
  const today = (state[key] ||= {});

  log(`### WhatsApp — ${date} (${MODE}${DRY ? ', dry run' : ''})`);
  if (!posters.length) { log('No posters today.'); return; }

  if (!DRY) {
    const first = `${SITE}/img/${posters[0].slug}.png?v=${posters[0].hash}`;
    if (!(await waitForImage(first))) throw new Error(`Poster images are not live yet: ${first}`);
  }

  let sent = 0, failed = 0, skipped = 0;
  for (const p of posters) {
    const name = p.parts > 1 ? `${p.clinic} (${p.part}/${p.parts})` : p.clinic;
    if (SKIP.has(p.clinicId)) { log(`- ⏭️ ${name}: skipped (WHATSAPP_SKIP)`); skipped++; continue; }
    const to = MODE === 'test' ? TEST_TO : p.wa;
    if (!to) { log(`- ⚠️ ${name}: no WhatsApp number`); failed++; continue; }
    if (today[p.slug] && !RESEND) { log(`- ⏭️ ${name}: already sent today`); skipped++; continue; }
    const body = buildMessage(p, to);
    if (DRY) { log(`- 🧪 ${name} → ${to}`); console.log(JSON.stringify(body)); continue; }
    const r = await send(body);
    if (r.ok) { today[p.slug] = { to, hash: p.hash, id: r.id, at: new Date().toISOString() }; log(`- ✅ ${name} → +${to}`); sent++; }
    else { log(`- ❌ ${name} → +${to}: ${r.err}`); failed++; }
    await sleep(400);
  }
  log(`\nSent ${sent}, skipped ${skipped}, failed ${failed}.`);
  if (!DRY) { await mkdir(dirname(STATE), { recursive: true }); await writeFile(STATE, JSON.stringify(state, null, 2) + '\n'); }
  if (failed && !sent) process.exitCode = 1;
}

try { await main(); }
catch (e) { log(`❌ ${e.message}`); process.exitCode = 1; }
finally { if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary.join('\n') + '\n'); }
