#!/usr/bin/env node
// atelier-design render check
//
// Renders a page at several widths, saves screenshots, and runs fast, deterministic
// checks for common UI defects. No model calls, no API keys.
//
//   node render-check.mjs --url http://localhost:3000
//   node render-check.mjs --file ./dist/index.html --widths 375,768,1440 --out .atelier/screens
//   node render-check.mjs --url http://localhost:3000/docs --ignore placeholder-copy   # skip a rule that doesn't apply
//
// Needs Playwright:  npm i -D playwright@1.65.2 && npx playwright@1.65.2 install chromium
// Or point at an installed Chrome:  --browser /path/to/chrome   (or ATELIER_BROWSER=/path)
//
// Exit codes: 0 = no errors (warnings allowed), 1 = errors found, 2 = could not run.

import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = parseArgs(process.argv.slice(2));
if (args.help || (!args.url && !args.file)) {
  console.log('Usage: render-check.mjs (--url URL | --file PATH) [--widths 375,768,1440] [--out DIR] [--browser PATH] [--ignore RULE,RULE] [--json]');
  process.exit(args.help ? 0 : 2);
}

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright is not installed. Run:  npm i -D playwright@1.65.2 && npx playwright@1.65.2 install chromium');
  process.exit(2);
}

const target = args.url ?? pathToFileURL(resolve(args.file)).href;
const widths = (args.widths ?? '375,768,1440').split(',').map(Number).filter(Boolean);
const outDir = resolve(args.out ?? '.atelier/screens');
const browserPath = args.browser ?? process.env.ATELIER_BROWSER;
const ignored = (args.ignore ?? '').split(',').map(s => s.trim()).filter(Boolean);
mkdirSync(outDir, { recursive: true });

const launchOpts = { headless: true };
if (browserPath) {
  if (!existsSync(browserPath)) { console.error(`Browser not found at ${browserPath}`); process.exit(2); }
  launchOpts.executablePath = browserPath;
}

const browser = await chromium.launch(launchOpts);
const report = { target, generatedAt: new Date().toISOString(), widths: [], errors: 0, warnings: 0 };

try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const consoleErrors = [];
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
    page.on('pageerror', e => consoleErrors.push(String(e.message).slice(0, 200)));

    await page.goto(target, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(300);

    const shot = join(outDir, `w${width}.png`);
    await page.screenshot({ path: shot, fullPage: true });

    const findings = await page.evaluate(runChecks, { width });
    if (consoleErrors.length) {
      findings.push({ id: 'console-errors', severity: 'error', message: `${consoleErrors.length} console error(s)`, samples: consoleErrors.slice(0, 5) });
    }
    // --ignore skips rules that don't apply to a page, e.g. placeholder-copy on a page that documents placeholders.
    const kept = findings.filter(f => !ignored.includes(f.id));
    for (const f of kept) f.severity === 'error' ? report.errors++ : report.warnings++;
    report.widths.push({ width, screenshot: shot, findings: kept });
    await page.close();
  }
} finally {
  await browser.close();
}

writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`Render check: ${target}`);
  for (const w of report.widths) {
    console.log(`\n  ${w.width}px  →  ${w.screenshot}`);
    if (!w.findings.length) console.log('    ✓ no issues');
    for (const f of w.findings) {
      console.log(`    ${f.severity === 'error' ? '✗' : '!'} [${f.id}] ${f.message}`);
      for (const s of (f.samples ?? []).slice(0, 3)) console.log(`        · ${s}`);
    }
  }
  console.log(`\n${report.errors} error(s), ${report.warnings} warning(s). Report: ${join(outDir, 'report.json')}`);
  console.log('Now look at every screenshot yourself: these checks catch defects, not taste.');
}
process.exit(report.errors ? 1 : 0);

// ---------------------------------------------------------------------------
// Runs inside the page.
function runChecks({ width }) {
  const out = [];
  const add = (id, severity, message, samples) => out.push({ id, severity, message, ...(samples?.length ? { samples } : {}) });
  const label = el => {
    const t = (el.innerText || el.getAttribute('aria-label') || el.alt || '').trim().replace(/\s+/g, ' ').slice(0, 50);
    return `<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}> ${t}`;
  };
  const visible = el => {
    // checkVisibility also knows about content the browser doesn't render, such as a closed <details>.
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0;
  };

  // 1. Horizontal overflow
  const overflow = document.documentElement.scrollWidth - window.innerWidth;
  if (overflow > 1) {
    const wide = [...document.querySelectorAll('body *')]
      .filter(el => el.getBoundingClientRect().right > window.innerWidth + 1 && visible(el))
      .slice(0, 5).map(label);
    add('horizontal-overflow', 'error', `page is ${overflow}px wider than the ${width}px viewport`, wide);
  }

  // Elements that directly hold text
  const textEls = [...document.querySelectorAll('body *')].filter(el =>
    visible(el) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1));

  // 2. Text contrast (WCAG AA)
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const background = el => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null; // image or gradient: can't judge
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (const l of layers.reverse()) bg = blend(l, bg);
    return bg;
  };
  const lowContrast = [];
  for (const el of textEls) {
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); const bg = background(el);
    if (!fg || !bg) continue;
    const fgFlat = blend(fg, bg);
    const [l1, l2] = [lum(fgFlat), lum(bg)].sort((a, b) => b - a);
    const ratio = (l1 + 0.05) / (l2 + 0.05);
    const size = parseFloat(cs.fontSize); const bold = Number(cs.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    if (ratio < (large ? 3 : 4.5)) lowContrast.push(`${label(el)} (${ratio.toFixed(2)}:1)`);
  }
  if (lowContrast.length) add('low-contrast', 'error', `${lowContrast.length} text element(s) below WCAG AA contrast`, lowContrast.slice(0, 5));

  // 3. Tiny text
  const tiny = textEls.filter(el => parseFloat(getComputedStyle(el).fontSize) < 12).map(label);
  if (tiny.length) add('tiny-text', 'warning', `${tiny.length} text element(s) under 12px`, tiny.slice(0, 5));

  // 4. Placeholder copy
  const body = document.body.innerText;
  const placeholders = [/lorem ipsum/i, /\bfeature (one|two|three|[0-9])\b/i, /your (company|tagline|headline) here/i, /\bplaceholder\b/i, /\bTODO\b/];
  const hits = placeholders.filter(r => r.test(body)).map(r => String(r));
  if (hits.length) add('placeholder-copy', 'error', 'placeholder text found', hits);

  // 5. Images without alt text
  const noAlt = [...document.images].filter(i => visible(i) && !i.hasAttribute('alt')).map(i => i.src.split('/').pop().slice(0, 60));
  if (noAlt.length) add('missing-alt', 'error', `${noAlt.length} image(s) without alt text`, noAlt.slice(0, 5));

  // 6. Broken images
  const broken = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && visible(i)).map(i => i.src.split('/').pop().slice(0, 60));
  if (broken.length) add('broken-images', 'error', `${broken.length} image(s) failed to load`, broken.slice(0, 5));

  // 7. Gradient text (a common generic-AI tell)
  const grad = textEls.filter(el => { const cs = getComputedStyle(el); return /text/.test(cs.backgroundClip + cs.webkitBackgroundClip) && /gradient/.test(cs.backgroundImage); }).map(label);
  if (grad.length) add('gradient-text', 'warning', 'gradient-filled text; use only if the brand calls for it', grad.slice(0, 3));

  // 8. Default font stack
  const family = getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  const defaults = ['inter', 'arial', 'helvetica', 'roboto', 'system-ui', '-apple-system', 'segoe ui', 'times new roman', 'times'];
  if (defaults.includes(family)) add('default-font', 'warning', `body font is "${family}"; confirm it's a deliberate brand choice`);

  // 9. Small tap targets on narrow screens (WCAG 2.2 target size, 24x24 minimum)
  if (width <= 480) {
    const small = [...document.querySelectorAll('a, button, input, select, textarea, [role="button"]')]
      .filter(el => { if (!visible(el)) return false; const r = el.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !el.closest('p, li'); })
      .map(label);
    if (small.length) add('small-tap-targets', 'warning', `${small.length} control(s) smaller than 24×24px`, small.slice(0, 5));
  }

  // 10. Empty links and buttons (no accessible name)
  const unnamed = [...document.querySelectorAll('a, button')].filter(el => visible(el) &&
    !(el.innerText.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || el.querySelector('img[alt]:not([alt=""]), svg title'))).map(label);
  if (unnamed.length) add('unnamed-controls', 'error', `${unnamed.length} link(s) or button(s) with no accessible name`, unnamed.slice(0, 5));

  return out;
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--json') o.json = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}
