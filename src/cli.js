#!/usr/bin/env node
// Generate every poster + caption for a day into a folder.
//   node src/cli.js                       → today, ./out/<date>/
//   node src/cli.js --date 2026-12-07     → a specific day
//   node src/cli.js --out /srv/posters    → another folder
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildPosters, closeBrowser, nowInZone } from './index.js';

const arg = name => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };

const date = arg('date') || nowInZone().date;
const outDir = join(arg('out') || 'out', date);

try {
  const posters = await buildPosters({ date });
  await mkdir(outDir, { recursive: true });
  const all = [];
  for (const p of posters) {
    await writeFile(join(outDir, `${p.slug}.png`), await p.png());
    if (p.part === 1) {
      await writeFile(join(outDir, `${p.slug.replace(/-part1$/, '')}_whatsapp.txt`), p.caption);
      all.push(p.caption);
    }
    console.log(`✓ ${p.slug}  (${p.doctors.length} doctor${p.doctors.length > 1 ? 's' : ''})`);
  }
  await writeFile(join(outDir, 'all_captions.txt'), all.join('\n\n────────────\n\n') + '\n');
  await writeFile(join(outDir, 'posters.json'), JSON.stringify(posters.map(({ html, png, ...rest }) => rest), null, 2));
  console.log(`\n${posters.length} poster(s) for ${date} → ${outDir}`);
} finally {
  await closeBrowser();
}
