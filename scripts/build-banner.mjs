#!/usr/bin/env node
// Renders brand/src/banner.html to the banner PNGs with Playwright.
//   node scripts/build-banner.mjs [--browser /path/to/chrome]
// Writes brand/png/banner/readme-banner.png (1600x720) and social-banner.png (1200x675).
// Fonts come from the docs site's build (site/_dist/assets/fonts); run the site build first.

import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
const fonts = join(root, 'site/_dist/assets/fonts');
if (!existsSync(join(fonts, 'instrument-sans.woff2'))) { console.error('Build the site first (node site/build.mjs): the banner uses its fonts.'); process.exit(2); }
let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.error('Playwright is not installed.'); process.exit(2); }

const work = mkdtempSync(join(tmpdir(), 'atelier-banner-'));
for (const f of ['instrument-sans.woff2', 'jetbrains-mono.woff2']) copyFileSync(join(fonts, f), join(work, f));
writeFileSync(join(work, 'banner.html'), readFileSync(join(root, 'brand/src/banner.html'), 'utf8').replaceAll('FONTS/', ''));

const bi = process.argv.indexOf('--browser');
const browser = await chromium.launch(bi > 0 ? { executablePath: process.argv[bi + 1] } : {});
const out = join(root, 'brand/png/banner');
mkdirSync(out, { recursive: true });
for (const [size, w, h] of [['readme', 1600, 720], ['social', 1200, 675]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${pathToFileURL(join(work, 'banner.html')).href}?size=${size}`);
  await page.evaluate(() => document.fonts.ready);
  // The background mark runs off the edge on purpose; only the content must fit.
  const overflow = await page.evaluate(() => { const m = document.querySelector('main'); return m.scrollHeight > m.clientHeight || m.scrollWidth > m.clientWidth; });
  if (overflow) { console.error(`${size}: content runs past the edge`); process.exit(1); }
  await page.screenshot({ path: join(out, `${size}-banner.png`) });
  console.log(`Wrote brand/png/banner/${size}-banner.png (${w}x${h})`);
}
await browser.close();
