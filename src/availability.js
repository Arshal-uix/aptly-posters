// Works out which doctors are available at each clinic on a given date,
// using the same data the Aptly app shows:
//   GET /clinics?limit=100        → list of clinics
//   GET /clinics/:id              → clinic details + its doctors
//   GET /doctors/:id              → the doctor's weekly schedules per clinic + leave status
// The doctor endpoint is the source of truth: the clinic endpoint's `nextSchedule`
// can lag behind schedule edits made the same day.
import { config } from './config.js';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Today's date (YYYY-MM-DD) and current minutes-since-midnight in the clinic time zone. */
export function nowInZone(timeZone = config.timeZone, at = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(at).map(p => [p.type, p.value]),
  );
  const hour = Number(parts.hour) % 24;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: hour * 60 + Number(parts.minute) };
}

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** "Sat, 5 Dec" */
export function shortDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = dt.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  const mon = dt.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `${wd}, ${d} ${mon}`;
}

const toMinutes = hhmmss => { const [h, m] = hhmmss.split(':').map(Number); return h * 60 + m; };

/** "13:30:00" → "1:30 PM" */
export function fmtTime(hhmmss) {
  const [h, m] = hhmmss.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Drop Google plus-codes like "68R+9MX, " from the start of an address. */
export function cleanAddress(addr = '') {
  return addr.replace(/^[0-9A-Z]{2,8}\+[0-9A-Z]{2,4},\s*/, '').trim();
}

export function cleanName(name = '') {
  return name.replace(/\s+/g, ' ').trim();
}

/** Small promise pool so we never fire more than `limit` requests at once. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx], idx); }
  });
  await Promise.all(workers);
  return out;
}

export function makeApi(fetchImpl = globalThis.fetch, base = config.apiBase) {
  async function get(path) {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetchImpl(`${base}${path}`, { headers: { accept: 'application/json' }, cache: 'no-store' });
        if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status} for ${path}`);
        if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${path}`), { fatal: true });
        const body = await res.json();
        return body.data;
      } catch (e) {
        lastErr = e;
        if (e.fatal) break;
        await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
      }
    }
    throw lastErr;
  }
  return {
    clinics: () => get('/clinics?limit=100'),
    clinic: id => get(`/clinics/${id}`),
    doctor: id => get(`/doctors/${id}`),
  };
}

/**
 * Returns [{ clinicId, clinic, address, area, logo, link, date, dateLabel,
 *            doctors: [{ id, name, specialties[], photo, sessions:[{start,stop,label}] }] }]
 * Only clinics with at least one available doctor are returned, unless includeEmpty is set
 * (then clinics with nobody today come back with doctors: []).
 */
export async function getAvailability({ date, api = makeApi(), now = nowInZone(), hideEnded = config.hideEndedSessions, includeEmpty = false } = {}) {
  date = date || now.date;
  const weekday = weekdayOf(date);
  const isToday = date === now.date;

  const clinics = await api.clinics();
  const results = await mapLimit(clinics, config.concurrency, async c => {
    const detail = await api.clinic(c.id);
    const docs = await mapLimit(detail.doctors || [], config.concurrency, async x => {
      const dd = await api.doctor(x.id);
      if (dd?.isOnLeave) return null;
      const centers = dd?.medicalCenters || [];
      const mc = centers.find(m => m.id === c.id) || (centers.length === 1 ? centers[0] : null);
      let sessions = (mc?.schedules || [])
        .filter(s => s.dayOfWeek === weekday && !s.deletedAt)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (isToday && hideEnded) sessions = sessions.filter(s => toMinutes(s.stopTime) > now.minutes);
      if (!sessions.length) return null;

      const pic = x.profilePicture || dd.profilePicture || '';
      const isPlaceholder = config.placeholderPhotoIds.some(p => pic.includes(p));
      return {
        id: x.id,
        name: cleanName(x.name),
        specialties: (x.specialties || []).map(s => s.name),
        photo: pic && !isPlaceholder ? pic : null,
        sessions: sessions.map(s => ({
          start: s.startTime, stop: s.stopTime,
          label: `${fmtTime(s.startTime)} – ${fmtTime(s.stopTime)}`,
        })),
      };
    });
    const doctors = docs.filter(Boolean).sort((a, b) => a.sessions[0].start.localeCompare(b.sessions[0].start));
    if (!doctors.length && !includeEmpty) return null;
    return {
      clinicId: c.id,
      clinic: cleanName(detail.name),
      address: detail.address || '',
      area: cleanAddress(detail.address),
      logo: detail.profilePicture || null,
      phone: detail.phoneNumber || null,
      phone2: detail.alternatePhoneNumber || null,
      link: `${config.appBase}/c/${c.id}`,
      date,
      dateLabel: shortDate(date),
      doctors,
    };
  });
  return results.filter(Boolean).sort((a, b) => a.clinic.localeCompare(b.clinic));
}

/** Fake API backed by a JSON snapshot (see test/fixtures/api.json) — for offline tests. */
export async function fixtureApi(file) {
  const { readFile } = await import('node:fs/promises');
  const fx = JSON.parse(await readFile(file, 'utf8'));
  return { clinics: async () => fx.clinics, clinic: async id => fx.clinicDetails[id], doctor: async id => fx.doctors[id] };
}
