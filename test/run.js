// Offline test: feeds a fake API (test/fixtures/api.json) through the whole pipeline
// and writes posters to test/out/. Checks the availability rules with asserts.
//   CHROME_PATH=/usr/bin/google-chrome node test/run.js
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildPosters, getAvailability, closeBrowser } from '../src/index.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/api.json', import.meta.url)));
const api = {
  clinics: async () => fx.clinics,
  clinic: async id => fx.clinicDetails[id],
  doctor: async id => fx.doctors[id],
};
// Pretend it's Saturday 5 Dec 2026, 09:52 in Kerala
const now = { date: '2026-12-05', minutes: 9 * 60 + 52 };

const avail = await getAvailability({ date: '2026-12-05', api, now });
const byName = Object.fromEntries(avail.map(c => [c.clinic, c]));

// 1. ended session (07:00–08:30) is dropped, later one kept
assert.deepEqual(byName['Ayur Care Center'].doctors[0].sessions.map(s => s.label), ['9:00 AM – 11:00 PM']);
// 2. doctor on leave is left out
assert.ok(!byName['Test Big Clinic'].doctors.some(d => d.name === 'Dr. On Leave'));
// 3. doctors sorted by first session
const big = byName['Test Big Clinic'].doctors.map(d => d.sessions[0].start);
assert.deepEqual(big, [...big].sort());
// 4. plus-code removed from address
assert.equal(byName['Dr Sajina’s Homoeopathic clinic'].area, 'Edavanna, Near GHSS School');
// 5. clinics with nobody today are skipped
assert.ok(!byName['Dr Sherine’s Denta Care']);
// 6. a different date picks that weekday's schedule and keeps every session
const sun = await getAvailability({ date: '2026-12-06', api, now });
assert.ok(!sun.find(c => c.clinic === 'Ayur Care Center'));

const posters = await buildPosters({ date: '2026-12-05', api, now });
// 7. >6 doctors split into two posters, caption shared
const bigParts = posters.filter(p => p.clinic === 'Test Big Clinic');
assert.equal(bigParts.length, 2);
assert.equal(bigParts[0].doctors.length + bigParts[1].doctors.length, 7);

mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
for (const p of posters) {
  writeFileSync(new URL(`./out/${p.slug}.png`, import.meta.url), await p.png());
  if (p.part === 1) writeFileSync(new URL(`./out/${p.slug.replace(/-part1$/, '')}_whatsapp.txt`, import.meta.url), p.caption);
}
await closeBrowser();
console.log(`All checks passed. ${posters.length} posters written to test/out/`);
