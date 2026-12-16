#!/usr/bin/env node
// atelier-pr-proof recorder
//
// Plays a storyboard in a real browser, records a video with chapter titles and
// click highlights, takes screenshots of the final state at several widths, and
// writes proof.json and proof.md for the pull request. No model calls, no API keys.
// Elements listed in the storyboard's "redact", secret fill fields, and any text shaped
// like a credential are masked in every frame and screenshot (reference/storyboard.md).
//
//   node record.mjs --storyboard .atelier/storyboards/checkout.json --url http://localhost:4173
//   node record.mjs --storyboard sb.json --url http://localhost:4173 --label before --out .atelier/recordings
//
// Options:
//   --storyboard FILE   storyboard JSON (format: reference/storyboard.md)
//   --url URL           base URL; overrides the storyboard's "url"
//   --out DIR           output folder (default .atelier/recordings); files go in DIR/<name>[/<label>]
//   --label NAME        e.g. before / after, for recording the same story on two builds
//   --widths LIST       screenshot widths (default 375,768,1440)
//   --stills            screenshots only, no video: for layout, spacing, colour or copy changes.
//                       Recording --label after next to a --label before also writes
//                       compare-w<width>.png in the feature folder: the pair side by side.
//   --browser PATH      use an installed Chrome (or ATELIER_BROWSER=/path)
//   --no-video-convert  keep only the .webm; skip the MP4, short cut and GIF made with ffmpeg
//   --export-screenplay  also write screenplay.json (open-capture's Screenplay v1) for re-editing
//   --allow-console-errors  record console errors without failing
//   --json              print proof.json
//
// Needs Playwright:  npm i -D playwright@1.65.2 && npx playwright@1.65.2 install chromium
// ffmpeg (optional) turns the recording into an H.264 MP4, a GIF preview, and short.mp4:
// a 6-20 s cut with waits sped up, a close-up on each action and the final state held.
//
// Exit codes: 0 = story played with no errors, 1 = a step failed or errors were logged, 2 = could not run.

import { mkdirSync, writeFileSync, readFileSync, existsSync, renameSync, statSync, rmSync, readdirSync, realpathSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const STEP_KINDS = ['goto', 'click', 'fill', 'press', 'hover', 'select', 'check', 'scroll', 'wait', 'waitFor', 'expect', 'expectUrl', 'pause'];

// Text shaped like a live credential. It is masked wherever it appears on the page,
// and a storyboard that contains it is refused, since storyboards are committed.
// Formats follow GitHub's secret scanning patterns:
// https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns
export const KEY_PATTERNS = [
  '\\b[sr]k_(?:live|test)_[A-Za-z0-9]{10,}',            // Stripe secret and restricted keys
  '\\bgh[pousr]_[A-Za-z0-9]{30,}',                       // GitHub tokens
  '\\bgithub_pat_[A-Za-z0-9_]{30,}',                     // GitHub fine-grained tokens
  '\\bxox[abprs]-[A-Za-z0-9-]{10,}',                     // Slack tokens
  '\\bAKIA[0-9A-Z]{16}\\b',                              // AWS access key IDs
  '\\bAIza[0-9A-Za-z_-]{35}',                            // Google API keys
  '\\bsk-(?:proj-|ant-[a-z0-9]+-)?[A-Za-z0-9_-]{20,}',   // OpenAI and Anthropic keys
  '\\beyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}', // JSON Web Tokens
  '-----BEGIN [A-Z ]*PRIVATE KEY-----',                  // PEM private keys
];
const KEY_RE = new RegExp(KEY_PATTERNS.join('|'));
const REDACT_KEYS = ['text', 'pattern', 'label', 'testId', 'placeholder'];

// ---------------------------------------------------------------------------
// Storyboard validation (exported for tests)
// ---------------------------------------------------------------------------

export function validateStoryboard(sb) {
  const problems = [];
  if (!sb || typeof sb !== 'object') return ['storyboard is not a JSON object'];
  if (!sb.name || !/^[a-z0-9][a-z0-9-]*$/.test(sb.name)) problems.push('"name" must be kebab-case, e.g. "checkout-flow"');
  if (!Array.isArray(sb.chapters) || !sb.chapters.length) problems.push('"chapters" must be a non-empty array');
  (sb.chapters ?? []).forEach((c, i) => {
    if (!c.title) problems.push(`chapter ${i + 1}: missing "title"`);
    if (!Array.isArray(c.steps) || !c.steps.length) problems.push(`chapter ${i + 1}: "steps" must be a non-empty array`);
    (c.steps ?? []).forEach((s, j) => {
      const at = `chapter ${i + 1} step ${j + 1}`;
      const keys = Object.keys(s ?? {}).filter(k => k !== 'note' && k !== 'secret');
      const kind = keys.find(k => STEP_KINDS.includes(k));
      if (!kind) problems.push(`${at}: unknown step ${JSON.stringify(s)}; use one of ${STEP_KINDS.join(', ')}`);
      if (kind === 'fill' && !(Array.isArray(s.fill) && s.fill.length === 2)) problems.push(`${at}: "fill" takes [target, text]`);
      else if (kind === 'fill' && typeof s.fill[1] === 'object' && !/^[A-Z][A-Z0-9_]*$/.test(s.fill[1]?.env ?? ''))
        problems.push(`${at}: a fill value from the environment is written { "env": "NAME" }, with NAME in capitals`);
      if (kind === 'select' && !(Array.isArray(s.select) && s.select.length === 2)) problems.push(`${at}: "select" takes [target, value]`);
      if ('secret' in (s ?? {}) && (kind !== 'fill' || typeof s.secret !== 'boolean')) problems.push(`${at}: "secret": true goes on a fill step only`);
      const leak = JSON.stringify(s ?? {}).match(KEY_RE);
      if (leak) problems.push(`${at}: "${leak[0].slice(0, 12)}…" looks like a real credential. Storyboards are committed, so put it in an environment variable and write { "env": "NAME" }`);
    });
  });
  if (sb.redact !== undefined) {
    if (!Array.isArray(sb.redact)) problems.push('"redact" must be an array');
    else sb.redact.forEach((r, i) => {
      if (typeof r === 'string') { if (!r.trim()) problems.push(`redact ${i + 1}: empty selector`); return; }
      const k = Object.keys(r ?? {}).filter(x => x !== 'exact');
      if (r?.role) problems.push(`redact ${i + 1}: masks can't find elements by role; use text, pattern, label, testId, placeholder or a CSS selector`);
      else if (k.length !== 1 || !REDACT_KEYS.includes(k[0]) || typeof r[k[0]] !== 'string' || !r[k[0]]) problems.push(`redact ${i + 1}: use one of ${REDACT_KEYS.join(', ')} with a non-empty string, or a CSS selector string`);
      else if (k[0] === 'pattern') { try { new RegExp(r.pattern); } catch { problems.push(`redact ${i + 1}: "pattern" is not a valid regular expression`); } }
    });
  }
  if (sb.redactKeys !== undefined && typeof sb.redactKeys !== 'boolean') problems.push('"redactKeys" must be true or false');
  if (sb.ignoreErrors && !(Array.isArray(sb.ignoreErrors) && sb.ignoreErrors.every(r => { try { new RegExp(r); return true; } catch { return false; } })))
    problems.push('"ignoreErrors" must be an array of regular expressions');
  const total = (sb.chapters ?? []).reduce((n, c) => n + (c.steps?.length ?? 0), 0);
  if (total > 60) problems.push(`${total} steps; keep a storyboard under 60 steps (30 to 90 seconds of video)`);
  return problems;
}

export function chapterLine(ch) {
  return `${fmtTime(ch.startMs)} ${ch.title}${ch.ok ? '' : ` ✗ ${ch.error}`}`;
}

export function fmtTime(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Overlay drawn inside the page (removed before screenshots)
// ---------------------------------------------------------------------------

const OVERLAY_INIT = `
(() => {
  const draw = () => {
    const title = sessionStorage.getItem('__atelierChapter');
    let el = document.getElementById('__atelier_caption');
    if (!title) { el?.remove(); return; }
    if (!el) {
      el = document.createElement('div');
      el.id = '__atelier_caption';
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:70vw;padding:8px 14px;border-radius:8px;background:rgba(17,17,17,.88);color:#fff;font:600 15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);pointer-events:none';
      (document.body || document.documentElement).appendChild(el);
    }
    el.textContent = title;
  };
  window.__atelierDraw = draw;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else draw();
})();`;

// Masks. Matching elements get an attribute that an injected style paints as a solid
// block. A MutationObserver re-checks the page whenever it changes, and observer
// callbacks run before the browser paints, so new content is masked in the same frame
// it appears in, in the video and in the screenshots alike. Not covered: shadow DOM
// and cross-origin iframes (mask the iframe element itself with a selector).
export function redactRules(sb) {
  return (sb.redact ?? []).map(r => {
    if (typeof r === 'string') return { css: r };
    if (r.testId) return { css: `[data-testid="${cssEsc(r.testId)}"]` };
    if (r.placeholder) return { css: `[placeholder*="${cssEsc(r.placeholder)}" i]` };
    if (r.label) return { label: r.label, exact: !!r.exact };
    if (r.pattern) return { pattern: r.pattern };
    return { text: r.text, exact: !!r.exact };
  });
}
function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }

export function redactInit(rules, patterns) {
  return `
(() => {
  const RULES = ${JSON.stringify(rules)};
  const PATTERNS = ${JSON.stringify(patterns)}.concat(RULES.filter(r => r.pattern).map(r => r.pattern)).map(p => new RegExp(p));
  const TEXTS = RULES.filter(r => r.text);
  if (!RULES.length && !PATTERNS.length) return;
  const ATTR = 'data-atelier-redact';
  const CSS = '[' + ATTR + ']{color:transparent!important;-webkit-text-fill-color:transparent!important;background:#111318!important;background-image:none!important;border-color:#111318!important;outline-color:#111318!important;text-shadow:none!important;box-shadow:none!important;caret-color:transparent!important}'
    + '[' + ATTR + '] *{opacity:0!important}[' + ATTR + ']::placeholder{color:transparent!important}'
    + 'img[' + ATTR + '],video[' + ATTR + '],canvas[' + ATTR + '],svg[' + ATTR + '],iframe[' + ATTR + ']{filter:brightness(0)!important}';
  const norm = s => String(s ?? '').replace(/\\s+/g, ' ').trim();
  const hitLabel = (s, r) => r.exact ? norm(s) === r.label : norm(s).toLowerCase().includes(r.label.toLowerCase());
  const hitText = s => TEXTS.some(r => r.exact ? norm(s) === r.text : s.includes(r.text)) || PATTERNS.some(p => p.test(s));
  const mark = el => {
    if (!el || el.nodeType !== 1 || el.hasAttribute(ATTR)) return;
    el.setAttribute(ATTR, '');
    try { sessionStorage.setItem('__atelierMasked', String(1 + Number(sessionStorage.getItem('__atelierMasked') || 0))); } catch {}
  };
  const markText = n => {
    const p = n.parentElement;
    if (!p || p.closest('[' + ATTR + ']')) return;
    if (p === document.body || p === document.documentElement) {
      const span = document.createElement('span'); n.replaceWith(span); span.appendChild(n); mark(span);
    } else mark(p);
  };
  const scan = () => {
    const root = document.body || document.documentElement;
    if (!root) return;
    if (!document.getElementById('__atelier_redact_css')) {
      const st = document.createElement('style'); st.id = '__atelier_redact_css'; st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }
    for (const r of RULES) {
      try {
        if (r.css) document.querySelectorAll(r.css).forEach(mark);
        else if (r.label) {
          for (const l of document.querySelectorAll('label')) if (hitLabel(l.textContent, r)) mark(l.control);
          for (const el of document.querySelectorAll('[aria-label]')) if (hitLabel(el.getAttribute('aria-label'), r)) mark(el);
        }
      } catch {}
    }
    if (TEXTS.length || PATTERNS.length) {
      const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const hits = [];
      for (let n; (n = tw.nextNode());) if (n.data.trim() && hitText(n.data)) hits.push(n);
      hits.forEach(markText);
      for (const el of document.querySelectorAll('input,textarea')) if (el.value && hitText(el.value)) mark(el);
    }
  };
  new MutationObserver(recs => { if (recs.every(r => r.type === 'attributes' && r.attributeName === ATTR)) return; scan(); })
    .observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  document.addEventListener('input', scan, true);
  document.addEventListener('DOMContentLoaded', scan);
  scan();
})();`;
}

async function setCaption(page, title) {
  await page.evaluate(t => {
    if (t) sessionStorage.setItem('__atelierChapter', t); else sessionStorage.removeItem('__atelierChapter');
    window.__atelierDraw?.();
  }, title).catch(() => {});
}

async function highlight(page, locator) {
  const box = await locator.boundingBox().catch(() => null);
  if (!box) return null;
  await page.evaluate(b => {
    const r = document.createElement('div');
    r.className = '__atelier_ring';
    r.style.cssText = `position:fixed;left:${b.x - 6}px;top:${b.y - 6}px;width:${b.width + 12}px;height:${b.height + 12}px;border:3px solid #ff3b6b;border-radius:10px;z-index:2147483646;pointer-events:none;box-shadow:0 0 0 4px rgba(255,59,107,.25)`;
    document.documentElement.appendChild(r);
    setTimeout(() => r.remove(), 700);
  }, box).catch(() => {});
  await page.waitForTimeout(350);
  return box;
}

// ---------------------------------------------------------------------------
// Step runner
// ---------------------------------------------------------------------------

function target(page, t) {
  if (typeof t === 'string') return page.locator(t).first();
  if (t?.role) return page.getByRole(t.role, t.name ? { name: t.name, exact: !!t.exact } : {}).first();
  if (t?.label) return page.getByLabel(t.label, { exact: !!t.exact }).first();
  if (t?.text) return page.getByText(t.text, { exact: !!t.exact }).first();
  if (t?.testId) return page.getByTestId(t.testId).first();
  if (t?.placeholder) return page.getByPlaceholder(t.placeholder).first();
  throw new Error(`cannot find an element from ${JSON.stringify(t)}`);
}

// ev collects what the short cut needs: where the action happened and when it finished
// (before the pause that follows every step).
async function runStep(page, s, base, pace, ev = {}) {
  const T = 10000;
  if ('goto' in s) {
    const url = /^[a-z]+:/i.test(s.goto) ? s.goto : new URL(s.goto, base).href;
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  } else if ('click' in s) {
    const l = target(page, s.click); await l.waitFor({ state: 'visible', timeout: T }); ev.box = await highlight(page, l); await l.click({ timeout: T });
  } else if ('fill' in s) {
    const l = target(page, s.fill[0]); await l.waitFor({ state: 'visible', timeout: T }); ev.box = await highlight(page, l);
    const fromEnv = typeof s.fill[1] === 'object';
    const value = fromEnv ? process.env[s.fill[1].env] ?? '' : String(s.fill[1]);
    // A secret field is masked before the first character goes in, and stays masked.
    if (s.secret || fromEnv) await l.evaluate(el => el.setAttribute('data-atelier-redact', ''));
    await l.fill(''); await l.pressSequentially(value, { delay: 35 });
  } else if ('press' in s) {
    await page.keyboard.press(s.press);
  } else if ('hover' in s) {
    const l = target(page, s.hover); ev.box = await l.boundingBox().catch(() => null); await l.hover({ timeout: T });
  } else if ('select' in s) {
    const l = target(page, s.select[0]); ev.box = await highlight(page, l); await l.selectOption(String(s.select[1]), { timeout: T });
  } else if ('check' in s) {
    const l = target(page, s.check); ev.box = await highlight(page, l); await l.check({ timeout: T });
  } else if ('scroll' in s) {
    if (typeof s.scroll === 'number') await page.mouse.wheel(0, s.scroll);
    else await target(page, s.scroll).scrollIntoViewIfNeeded({ timeout: T });
  } else if ('wait' in s || 'pause' in s) {
    await page.waitForTimeout(Math.min(Number(s.wait ?? s.pause) || 0, 10000));
    ev.done = Date.now();
    return;
  } else if ('waitFor' in s) {
    await target(page, s.waitFor).waitFor({ state: 'visible', timeout: T });
  } else if ('expect' in s) {
    const l = target(page, s.expect);
    try { await l.waitFor({ state: 'visible', timeout: T }); }
    catch { throw new Error(`expected to see ${JSON.stringify(s.expect)}`); }
  } else if ('expectUrl' in s) {
    const want = s.expectUrl;
    try { await page.waitForURL(u => u.href.includes(want), { timeout: T }); }
    catch { throw new Error(`expected the URL to contain "${want}", got ${page.url()}`); }
  }
  ev.done = Date.now();
  await page.waitForTimeout(pace);
}

// ---------------------------------------------------------------------------
// Short cut: the recording edited to 6-20 s (exported for tests)
// ---------------------------------------------------------------------------

const ACTIONS = ['click', 'fill', 'select', 'check', 'hover', 'press'];

// events: [{ kind, startMs, endMs, box? }] on the video clock. Returns the parts of the
// video to keep, in order: actions and results at (near) normal speed, everything else
// sped up, and the final state held at the end. Zoom is a 1.5x close-up on the element
// when a segment holds exactly one action whose element fits the close-up.
export function planCut(events, endMs, { min = 6000, max = 20000, hold = 1800, viewport = { width: 1280, height: 800 }, zoom = 1.5 } = {}) {
  const keys = [];
  for (const e of events) {
    if (ACTIONS.includes(e.kind)) keys.push({ s: e.startMs - 250, e: e.endMs + 350, acts: [e] });
    else if (e.kind === 'expect' || e.kind === 'expectUrl') keys.push({ s: e.endMs - 150, e: e.endMs + 700, acts: [] });
  }
  keys.push({ s: endMs - hold, e: endMs, acts: [], hold: true });
  const merged = [];
  for (const k of keys.map(k => ({ ...k, s: Math.max(0, Math.round(k.s)), e: Math.min(endMs, Math.round(k.e)) })).filter(k => k.e > k.s).sort((a, b) => a.s - b.s)) {
    const last = merged[merged.length - 1];
    if (last && k.s <= last.e) { last.e = Math.max(last.e, k.e); last.acts.push(...k.acts); last.hold ||= k.hold; }
    else merged.push({ ...k, acts: [...k.acts] });
  }
  const parts = [];
  let at = 0;
  for (const k of merged) {
    if (k.s > at) parts.push({ start: at, end: k.s, key: false });
    parts.push({ start: k.s, end: k.e, key: true, acts: k.acts, hold: !!k.hold });
    at = k.e;
  }
  if (at < endMs) parts.push({ start: at, end: endMs, key: false });

  // Budget: the final hold always plays at 1x; waits speed up first (4x to 60x), then
  // actions (up to 4x) if the story is still too long.
  const len = f => parts.filter(f).reduce((n, p) => n + p.end - p.start, 0);
  const H = len(p => p.hold), K = len(p => p.key && !p.hold), D = len(p => !p.key);
  const room = max - H;
  let dull = 4, keySpeed = 1;
  if (K + D / dull > room) {
    dull = room - K > D / 60 ? Math.max(4, D / (room - K)) : 60;
    if (K + D / dull > room) keySpeed = Math.min(4, K / Math.max(1, room - D / dull));
  }
  const cw = even(viewport.width / zoom), ch = even(viewport.height / zoom);
  const out = parts.filter(p => p.end - p.start >= 40).map(p => {
    const speed = p.key ? (p.hold ? 1 : keySpeed) : dull;
    const seg = { start: p.start, end: p.end, speed: Math.ceil(speed * 100) / 100 }; // round up: never over budget
    const boxes = (p.acts ?? []).map(a => a.box).filter(Boolean);
    if (p.key && boxes.length) {
      // One close-up for the segment, on all its actions together, when they fit in it.
      const x0 = Math.min(...boxes.map(b => b.x)), y0 = Math.min(...boxes.map(b => b.y));
      const b = { x: x0, y: y0, width: Math.max(...boxes.map(b => b.x + b.width)) - x0, height: Math.max(...boxes.map(b => b.y + b.height)) - y0 };
      if (b.width <= cw * 0.9 && b.height <= ch * 0.9)
        seg.crop = { w: cw, h: ch, x: evenDown(clamp(b.x + b.width / 2 - cw / 2, 0, viewport.width - cw)), y: evenDown(clamp(b.y + b.height / 2 - ch / 2, 0, viewport.height - ch)) };
    }
    return seg;
  });
  const total = out.reduce((n, p) => n + (p.end - p.start) / p.speed, 0);
  const padMs = total < min ? Math.round(min - total) : 0;
  return { segments: out, totalMs: Math.round(total + padMs), padMs, coverMs: Math.max(0, endMs - 100) };
}

// ffmpeg arguments that turn the recording into short.mp4, with the final state as
// the opening frame (GitHub uses the first frame as the video's poster).
export function cutArgs(src, dest, plan, { width = 1280, height = 800, fps = 25, coverSec = 0.6 } = {}) {
  const norm = `fps=${fps},scale=${width}:${height}:flags=lanczos,setsar=1,format=yuv420p`;
  const f = [];
  const cv = (plan.coverMs / 1000).toFixed(3);
  f.push(`[0:v]trim=start=${cv}:duration=0.2,setpts=PTS-STARTPTS,${norm},trim=end_frame=1,tpad=stop_mode=clone:stop_duration=${coverSec}[c]`);
  plan.segments.forEach((p, i) => {
    const crop = p.crop ? `crop=${p.crop.w}:${p.crop.h}:${p.crop.x}:${p.crop.y},` : '';
    const pad = i === plan.segments.length - 1 && plan.padMs ? `,tpad=stop_mode=clone:stop_duration=${(plan.padMs / 1000).toFixed(3)}` : '';
    f.push(`[0:v]trim=start=${(p.start / 1000).toFixed(3)}:end=${(p.end / 1000).toFixed(3)},setpts=(PTS-STARTPTS)/${p.speed},${crop}${norm}${pad}[s${i}]`);
  });
  f.push(`[c]${plan.segments.map((_, i) => `[s${i}]`).join('')}concat=n=${plan.segments.length + 1}:v=1:a=0[v]`);
  return ['-y', '-loglevel', 'error', '-i', src, '-filter_complex', f.join(';'), '-map', '[v]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', dest];
}

// The same edit as an open-capture Screenplay v1 document, so the recording can be
// re-edited there: https://github.com/Shubhamsaboo/awesome-llm-apps/tree/main/plugins/open-capture
export function toScreenplay(proof, events, plan, { fps = 30 } = {}) {
  const ms = n => Math.max(0, Math.round(n));
  const centre = b => ({ x: +(b.x + b.width / 2).toFixed(1), y: +(b.y + b.height / 2).toFixed(1) });
  const evs = [];
  for (const e of events) {
    if (!e.box && e.kind !== 'press') continue;
    if (e.kind === 'click' || e.kind === 'check' || e.kind === 'select') evs.push({ type: 'click', source_ms: ms(e.startMs + 350), position: centre(e.box) });
    else if (e.kind === 'hover') evs.push({ type: 'move', source_ms: ms(e.startMs), position: centre(e.box) });
    else if (e.kind === 'fill') {
      evs.push({ type: 'click', source_ms: ms(e.startMs + 350), position: centre(e.box) });
      evs.push({ type: 'typing', source_ms: ms(e.startMs + 400), display: e.secret || !e.text ? { mode: 'protected' } : { mode: 'text', text: e.text } });
    }
  }
  evs.sort((a, b) => a.source_ms - b.source_ms);
  // Story clock: where each source moment lands after trimming and speed changes.
  const clips = plan.segments.map(p => ({ start_ms: ms(p.start), end_ms: ms(p.end), speed: p.speed }));
  const story = src => { let t = 0; for (const c of clips) { if (src < c.start_ms) return t; if (src < c.end_ms) return t + (src - c.start_ms) / c.speed; t += (c.end_ms - c.start_ms) / c.speed; } return t; };
  const storyEnd = clips.reduce((t, c) => t + (c.end_ms - c.start_ms) / c.speed, 0);
  const camera = [{ at_ms: 0, center: { x: proof.viewport.width / 2, y: proof.viewport.height / 2 }, zoom: 1 }];
  plan.segments.forEach(p => {
    const a = ms(story(p.start)), b = ms(story(p.end) - 1);
    const z = p.crop ? { center: { x: p.crop.x + p.crop.w / 2, y: p.crop.y + p.crop.h / 2 }, zoom: +(proof.viewport.width / p.crop.w).toFixed(3) } : { center: camera[0].center, zoom: 1 };
    for (const at of [a, b]) if (at > camera[camera.length - 1].at_ms && at <= storyEnd) camera.push({ at_ms: at, ...z });
  });
  // Chapter titles are already drawn into the recording, so no captions are added here.
  return {
    version: 1,
    recording: { path: proof.video, platform: null, dimensions: { width: proof.viewport.width, height: proof.viewport.height }, events: evs },
    edit: { clips, cover: { at_ms: Math.max(0, ms(storyEnd) - 100) }, crop: null, camera, captions: [], highlights: [], redactions: [] },
    render: { width: proof.viewport.width, height: null, fps, format: 'mp4' },
  };
}

function even(n) { return Math.max(2, 2 * Math.round(n / 2)); }
function evenDown(n) { return Math.max(0, 2 * Math.floor(n / 2)); }
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.storyboard) {
    console.log('Usage: record.mjs --storyboard FILE [--url URL] [--out DIR] [--label NAME] [--widths 375,768,1440] [--browser PATH] [--stills] [--no-video-convert] [--export-screenplay] [--allow-console-errors] [--json]');
    process.exit(args.help ? 0 : 2);
  }

  let sb;
  try { sb = JSON.parse(readFileSync(args.storyboard, 'utf8')); }
  catch (e) { console.error(`Could not read storyboard ${args.storyboard}: ${e.message}`); process.exit(2); }
  const problems = validateStoryboard(sb);
  if (problems.length) { console.error('Storyboard problems:\n' + problems.map(p => '  - ' + p).join('\n')); process.exit(2); }

  const base = args.url ?? sb.url;
  if (!base) { console.error('Give --url or set "url" in the storyboard'); process.exit(2); }
  const missingEnv = sb.chapters.flatMap(c => c.steps).filter(s => typeof s.fill?.[1] === 'object' && !process.env[s.fill[1].env]).map(s => s.fill[1].env);
  if (missingEnv.length) { console.error(`Set ${[...new Set(missingEnv)].join(', ')} in the environment; the storyboard reads ${missingEnv.length > 1 ? 'them' : 'it'} for a fill step.`); process.exit(2); }

  let chromium;
  try { ({ chromium } = await import('playwright')); }
  catch { console.error('Playwright is not installed. Run:  npm i -D playwright@1.65.2 && npx playwright@1.65.2 install chromium'); process.exit(2); }

  const outDir = resolve(args.out ?? '.atelier/recordings', sb.name, args.label ?? '');
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const widths = (args.widths ?? '375,768,1440').split(',').map(Number).filter(Boolean);
  const viewport = { width: sb.viewport?.width ?? 1280, height: sb.viewport?.height ?? 800 };
  const pace = Math.max(0, Math.min(Number(sb.pace ?? 600), 3000));

  const launchOpts = { headless: true };
  const browserPath = args.browser ?? process.env.ATELIER_BROWSER;
  if (browserPath) {
    if (!existsSync(browserPath)) { console.error(`Browser not found at ${browserPath}`); process.exit(2); }
    launchOpts.executablePath = browserPath;
  }

  const browser = await chromium.launch(launchOpts);
  const context = await browser.newContext({
    viewport, deviceScaleFactor: 1, colorScheme: sb.colorScheme ?? 'light', locale: sb.locale ?? 'en-US',
    ...(args.stills ? {} : { recordVideo: { dir: join(outDir, '.video'), size: viewport } }),
  });
  const rules = redactRules(sb);
  await context.addInitScript(redactInit(rules, sb.redactKeys === false ? [] : KEY_PATTERNS));
  await context.addInitScript(OVERLAY_INIT);
  const page = await context.newPage();
  const v0 = Date.now(); // the video starts with the page
  const events = [];

  const secretFields = sb.chapters.flatMap(c => c.steps).filter(s => s.secret || typeof s.fill?.[1] === 'object').length;
  const proof = {
    name: sb.name, label: args.label ?? null, url: base, storyboard: args.storyboard,
    recordedAt: new Date().toISOString(), viewport, chapters: [], consoleErrors: [], pageErrors: [], failedRequests: [],
    redaction: { rules: rules.length, secretFields, keyPatterns: sb.redactKeys !== false, masked: 0 },
    screenshots: [], video: null, mp4: null, gif: null, pass: false,
  };
  // The browser asks for /favicon.ico on its own; a missing one is not a defect of the change.
  const ignore = [/\/favicon\.ico(\?|$)/, ...(sb.ignoreErrors ?? []).map(r => new RegExp(r))];
  const ignored = (text, url = '') => ignore.some(r => r.test(text) || r.test(url));
  page.on('console', m => { if (m.type() === 'error' && !ignored(m.text(), m.location()?.url)) proof.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => { if (!ignored(String(e.message))) proof.pageErrors.push(String(e.message).slice(0, 300)); });
  page.on('requestfailed', r => { const f = r.failure()?.errorText ?? ''; if (!/ERR_ABORTED/.test(f) && !ignored('', r.url())) proof.failedRequests.push(`${r.method()} ${r.url().slice(0, 200)} (${f})`); });
  page.on('response', r => { if (r.status() >= 500 && !ignored('', r.url())) proof.failedRequests.push(`${r.request().method()} ${r.url().slice(0, 200)} (${r.status()})`); });

  const t0 = Date.now();
  proof.videoOffsetMs = t0 - v0;
  let failed = null;
  try {
    for (const ch of sb.chapters) {
      const rec = { title: ch.title, startMs: Date.now() - t0, endMs: null, ok: true, error: null };
      proof.chapters.push(rec);
      if (failed) { rec.ok = false; rec.error = 'skipped after an earlier failure'; rec.endMs = rec.startMs; continue; }
      await setCaption(page, ch.title);
      for (const s of ch.steps) {
        const kind = Object.keys(s).find(k => STEP_KINDS.includes(k));
        const ev = { kind, startMs: Date.now() - v0 };
        if (kind === 'fill') { ev.secret = !!(s.secret || typeof s.fill[1] === 'object'); ev.text = ev.secret ? null : String(s.fill[1]); }
        events.push(ev);
        try { await runStep(page, s, base, pace, ev); ev.endMs = (ev.done ?? Date.now()) - v0; delete ev.done; }
        catch (e) {
          rec.ok = false; rec.error = `${Object.keys(s).find(k => STEP_KINDS.includes(k))}: ${firstLine(e.message)}`;
          failed = rec; break;
        }
        if ('goto' in s) await setCaption(page, ch.title);
      }
      rec.endMs = Date.now() - t0;
    }
    await setCaption(page, null);
    await page.waitForTimeout(500);
    proof.storyEndMs = Date.now() - t0;
    proof.videoEndMs = Date.now() - v0;
    await page.waitForTimeout(1000); // final state stays on screen past the short cut's end
    proof.redaction.masked = await page.evaluate(() => Number(sessionStorage.getItem('__atelierMasked') || 0)).catch(() => 0);

    // Screenshots of the final state, overlays removed.
    await page.evaluate(() => document.querySelectorAll('#__atelier_caption,.__atelier_ring').forEach(n => n.remove())).catch(() => {});
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(250);
      const file = `final-w${w}.png`;
      await page.screenshot({ path: join(outDir, file), fullPage: true });
      proof.screenshots.push({ width: w, file });
    }
    proof.stills = !!args.stills;

    // A before/after pair: once "after" is recorded next to a "before", put each
    // width's two screenshots side by side under red and green labels.
    const feature = dirname(outDir);
    if (args.label === 'before' || args.label === 'after')
      for (const f of readdirSync(feature).filter(n => /^compare-w\d+\.png$/.test(n))) rmSync(join(feature, f));
    if (args.label === 'after' && existsSync(join(feature, 'before', 'proof.json'))) {
      const cmp = await context.newPage();
      for (const { width: w, file } of proof.screenshots) {
        const before = join(feature, 'before', file);
        if (!existsSync(before)) continue;
        await cmp.setViewportSize({ width: 2 * w + 72, height: 600 });
        await cmp.setContent(compareHtml(readFileSync(before).toString('base64'), readFileSync(join(outDir, file)).toString('base64'), w));
        await cmp.waitForFunction(() => [...document.images].every(i => i.complete));
        await cmp.screenshot({ path: join(feature, `compare-w${w}.png`), fullPage: true });
        (proof.compare ??= []).push({ width: w, file: `../compare-w${w}.png` });
      }
      await cmp.close();
    }
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    if (video) {
      const raw = await video.path();
      const dest = join(outDir, 'proof.webm');
      renameSync(raw, dest);
      rmSync(join(outDir, '.video'), { recursive: true, force: true });
      proof.video = 'proof.webm';
    }
  }

  // Convert with ffmpeg when present: H.264 MP4 (plays everywhere, GitHub recommends H.264) and a small GIF preview.
  if (proof.video && !args['no-video-convert'] && hasFfmpeg()) {
    const src = join(outDir, proof.video);
    const dur = ((proof.storyEndMs ?? 0) / 1000).toFixed(2);
    try {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...(Number(dur) > 0 ? ['-t', dur] : []),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(outDir, 'proof.mp4')]);
      proof.mp4 = 'proof.mp4';
    } catch (e) { console.error(`ffmpeg MP4 failed: ${firstLine(e.message)}`); }
    try {
      const gifLen = Math.min(Number(dur) || 12, 12).toFixed(2);
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-t', gifLen, '-i', src,
        '-vf', 'fps=8,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
        join(outDir, 'preview.gif')]);
      proof.gif = 'preview.gif';
    } catch (e) { console.error(`ffmpeg GIF failed: ${firstLine(e.message)}`); }
    // The short cut, 6-20 s, for reviewers; proof.mp4 stays the full record.
    // Times are wall-clock from opening the page. The video runs a few hundred ms
    // ahead of that, so the cut ends 400 ms before the story's end; the recorder holds
    // the final state for 1.5 s before the screenshots resize the page.
    const onVideo = events.filter(e => e.endMs != null);
    const plan = planCut(onVideo, proof.videoEndMs - 400, { viewport });
    try {
      execFileSync('ffmpeg', cutArgs(src, join(outDir, 'short.mp4'), plan, viewport));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', (plan.coverMs / 1000).toFixed(3), '-i', src, '-frames:v', '1', join(outDir, 'cover.png')]);
      proof.short = 'short.mp4'; proof.cover = 'cover.png'; proof.shortMs = plan.totalMs;
    } catch (e) { console.error(`ffmpeg short cut failed: ${firstLine(e.message)}`); }
    if (args['export-screenplay']) {
      writeFileSync(join(outDir, 'screenplay.json'), JSON.stringify(toScreenplay(proof, onVideo, plan), null, 2));
      proof.screenplay = 'screenplay.json';
    }
  }
  proof.durationMs = proof.storyEndMs ?? (Date.now() - t0);
  for (const k of ['video', 'mp4', 'gif', 'short']) if (proof[k]) proof[`${k}Bytes`] = statSync(join(outDir, proof[k])).size;

  const errorsLogged = proof.consoleErrors.length + proof.pageErrors.length;
  proof.pass = !failed && (args['allow-console-errors'] || errorsLogged === 0) && proof.failedRequests.length === 0;
  writeFileSync(join(outDir, 'proof.json'), JSON.stringify(proof, null, 2));
  writeFileSync(join(outDir, 'proof.md'), toMarkdown(proof));

  if (args.json) console.log(JSON.stringify(proof, null, 2));
  else {
    console.log(`Proof: ${sb.name}${args.label ? ` (${args.label})` : ''}  →  ${outDir}`);
    for (const ch of proof.chapters) console.log(`  ${ch.ok ? '✓' : '✗'} ${chapterLine(ch)}`);
    console.log(`  video: ${[proof.short && `${proof.short} (${fmtTime(proof.shortMs)})`, proof.video, proof.mp4, proof.gif].filter(Boolean).join(', ') || 'none'}`);
    console.log(`  screenshots: ${proof.screenshots.map(s => s.file).join(', ')}`);
    if (proof.redaction.masked || proof.redaction.secretFields) console.log(`  masked: ${proof.redaction.masked} element(s), ${proof.redaction.secretFields} secret field(s)`);
    if (errorsLogged) console.log(`  ${args['allow-console-errors'] ? '!' : '✗'} ${errorsLogged} console/page error(s): ${[...proof.pageErrors, ...proof.consoleErrors].slice(0, 3).join(' | ')}`);
    if (proof.failedRequests.length) console.log(`  ✗ ${proof.failedRequests.length} failed request(s): ${proof.failedRequests.slice(0, 3).join(' | ')}`);
    console.log(proof.pass ? '\nPASS' : '\nFAIL');
  }
  process.exit(proof.pass ? 0 : 1);
}

// Labels: red for before, green for after, white text on each (contrast above 4.5:1).
export function compareHtml(beforeB64, afterB64, width) {
  const col = (label, bg, b64) => `<figure><figcaption style="background:${bg}">${label}</figcaption><img alt="${label}" width="${width}" src="data:image/png;base64,${b64}"></figure>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;background:#e9e7e2}
    main{display:flex;gap:24px;padding:24px;align-items:flex-start}
    figure{margin:0;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.15)}
    figcaption{color:#fff;font:700 18px/1 system-ui,-apple-system,"Segoe UI",sans-serif;padding:12px 16px;letter-spacing:.02em}
    img{display:block}
  </style></head><body><main>${col('Before', '#b42318', beforeB64)}${col('After', '#1e7a3e', afterB64)}</main></body></html>`;
}

export function toMarkdown(p) {
  const lines = [];
  lines.push(`### Proof: ${p.name}${p.label ? ` (${p.label})` : ''} ${p.pass ? '✅' : '❌'}`);
  lines.push('');
  lines.push(`Recorded ${p.recordedAt.slice(0, 16).replace('T', ' ')} UTC against \`${p.url}\` at ${p.viewport.width}×${p.viewport.height}; ${fmtTime(p.durationMs ?? 0)} long.`);
  lines.push('');
  lines.push('| Time | Chapter | Result |');
  lines.push('| --- | --- | --- |');
  for (const c of p.chapters) lines.push(`| ${fmtTime(c.startMs)} | ${esc(c.title)} | ${c.ok ? '✓' : `✗ ${esc(c.error)}`} |`);
  lines.push('');
  const errs = p.consoleErrors.length + p.pageErrors.length;
  lines.push(`Console and page errors: **${errs}**. Failed requests: **${p.failedRequests.length}**.`);
  for (const e of [...p.pageErrors, ...p.consoleErrors, ...p.failedRequests].slice(0, 5)) lines.push(`- \`${esc(e).slice(0, 160)}\``);
  lines.push('');
  const r = p.redaction;
  if (r && (r.masked || r.secretFields || r.rules)) {
    const parts = [];
    if (r.masked) parts.push(`${r.masked} element${r.masked === 1 ? '' : 's'} masked`);
    if (r.secretFields) parts.push(`${r.secretFields} secret field${r.secretFields === 1 ? '' : 's'} hidden`);
    lines.push(`Redacted: ${parts.join(', ') || 'nothing matched'} (${r.rules} rule${r.rules === 1 ? '' : 's'}${r.keyPatterns ? ', plus text shaped like a credential' : ''}).`);
    lines.push('');
  }
  lines.push(`Files: ${[p.short, p.mp4 ?? p.video, p.gif, ...p.screenshots.map(s => s.file)].filter(Boolean).map(f => `\`${f}\``).join(', ')}`);
  return lines.join('\n') + '\n';
}

function esc(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }
function firstLine(s) { return String(s).split('\n')[0].slice(0, 200); }
function hasFfmpeg() { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } }

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--json', '--stills', '--no-video-convert', '--allow-console-errors', '--export-screenplay'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch(e => { console.error(e.stack || e.message); process.exit(2); });
