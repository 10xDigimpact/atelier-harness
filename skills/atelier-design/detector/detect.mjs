#!/usr/bin/env node
// atelier-design detector: static scan of source files for design and accessibility anti-patterns.
// Reads code, not rendered pages, so it runs in seconds with no browser and no model.
// The render check (scripts/render-check.mjs) covers what only a rendered page shows.
//
//   node detect.mjs src/                       # scan a folder
//   node detect.mjs --diff-base origin/main    # scan only files changed since main
//   node detect.mjs src/ --json --strict       # machine output; warnings also fail
//
// Exit codes: 0 no errors (warnings allowed unless --strict), 1 findings that fail, 2 bad input.

import { readFileSync, readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const STYLE = new Set(['.css', '.scss', '.sass', '.less']);
const MARKUP = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.astro']);
const SCRIPT = new Set(['.js', '.ts', '.mjs']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.nuxt', '.svelte-kit', 'out', 'coverage', 'vendor', '.atelier']);
const TOKEN_FILE = /(tokens?|theme|variables|palette|colou?rs?|design-system)[^/]*\.(css|scss|sass|less|ts|js|json)$|tailwind\.config\.|globals?\.(css|scss)$/i;

// Line rules: [id, severity, file kinds, regex, message, optional extra test on the line]
const LINE_RULES = [
  ['placeholder-copy', 'error', 'markup', /lorem ipsum|\byour (company|logo|tagline|headline) here\b/i, 'placeholder copy left in the UI'],
  ['outline-removed', 'error', 'any', /outline\s*:\s*(none|0)\b|(^|[\s"'`])outline-none\b/, 'focus outline removed with no visible focus style on the same line', l => !/focus-visible|focus:ring|\bring-\d|box-shadow/.test(l)],
  ['gradient-text', 'warning', 'any', /background-clip\s*:\s*text|-webkit-background-clip\s*:\s*text|\bbg-clip-text\b/, 'gradient-filled text; use only if the brand calls for it'],
  ['ai-gradient', 'warning', 'any', /from-(purple|violet|indigo|fuchsia)-\d+[^"'`]*to-(blue|cyan|sky|indigo)-\d+|linear-gradient\([^)]*(#7c3aed|#8b5cf6|#6366f1|#a855f7|purple|violet)[^)]*(#3b82f6|#2563eb|#06b6d4|blue)/i, 'purple-to-blue gradient, the most common generic-AI accent'],
  ['default-font', 'warning', 'any', /font-family\s*:\s*['"]?(Inter|Arial|Helvetica|Roboto)\b|import\s*\{[^}]*\bInter\b[^}]*\}\s*from\s*['"]next\/font\/google['"]/, 'default font; confirm it is a deliberate brand choice'],
  ['tiny-text', 'warning', 'any', /font-size\s*:\s*(?:[0-9]|1[01])(?:\.\d+)?px|\btext-\[(?:[0-9]|1[01])px\]/, 'text under 12px'],
  ['extreme-z-index', 'warning', 'any', /z-index\s*:\s*\d{4,}|\bz-\[\d{4,}\]/, 'z-index of 1000 or more; use a defined layer scale'],
  ['slow-motion', 'warning', 'any', /(transition|animation)(-duration)?\s*:[^;]*?\b(0?\.[4-9]\d*s|[1-9]\d*(\.\d+)?s|[4-9]\d{2}ms|\d{4,}ms)\b|\bduration-(500|700|1000)\b/, 'UI motion of 400ms or more; most interface motion should be under 300ms'],
];

export function scan(paths, { strict = false } = {}) {
  const files = expand(paths).filter(f => kind(f));
  const findings = [];
  let usesMotion = null, handlesReducedMotion = false;

  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    if (/\.min\.(css|js)$/.test(file) || text.length > 1_000_000) continue;
    const k = kind(file);
    const lines = text.split('\n');

    lines.forEach((line, i) => {
      for (const [id, severity, applies, re, message, extra] of LINE_RULES) {
        if (applies === 'markup' && k !== 'markup') continue;
        if (re.test(line) && (!extra || extra(line))) findings.push({ id, severity, file, line: i + 1, message, text: line.trim().slice(0, 120) });
      }
    });

    // Images without alt text (tags can span lines)
    if (k === 'markup') {
      for (const m of text.matchAll(/<img\b[^>]*>/gis)) {
        if (!/\balt\s*=/.test(m[0])) findings.push({ id: 'img-missing-alt', severity: 'error', file, line: lineOf(text, m.index), message: 'image without alt text (use alt="" for decorative images)', text: m[0].replace(/\s+/g, ' ').slice(0, 120) });
      }
    }

    // Hard-coded colours outside token files: one finding per file
    if ((k === 'style' || k === 'markup') && !TOKEN_FILE.test(file)) {
      const hits = [];
      lines.forEach((line, i) => {
        if (/^\s*--[\w-]+\s*:/.test(line)) return;                 // CSS custom property definition
        if (/^\s*(\/\/|\/\*|\*)/.test(line)) return;                 // comments
        const colour = /(^|[\s:(,"'`\[])#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch)\(\s*\d/;
        if (colour.test(line) && !/url\(|href=|src=|&#/.test(line)) hits.push(i + 1);
      });
      if (hits.length) findings.push({ id: 'hardcoded-colour', severity: 'warning', file, line: hits[0], message: `${hits.length} hard-coded colour(s); use design tokens (lines ${hits.slice(0, 6).join(', ')}${hits.length > 6 ? ', …' : ''})` });
    }

    // !important overuse
    const imp = (text.match(/!important/g) || []).length;
    if (imp > 5) findings.push({ id: 'important-overuse', severity: 'warning', file, line: lineOf(text, text.indexOf('!important')), message: `${imp} uses of !important` });

    if (/@keyframes|animation\s*:|\banimate-[a-z]|framer-motion|motion\./.test(text)) usesMotion ??= file;
    if (/prefers-reduced-motion|motion-reduce|motion-safe|useReducedMotion/.test(text)) handlesReducedMotion = true;
  }

  if (usesMotion && !handlesReducedMotion) {
    findings.push({ id: 'no-reduced-motion', severity: 'warning', file: usesMotion, line: 1, message: 'animations used but nothing handles prefers-reduced-motion in the scanned files' });
  }

  const errors = findings.filter(f => f.severity === 'error').length;
  const warnings = findings.length - errors;
  return { scanned: files.length, findings, errors, warnings, pass: strict ? findings.length === 0 : errors === 0 };
}

function kind(f) {
  const e = extname(f).toLowerCase();
  return STYLE.has(e) ? 'style' : MARKUP.has(e) ? 'markup' : SCRIPT.has(e) ? 'script' : null;
}
function lineOf(text, index) { return text.slice(0, index).split('\n').length; }

function expand(paths) {
  const out = [];
  const walk = p => {
    if (!existsSync(p)) return;
    const s = statSync(p);
    if (s.isDirectory()) { if (!SKIP_DIRS.has(basename(p))) for (const c of readdirSync(p)) walk(join(p, c)); }
    else out.push(p);
  };
  paths.forEach(walk);
  return out;
}

function parseArgs(argv) {
  const o = { paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--help', '-h'].includes(a)) o.help = true;
    else if (['--json', '--strict'].includes(a)) o[a.slice(2)] = true;
    else if (a === '--diff-base') o.diffBase = argv[++i];
    else o.paths.push(a);
  }
  return o;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log('Usage: detect.mjs [paths...] [--diff-base REF] [--json] [--strict]'); process.exit(0); }
  let paths = args.paths;
  if (args.diffBase) {
    try { paths = execFileSync('git', ['diff', '--name-only', '--diff-filter=ACMR', `${args.diffBase}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean); }
    catch (e) { console.error(`git diff failed: ${e.message}`); process.exit(2); }
  }
  if (!paths.length) paths = ['.'];
  const r = scan(paths, { strict: !!args.strict });

  if (args.json) console.log(JSON.stringify(r, null, 2));
  else {
    const byFile = new Map();
    for (const f of r.findings) (byFile.get(f.file) ?? byFile.set(f.file, []).get(f.file)).push(f);
    for (const [file, fs] of byFile) {
      console.log(`\n${file}`);
      for (const f of fs) console.log(`  ${f.severity === 'error' ? '✗' : '!'} ${f.line}: [${f.id}] ${f.message}${f.text ? `\n      ${f.text}` : ''}`);
    }
    console.log(`\nDesign detector: ${r.scanned} file(s) scanned, ${r.errors} error(s), ${r.warnings} warning(s).${args.strict ? ' (strict: warnings fail)' : ''}`);
  }
  process.exit(r.pass ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
