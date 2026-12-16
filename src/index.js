// Library entry point — use this if you want to call the generator from your own backend.
//
//   import { buildPosters } from 'aptly-poster-service';
//   const posters = await buildPosters({ date: '2026-12-06' });
//   for (const p of posters) { const png = await p.png(); /* upload / send */ }
//
import { getAvailability, makeApi, nowInZone } from './availability.js';
import { buildCaption } from './caption.js';
import { posterHtml, splitIntoPosters, storyHtml } from './template.js';
import { renderPng, closeBrowser } from './renderer.js';

export { getAvailability, makeApi, nowInZone, buildCaption, posterHtml, splitIntoPosters, renderPng, closeBrowser };

export const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Everything for one day: one entry per poster (clinics with more than 6 doctors get Part 1/2…).
 * Each entry: { clinicId, clinic, slug, part, parts, date, doctors, caption, html, png() }
 * The returned array also has `.clinics`: every clinic in Aptly (also those with nobody today),
 * as { clinicId, clinic, slug, phone, phone2, link, hasPoster } — used for the per-clinic pages.
 */
export async function buildPosters({ date, api, now } = {}) {
  const all = await getAvailability({ date, api, now, includeEmpty: true });
  const clinics = all.filter(c => c.doctors.length);
  const out = [];
  out.clinics = all.map(c => ({ clinicId: c.clinicId, clinic: c.clinic, slug: slugify(c.clinic), phone: c.phone, phone2: c.phone2, link: c.link, hasPoster: c.doctors.length > 0 }));
  for (const c of clinics) {
    const caption = buildCaption(c); // one caption per clinic, all doctors
    for (const p of splitIntoPosters(c)) {
      const html = posterHtml(p);
      out.push({
        clinicId: c.clinicId,
        clinic: c.clinic,
        slug: slugify(c.clinic) + (p.parts > 1 ? `-part${p.part}` : ''),
        part: p.part,
        parts: p.parts,
        date: c.date,
        dateLabel: c.dateLabel,
        link: c.link,
        phone: c.phone,
        phone2: c.phone2,
        doctors: p.doctors,
        caption,
        html,
        png: () => renderPng(html),
        // Instagram Story version (1080×1920) built around the poster PNG
        story: async png => renderPng(storyHtml({ posterPng: png || await renderPng(html), dateLabel: c.dateLabel }), { width: 1080, height: 1920 }),
      });
    }
  }
  return out;
}
