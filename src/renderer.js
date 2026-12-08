// Turns poster HTML into a 1080×1350 PNG with headless Chromium.
import { chromium } from 'playwright';
import { config } from './config.js';

let browserPromise = null;

async function browser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      executablePath: config.chromePath || undefined,
      args: ['--no-sandbox', '--font-render-hinting=none'],
    }).catch(e => { browserPromise = null; throw e; });
  }
  return browserPromise;
}

export async function renderPng(html, { width = 1080, height = 1350 } = {}) {
  const b = await browser();
  const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    // networkidle waits for doctor photos / clinic image / Google Fonts to load
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    // If a photo URL is broken, show initials instead of an empty circle.
    await page.evaluate(() => {
      for (const img of document.querySelectorAll('.ph img')) {
        if (!img.complete || img.naturalWidth === 0) {
          const name = img.closest('.card').querySelector('.nm').textContent;
          const ini = name.replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
          const span = document.createElement('span'); span.textContent = ini; img.replaceWith(span);
        }
      }
      const logo = document.querySelector('.clogo');
      if (logo && (!logo.complete || logo.naturalWidth === 0)) logo.style.visibility = 'hidden';
    });
    return await page.screenshot({ type: 'png' });
  } finally {
    await page.close();
  }
}

export async function closeBrowser() {
  if (browserPromise) { const b = await browserPromise; browserPromise = null; await b.close(); }
}
