# Aptly poster service

Makes the daily **"Doctors available today"** WhatsApp posters (1080×1350 PNG) and captions for every clinic, straight from the Aptly API. It needs no AI: plain Node.js code reads the schedules and headless Chromium draws the poster.

```
api.aptly.care ──► availability.js ──► template.js (HTML) ──► renderer.js (Chromium) ──► PNG
                                   └─► caption.js ─────────────────────────────────────► WhatsApp text
```

## How "available today" is decided

For each clinic in `GET /clinics?limit=100`:

1. Read the clinic (`GET /clinics/:id`) to get its doctors.
2. For each doctor, read `GET /doctors/:id`. This is the source of truth. The clinic endpoint's `nextSchedule` can be out of date after a schedule is edited that day.
3. Skip the doctor if `isOnLeave` is true.
4. Take that doctor's weekly `schedules` at this clinic for the date's weekday, ignoring deleted ones. A doctor can have more than one session in a day.
5. When generating for **today**, drop sessions that have already ended (`HIDE_ENDED_SESSIONS=false` to keep them).
6. Sort doctors by start time. Skip clinics with nobody available. Split clinics with more than 6 doctors into Part 1/2/…

The time zone is `Asia/Kolkata`.

## Setup

```bash
npm install
npx playwright install chromium   # or set CHROME_PATH to an installed Chrome
```

Node 18+.

## Use it

### 1. Command line (cron job)

```bash
npm run generate                      # today  → out/2026-12-07/
node src/cli.js --date 2026-12-08     # a given day
node src/cli.js --out /srv/posters    # another folder
```

The output folder holds `<clinic>.png`, `<clinic>_whatsapp.txt`, `all_captions.txt` and `posters.json`.

Every morning at 7:00 IST:

```
0 7 * * *  cd /srv/aptly-poster-service && node src/cli.js --out /srv/posters >> poster.log 2>&1
```

### 2. HTTP API (call it from your platform)

```bash
PORT=8080 POSTER_API_KEY=change-me npm start
```

| Request | Returns |
|---|---|
| `GET /posters?date=YYYY-MM-DD` | JSON: every poster with clinic, doctors, sessions, caption and `imageUrl` |
| `GET /posters/:clinicId.png?date=&part=` | The poster PNG |
| `GET /posters/:clinicId/caption?date=` | The WhatsApp caption (text) |
| `GET /posters/:clinicId.html?date=` | Poster as HTML (preview) |
| `GET /health` | `{ ok: true }` |

`date` defaults to today. Add `&refresh=1` after you change a schedule; otherwise results are cached for `CACHE_TTL` seconds. If `POSTER_API_KEY` is set, send it as `?key=` or the `x-api-key` header.

Example response:

```json
{
  "date": "2026-12-07",
  "count": 12,
  "posters": [{
    "clinicId": "368bcda5-0e0d-4d98-a584-d9df387ac74a",
    "clinic": "Mediland Medicals & Clinic",
    "part": 1, "parts": 1,
    "link": "https://app.aptly.care/c/368bcda5-…",
    "doctors": [{ "name": "Dr. Mohammed Sanif", "specialties": ["General Practitioner"], "sessions": ["4:00 PM – 8:00 PM"] }],
    "caption": "🩺 *Mediland Medicals & Clinic* — Doctors available today (Mon, 7 Dec) …",
    "imageUrl": "https://posters.example.com/posters/368bcda5-….png?date=2026-12-07&part=1"
  }]
}
```

### 3. As a library inside your Node backend

```js
import { buildPosters, closeBrowser } from './src/index.js';

const posters = await buildPosters({ date: '2026-12-07' });
for (const p of posters) {
  const png = await p.png();      // Buffer
  // upload png, store p.caption, send via WhatsApp API, …
}
await closeBrowser();
```

## Sending to clinics automatically (WhatsApp)

This service only produces the image and the text. To send them without doing it by hand, use the official **WhatsApp Business Platform (Cloud API)** with an approved template:

- an image header (`imageUrl` from this service),
- a body with the clinic and the doctor/time lines.

Loop over `GET /posters` each morning and send each poster to that clinic's phone number. The clinic API has `phoneNumber`. With Meta's Coexistence onboarding, your current WhatsApp Business number keeps working in the app. Don't use unofficial WhatsApp Web bots, because they risk getting the number banned.

## Settings (environment variables)

| Variable | Default | |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `POSTER_API_KEY` | *(empty)* | Require a key on requests |
| `CACHE_TTL` | `300` | Seconds to reuse fetched data |
| `API_CONCURRENCY` | `4` | Parallel requests to api.aptly.care |
| `HIDE_ENDED_SESSIONS` | `true` | Drop finished sessions when the date is today |
| `MAX_DOCTORS_PER_POSTER` | `6` | Split into parts above this |
| `CHROME_PATH` | *(bundled)* | Use a system Chrome instead of Playwright's |
| `PLACEHOLDER_PHOTO_IDS` | `DF27ZF` | Profile pictures that are only a grey avatar get initials instead |
| `CTA_TITLE` / `CTA_SUBTITLE` | `Book and track your token online` / `app.aptly.care` | Text in the blue bar |
| `CAPTION_CTA` | Malayalam booking line | Line above the link in the caption |
| `APTLY_API_BASE` / `APTLY_APP_BASE` | `https://api.aptly.care/api` / `https://app.aptly.care` | |

## Design

The design is in `src/template.js`. It uses brand blue `#2049BF`, navy `#191D2F` and background `#F5F7FC`, with Plus Jakarta Sans and Instrument Serif italic for "today". There are no shadows, and card size adapts to 1–6 doctors. Doctors without a photo get initials, and a broken photo URL also falls back to initials.

The bundled fonts in `assets/fonts/` are small Latin-only subsets. Other characters load from Google Fonts. For fully offline rendering, replace them with the full `.woff2` files from Google Fonts (SIL Open Font License).

## Test

```bash
CHROME_PATH=/usr/bin/google-chrome npm test
```

The test runs the whole pipeline against `test/fixtures/api.json`, a snapshot of real data plus a fake 7-doctor clinic, without network access. It checks these rules: ended session dropped, doctor on leave skipped, sort order, plus-code removed, empty clinic skipped, weekday switch, Part 1/2 split. It also writes the posters to `test/out/`.

## Per-clinic links
Every clinic gets a fixed page: `https://arshal-uix.github.io/aptly-posters/c/<clinic-name>/`.
Send it to the clinic once; every morning it shows that day's poster(s) with download/share buttons and the caption.
If nobody is available that day, the page says so (it never 404s). The list of all links is on the main page
("ക്ലിനിക്കുകൾക്ക് സ്ഥിരം ലിങ്ക്") and in `clinic-links.txt`. The link is made from the clinic's name in Aptly,
so renaming a clinic in Aptly changes its link.
