// HTML/CSS for one 1080×1350 poster. Rendered to PNG by renderer.js.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from './config.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const asDataUri = (file, mime) => `data:${mime};base64,${readFileSync(join(ROOT, file)).toString('base64')}`;

// Bundled so posters render the same with or without internet. These are small
// subsets (Latin letters only); any other character falls back to Google Fonts.
const FONT_JAKARTA = asDataUri('assets/fonts/plus-jakarta.woff2', 'font/woff2');
const FONT_SERIF = asDataUri('assets/fonts/instrument-serif-italic.woff2', 'font/woff2');
const LOGO = asDataUri('assets/logo-dark.png', 'image/png');
const STORY_BG = asDataUri('assets/story-bg.jpg', 'image/jpeg');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const initials = name => name.replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();

const shortSpec = specs => specs.slice(0, 2).join(', ') + (specs.length > 2 ? ` +${specs.length - 2}` : '');

/**
 * @param {object} p  one poster: { clinic, area, logo, dateLabel, doctors[], part?, parts? }
 */
export function posterHtml(p) {
  const docs = p.doctors;
  const n = docs.length;
  const compact = n >= 4;
  const gap = n <= 4 ? 22 : 14;
  const cardH = Math.min({ 1: 300, 2: 250, 3: 210, 4: 132, 5: 112, 6: 96 }[n] ?? 96, Math.floor((640 - gap * (n - 1)) / n));
  const photo = cardH - (compact ? 28 : 56);
  const nameLen = p.clinic.length;
  const clinicSize = nameLen <= 26 ? 50 : nameLen <= 34 ? 44 : 40;

  const cards = docs.map(d => {
    const img = d.photo ? `<img src="${esc(d.photo)}" alt="">` : `<span>${esc(initials(d.name))}</span>`;
    const time = d.sessions.map(s => s.label).join(', ');
    const spec = shortSpec(d.specialties);
    const body = compact
      ? `<div class="row2"><span class="sp">${esc(spec)}</span><span class="tm"><i></i>${esc(time)}</span></div>`
      : `<div class="sp">${esc(spec)}</div><div class="tm"><i></i>${esc(time)}</div>`;
    return `<div class="card${compact ? ' compact' : ''}" style="height:${cardH}px">
      <div class="ph" style="width:${photo}px;height:${photo}px">${img}</div>
      <div class="info"><div class="nm">${esc(d.name)}</div>${body}</div></div>`;
  }).join('');

  const logo = p.logo
    ? `<img class="clogo" src="${esc(p.logo)}" alt="">`
    : `<div class="cmono">${esc(p.clinic[0] || '')}</div>`;
  const partTag = p.parts > 1 ? ` <span class="part">Part ${p.part}/${p.parts}</span>` : '';

  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Instrument+Serif:ital@1&display=block">
<style>
@font-face{font-family:'Jakarta';src:url(${FONT_JAKARTA}) format('woff2');font-weight:200 800}
@font-face{font-family:'Serif';src:url(${FONT_SERIF}) format('woff2');font-style:italic}
*{margin:0;padding:0;box-sizing:border-box;box-shadow:none!important;text-shadow:none!important}
:root{--blue:#2049BF;--navy:#191D2F;--bg:#F5F7FC;--sans:'Jakarta','Plus Jakarta Sans',sans-serif}
body{width:1080px;height:1350px;overflow:hidden;font-family:var(--sans);color:var(--navy);position:relative;
  background:radial-gradient(70% 45% at 85% 0%,#CFDCFF 0%,transparent 70%),radial-gradient(60% 40% at 0% 100%,#DCE6FF 0%,transparent 70%),var(--bg)}
.top{position:absolute;left:70px;right:70px;top:60px;display:flex;justify-content:space-between;align-items:center}
.top img{width:200px}
.badge{font:700 22px var(--sans);color:#14A05A;background:#E3F5EC;padding:12px 22px;border-radius:100px;display:flex;gap:10px;align-items:center}
.badge i{width:12px;height:12px;border-radius:50%;background:#14A05A}
.head{position:absolute;left:70px;right:70px;top:160px;height:130px;display:flex;gap:26px;align-items:center}
.head>div:last-child{min-width:0}
.clogo{width:110px;height:110px;border-radius:28px;object-fit:cover;flex:none;background:#fff;border:5px solid #fff}
.cmono{width:110px;height:110px;flex:none;border-radius:28px;background:linear-gradient(160deg,#3B6CF0,#1D43B5);color:#fff;font:800 60px/110px var(--sans);text-align:center}
.cn{font:800 ${clinicSize}px/1.08 var(--sans);letter-spacing:-.02em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ca{font:500 26px var(--sans);color:#6B7186;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.title{position:absolute;left:70px;top:338px;font:800 54px/1.1 var(--sans);letter-spacing:-.03em;white-space:nowrap}
.title em{font-family:'Serif','Instrument Serif',serif;font-weight:400;color:var(--blue);font-size:66px}
.part{font:700 24px var(--sans);color:#6B7186;letter-spacing:0;vertical-align:middle}
.date{position:absolute;right:70px;top:340px;font:700 26px var(--sans);color:var(--blue);background:#fff;padding:14px 24px;border-radius:100px}
.list{position:absolute;left:70px;right:70px;top:430px;bottom:245px;display:flex;flex-direction:column;justify-content:center;gap:${gap}px}
.card{background:#fff;border-radius:34px;display:flex;align-items:center;gap:30px;padding:0 34px 0 28px}
.ph{border-radius:50%;overflow:hidden;flex:none;background:linear-gradient(160deg,#E4ECFF,#C9D8FF);display:flex;align-items:center;justify-content:center}
.ph img{width:100%;height:100%;object-fit:cover}
.ph span{font:800 40px var(--sans);color:var(--blue)}
.info{min-width:0;flex:1}
.nm{font:800 36px/1.15 var(--sans);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sp{font:600 26px var(--sans);color:var(--blue);margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tm{font:600 25px var(--sans);color:#4A5068;margin-top:10px;display:flex;align-items:center;gap:10px}
.tm i{width:22px;height:22px;border-radius:50%;border:3px solid #4A5068;position:relative;flex:none}
.tm i::before{content:'';position:absolute;left:6.5px;top:2px;width:3px;height:7px;background:#4A5068;border-radius:2px}
.tm i::after{content:'';position:absolute;left:6.5px;top:6.5px;width:6px;height:3px;background:#4A5068;border-radius:2px}
.compact{gap:22px;border-radius:28px}
.compact .nm{font-size:31px}
.row2{display:flex;gap:18px;align-items:center;margin-top:6px}
.row2 .sp{font-size:23px;margin:0;flex:0 1 auto}
.row2 .tm{font-size:23px;margin:0;flex:none}
.cta{position:absolute;left:70px;right:70px;bottom:70px;height:150px;border-radius:40px;background:linear-gradient(120deg,#2049BF,#3B6CF0);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 44px}
.cta .t1{font:800 36px var(--sans);letter-spacing:-.01em}
.cta .t2{font:600 26px var(--sans);opacity:.9;margin-top:6px}
.cta .go{width:84px;height:84px;border-radius:50%;background:#fff;color:var(--blue);font:800 44px/84px var(--sans);text-align:center}
</style></head><body>
<div class="top"><img src="${LOGO}" alt="Aptly Care"><div class="badge"><i></i>Live tokens</div></div>
<div class="head">${logo}<div><div class="cn">${esc(p.clinic)}</div><div class="ca">${esc(p.area)}</div></div></div>
<div class="title">Doctors available <em>today</em>${partTag}</div>
<div class="date">${esc(p.dateLabel)}</div>
<div class="list">${cards}</div>
<div class="cta"><div><div class="t1">${esc(config.ctaTitle)}</div><div class="t2">${esc(config.ctaSubtitle)}</div></div><div class="go">→</div></div>
</body></html>`;
}

/** Split a clinic into posters of at most `max` doctors each. */
export function splitIntoPosters(clinic, max = config.maxDoctorsPerPoster) {
  const parts = Math.max(1, Math.ceil(clinic.doctors.length / max));
  return Array.from({ length: parts }, (_, i) => ({
    ...clinic,
    doctors: clinic.doctors.slice(i * max, (i + 1) * max),
    part: i + 1,
    parts,
  }));
}

/**
 * Instagram Story (1080×1920): the finished poster in the middle, Instagram's
 * top bar and bottom reply bar fall on plain brand blue. The empty band under
 * the poster is where the link sticker goes.
 */
export function storyHtml({ posterPng, dateLabel }) {
  const img = `data:image/png;base64,${Buffer.from(posterPng).toString('base64')}`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:'Jakarta';src:url(${FONT_JAKARTA}) format('woff2');font-weight:200 800}
@font-face{font-family:'Serif';src:url(${FONT_SERIF}) format('woff2');font-style:italic}
*{margin:0;padding:0;box-sizing:border-box;box-shadow:none!important}
body{width:1080px;height:1920px;overflow:hidden;font-family:'Jakarta',sans-serif;color:#191D2F;position:relative;background:#4A90E2 url(${STORY_BG}) center/cover no-repeat}
.top{position:absolute;left:0;right:0;top:215px;text-align:center;font:600 34px 'Jakarta',sans-serif;letter-spacing:.02em;color:#DCE6FF}
.top b{color:#fff;font-weight:800}
.poster{position:absolute;left:44px;top:255px;width:992px;height:1240px;border-radius:44px;overflow:hidden;border:6px solid #fff}
.poster img{width:100%;height:100%;display:block}
.cta{position:absolute;left:50%;transform:translateX(-50%);top:1528px;text-align:center;background:#fff;border-radius:40px;padding:22px 48px;white-space:nowrap}
.cta .t{font:800 42px 'Jakarta',sans-serif;color:#191D2F}
.cta .t i{font:italic 50px 'Serif',serif;font-weight:400;color:#2049BF}
.cta .s{margin-top:6px;font:600 28px 'Jakarta',sans-serif;color:#5A6178}
</style></head><body>
<div class="poster"><img src="${img}" alt=""></div>
<div class="cta"><div class="t">Book your token <i>online</i> 👇</div><div class="s">Tap the link below · app.aptly.care</div></div>
</body></html>`;
}
