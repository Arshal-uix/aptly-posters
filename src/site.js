#!/usr/bin/env node
// Builds a small static website with today's posters + captions (for GitHub Pages).
//   node src/site.js --out site            → today
//   node src/site.js --out site --date 2026-12-08
import { mkdir, writeFile, readFile, rm, cp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPosters, closeBrowser, nowInZone } from './index.js';
import { config } from './config.js';
import { fixtureApi } from './availability.js';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ML_DAYS = ['ഞായർ', 'തിങ്കൾ', 'ചൊവ്വ', 'ബുധൻ', 'വ്യാഴം', 'വെള്ളി', 'ശനി'];
const ML_MONTHS = ['ജനുവരി', 'ഫെബ്രുവരി', 'മാർച്ച്', 'ഏപ്രിൽ', 'മേയ്', 'ജൂൺ', 'ജൂലൈ', 'ഓഗസ്റ്റ്', 'സെപ്റ്റംബർ', 'ഒക്ടോബർ', 'നവംബർ', 'ഡിസംബർ'];
const mlDate = d => { const [y, m, day] = d.split('-').map(Number); const wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay(); return `${ML_DAYS[wd]}, ${day} ${ML_MONTHS[m - 1]}`; };

const date = arg('date') || nowInZone().date;
const out = arg('out') || 'site';

try {
  // APTLY_FIXTURE=test/fixtures/api.json → offline test run
const api = process.env.APTLY_FIXTURE ? await fixtureApi(process.env.APTLY_FIXTURE) : undefined;
  const posters = await buildPosters({ date, api });
  await rm(out, { recursive: true, force: true });
  await mkdir(join(out, 'img'), { recursive: true });

  const items = [];
  const captions = [];
  for (const p of posters) {
    await writeFile(join(out, 'img', `${p.slug}.png`), await p.png());
    items.push({ slug: p.slug, clinic: p.parts > 1 ? `${p.clinic} (${p.part}/${p.parts})` : p.clinic, cap: p.caption });
    if (p.part === 1) captions.push(p.caption);
    console.log(`✓ ${p.slug}`);
  }

  const updated = new Intl.DateTimeFormat('en-IN', { timeZone: config.timeZone, hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'short' }).format(new Date());
  const tpl = await readFile(join(ROOT, 'site-template', 'index.html'), 'utf8');
  const html = tpl
    .replace('__DATE_ML__', mlDate(date))
    .replace('__COUNT__', String(new Set(posters.map(p => p.clinicId)).size))
    .replace('__UPDATED__', updated)
    .replace('__DATA__', JSON.stringify(items).replace(/</g, '\\u003c'));
  await writeFile(join(out, 'index.html'), html);
  // PWA files: manifest, service worker, icons
  await cp(join(ROOT, 'site-template'), out, { recursive: true, filter: src => !src.endsWith('index.html') });
  await writeFile(join(out, 'index.html'), html);
  await writeFile(join(out, 'all_captions.txt'), captions.join('\n\n────────────\n\n') + '\n');
  await writeFile(join(out, '.nojekyll'), '');
  console.log(`\nSite for ${date}: ${posters.length} poster(s) → ${out}/`);
} finally {
  await closeBrowser();
}
