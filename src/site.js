#!/usr/bin/env node
// Builds a small static website with today's posters + captions (for GitHub Pages).
//   node src/site.js --out site            → today
//   node src/site.js --out site --date 2026-12-08
import { mkdir, writeFile, readFile, rm, cp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildPosters, closeBrowser, nowInZone } from './index.js';
import { config } from './config.js';
import { fixtureApi } from './availability.js';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ML_DAYS = ['ഞായർ', 'തിങ്കൾ', 'ചൊവ്വ', 'ബുധൻ', 'വ്യാഴം', 'വെള്ളി', 'ശനി'];
const ML_MONTHS = ['ജനുവരി', 'ഫെബ്രുവരി', 'മാർച്ച്', 'ഏപ്രിൽ', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗസ്റ്റ്', 'സെപ്റ്റംബർ', 'ഒക്ടോബർ', 'നവംബർ', 'ഡിസംബർ'];
const mlDate = d => { const [y, m, day] = d.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay(); return `${ML_DAYS[wd]}, ${day} ${ML_MONTHS[m - 1]}`; };

const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = arg('date') || nowInZone().date;

// WhatsApp number per clinic. Default: the clinic's phone number in the Aptly app.
// To use a different WhatsApp number, add it to clinic-whatsapp.json: { "<clinicId>": "9876543210" }
const waNumber = raw => { const d = String(raw || '').replace(/\D/g, ''); if (!d) return null; if (d.length === 10) return '91' + d; if (d.length === 11 && d.startsWith('0')) return '91' + d.slice(1); return d; };
const showNumber = n => n && n.startsWith('91') && n.length === 12 ? `+91 ${n.slice(2, 7)} ${n.slice(7)}` : (n ? `+${n}` : '');
let overrides = {};
try { overrides = JSON.parse(await readFile(join(ROOT, 'clinic-whatsapp.json'), 'utf8')); } catch {}
const out = arg('out') || 'site';

try {
  // APTLY_FIXTURE=test/fixtures/api.json → offline test run
const api = process.env.APTLY_FIXTURE ? await fixtureApi(process.env.APTLY_FIXTURE) : undefined;
  const posters = await buildPosters({ date, api });
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'img'), { recursive: true });
  await mkdir(join(out, 'story'), { recursive: true });

  const items = [];
  const captions = [];
  const contacts = [];
  const sendList = []; // used by src/send.js (automatic WhatsApp sending)
  const byClinic = {}; // clinicId → [{ slug, hash }] for the per-clinic pages
  for (const p of posters) {
    const png = await p.png();
    await writeFile(join(out, 'img', `${p.slug}.png`), png);
    await writeFile(join(out, 'story', `${p.slug}.png`), await p.story(png));
    const wa = waNumber(overrides[p.clinicId] || p.phone);
    sendList.push({
      clinicId: p.clinicId, clinic: p.clinic, slug: p.slug, part: p.part, parts: p.parts,
      date: p.date, dateLabel: p.dateLabel, wa, link: p.link,
      doctorsLine: p.doctors.map(d => `${d.name}${d.specialties?.length ? ` (${d.specialties.join(', ')})` : ''} ${d.sessions.map(s => s.label).join(', ')}`).join(' • '),
      hash: createHash('sha1').update(png).digest('hex').slice(0, 10),
    });
    (byClinic[p.clinicId] ||= { caption: p.caption, posters: [] }).posters.push({ slug: p.slug, hash: sendList.at(-1).hash });
    items.push({ slug: p.slug, link: p.link, clinic: p.parts > 1 ? `${p.clinic} (${p.part}/${p.parts})` : p.clinic, cap: p.caption, wa, waShow: showNumber(wa) });
    if (p.part === 1) contacts.push({ clinicId: p.clinicId, clinic: p.clinic, whatsapp: wa, source: overrides[p.clinicId] ? 'clinic-whatsapp.json' : 'Aptly app phoneNumber', appPhone: p.phone, appAltPhone: p.phone2 });
    if (p.part === 1) captions.push(p.caption);
    console.log(`✓ ${p.slug}`);
  }

  const updated = new Intl.DateTimeFormat('en-IN', { timeZone: config.timeZone, hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'short' }).format(new Date());
  // Per-clinic pages: one fixed link per clinic (c/<clinic-name>/), the same every day.
  // Clinics with nobody today still get a page that says so, so a saved link never breaks.
  const clinicTpl = await readFile(join(ROOT, 'site-template', 'clinic.html'), 'utf8');
  const links = [];
  const usedSlugs = new Set();
  for (const c of posters.clinics || []) {
    let slug = c.slug || 'clinic';
    for (let n = 2; usedSlugs.has(slug); n++) slug = `${c.slug}-${n}`;
    usedSlugs.add(slug);
    const today = byClinic[c.clinicId];
    const data = {
      clinic: c.clinic, date, dateMl: mlDate(date), updated,
      cap: today?.caption || '',
      posters: (today?.posters || []).map(x => ({ img: `../../img/${x.slug}.png?v=${x.hash}`, story: `../../story/${x.slug}.png?v=${x.hash}`, file: `${x.slug}-${date}.png` })),
    };
    const page = clinicTpl
      .replaceAll('__TITLE__', () => escHtml(c.clinic))
      .replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c'));
    await mkdir(join(out, 'c', slug), { recursive: true });
    await writeFile(join(out, 'c', slug, 'index.html'), page);
    const wa = waNumber(overrides[c.clinicId] || c.phone);
    links.push({ clinicId: c.clinicId, clinic: c.clinic, url: `${config.siteUrl}/c/${slug}/`, today: !!today, wa, waShow: showNumber(wa) });
  }

  const tpl = await readFile(join(ROOT, 'site-template', 'index.html'), 'utf8');
  const html = tpl
    .replace('__DATE_ML__', mlDate(date))
    .replace('__COUNT__', String(new Set(posters.map(p => p.clinicId)).size))
    .replace('__UPDATED__', updated)
    .replace('__DATA__', JSON.stringify(items).replace(/</g, '\\u003c'))
    .replace('__LINKS__', () => JSON.stringify(links).replace(/</g, '\\u003c'));
  await writeFile(join(out, 'index.html'), html);
  // PWA files: manifest, service worker, icons
  await cp(join(ROOT, 'site-template'), out, { recursive: true, filter: src => !src.endsWith('index.html') && !src.endsWith('clinic.html') });
  await writeFile(join(out, 'index.html'), html);
  await writeFile(join(out, 'all_captions.txt'), captions.join('\n\n────────────\n\n') + '\n');
  await writeFile(join(out, '.nojekyll'), '');
  await writeFile(join(out, 'contacts.json'), JSON.stringify(contacts, null, 2));
  await writeFile(join(out, 'clinic-links.json'), JSON.stringify(links, null, 2));
  await writeFile(join(out, 'clinic-links.txt'), links.map(l => `${l.clinic}\n${l.url}`).join('\n\n') + '\n');
  await writeFile(join(out, 'posters.json'), JSON.stringify({ date, posters: sendList }, null, 2));
  console.log(`\nSite for ${date}: ${posters.length} poster(s) → ${out}/`);
} finally {
  await closeBrowser();
}
