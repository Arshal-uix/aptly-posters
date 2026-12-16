// All settings can be overridden with environment variables.
const env = process.env;

export const config = {
  // Aptly public API
  apiBase: env.APTLY_API_BASE || 'https://api.aptly.care/api',
  // Public booking link for a clinic: {base}/c/{clinicId}
  appBase: env.APTLY_APP_BASE || 'https://app.aptly.care',
  // Where the posters website is published (GitHub Pages). Used for the per-clinic links.
  siteUrl: (env.SITE_URL || 'https://arshal-uix.github.io/aptly-posters').replace(/\/$/, ''),
  // Clinic time zone — decides what "today" and "already ended" mean.
  timeZone: env.TZ_NAME || 'Asia/Kolkata',

  // HTTP server
  port: Number(env.PORT || 8080),
  // Optional shared secret. If set, every request needs ?key=... or header x-api-key.
  apiKey: env.POSTER_API_KEY || '',
  // How long fetched availability is reused before hitting the API again (seconds).
  cacheTtl: Number(env.CACHE_TTL || 300),

  // How many API requests run at once (keeps us polite to api.aptly.care).
  concurrency: Number(env.API_CONCURRENCY || 4),

  // Leave out sessions that have already finished when generating for today.
  hideEndedSessions: (env.HIDE_ENDED_SESSIONS || 'true') === 'true',

  // Max doctors on one poster; more are split into Part 1/2/…
  maxDoctorsPerPoster: Number(env.MAX_DOCTORS_PER_POSTER || 6),

  // Chromium used for rendering. Leave empty to use Playwright's bundled Chromium
  // (run `npx playwright install chromium` once), or point to a system Chrome.
  chromePath: env.CHROME_PATH || '',

  // Profile pictures in the app that are only a grey placeholder avatar.
  // Doctors whose picture URL contains one of these get initials instead.
  placeholderPhotoIds: (env.PLACEHOLDER_PHOTO_IDS || 'DF27ZF').split(',').map(s => s.trim()).filter(Boolean),

  // Text
  ctaTitle: env.CTA_TITLE || 'Book and track your token online',
  ctaSubtitle: env.CTA_SUBTITLE || 'app.aptly.care',
  captionCta: env.CAPTION_CTA || 'ക്യൂവിൽ നിൽക്കാതെ ടോക്കൺ ബുക്ക് ചെയ്യൂ, ഊഴം ലൈവ് ആയി കാണൂ 👇',
};
