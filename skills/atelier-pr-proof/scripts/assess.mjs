#!/usr/bin/env node
// atelier-pr-proof: should this pull request get a proof recording?
//
// Looks at the changed files, the title and the description, and the project's
// setting in .atelier/config.json ("proof": "ask" | "always" | "never"), and says
// whether to offer a recording, draft one straight away, or stay quiet. Offline: it
// reads only what it is given, plus the PR through GitHub CLI when --pr is used.
//
//   node assess.mjs --pr 42
//   node assess.mjs --title "Add dark mode" --body-file body.md --files src/App.tsx,src/theme.css
//   git diff --name-only origin/main...HEAD | node assess.mjs --title "…" --files-from -
//   node assess.mjs setting              # print the setting
//   node assess.mjs setting always       # ask | always | never | reset
//
// Options:
//   --pr N             read title, description and files with `gh pr view`
//   --title TEXT       PR title
//   --body TEXT | --body-file FILE
//   --files A,B        changed files (or repeat --file PATH, or --files-from FILE, - for stdin)
//   --diff-file FILE   optional patch; event handlers in it point to a video
//   --config FILE      default .atelier/config.json
//   --json             print the full assessment
//
// Exit codes: 0 always for an assessment (read recommendedAction), 2 bad input.

import { readFileSync, writeFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const SETTINGS = ['ask', 'always', 'never'];

// Files that change what a user sees.
const VISUAL = [
  /\.(tsx|jsx|vue|svelte|astro|html?|css|scss|sass|less|styl|mdx)$/i,
  /\.(svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf)$/i,
  /(^|\/)(components?|pages|views|screens|layouts?|templates|ui|widgets|styles|theme|app)\/.+\.(ts|js|mjs|json)$/i,
  /(^|\/)(locales?|i18n|translations|messages)\/.+\.(json|ya?ml|po|ftl|properties)$/i,
  /(^|\/)(tailwind|postcss|uno|panda)\.config\.[cm]?[jt]s$/i,
  /(^|\/)(design-tokens|tokens)\.(json|ya?ml|[cm]?[jt]s)$/i,
];
// Files that never change what a user sees, even inside a UI folder.
const IGNORED = [
  /(^|\/)(__tests__|__mocks__|tests?|spec|e2e|cypress|playwright)\//i,
  /\.(test|spec|stories|story)\.[cm]?[jt]sx?$/i,
  /\.snap$/i,
  /(^|\/)\.github\//,
  /(^|\/)(docs?|\.atelier|scripts|migrations)\//i,
  /(^|\/)(api|server|backend|db|database|prisma|supabase\/functions)\//i,
  /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/i,
  /(^|\/)(README|CHANGELOG|LICENSE|CONTRIBUTING)(\.[a-z]+)?$/i,
];
const STYLE_ONLY = /\.(css|scss|sass|less|styl|svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf)$|(^|\/)(locales?|i18n|translations|messages)\/|(^|\/)(tailwind|postcss|uno|panda)\.config\.|(^|\/)(design-tokens|tokens)\.|(^|\/)e?mails?\//i;
const UI_WORDS = /\b(ui|ux|layout|style|styling|css|design|theme|dark mode|light mode|colou?rs?|font|typography|spacing|responsive|mobile|button|modal|dialog|drawer|toast|banner|navbar|nav bar|sidebar|menu|page|screen|landing|dashboard|form|empty state|icon|logo|animation|visual|copy|wording)\b/i;
const MOTION_WORDS = /\b(flow|click|form|modal|dialog|drawer|animation|animate|transition|drag|drop|submit|wizard|onboarding|checkout|sign ?up|log ?in|sign ?in|navigation|menu|dropdown|tooltip|toast|carousel|scroll|search|filter|sort|upload)\b/i;
const HANDLERS = /\b(on[A-Z][A-Za-z]+=|addEventListener|useState|useReducer|v-on:|@click|on:click|\(click\))/;
const MEDIA = /!\[[^\]]*\]\([^)]+\)|<img\b|<video\b|user-attachments\/assets\/|\.(mp4|webm|mov|gif)\b/i;

export function classify(files) {
  const considered = files.filter(f => !IGNORED.some(r => r.test(f)));
  const visual = considered.filter(f => VISUAL.some(r => r.test(f)));
  return { considered, visual };
}

export function assess({ title = '', body = '', files = [], diff = '', setting = null }) {
  const { considered, visual } = classify(files);
  const text = `${title}\n${body}`;
  const reasons = [];
  let confidence = 0;
  if (visual.length) {
    const share = considered.length ? visual.length / considered.length : 1;
    confidence = visual.length >= 3 || share >= 0.5 ? 0.9 : 0.75;
    reasons.push(`${visual.length} of ${considered.length} changed file(s) affect what users see`);
  }
  // Words only add weight. With a file list, they never outvote it: a docs-only PR that
  // mentions "copy" stays non-visual. With no file list, they are all there is to go on.
  const uiWord = text.match(UI_WORDS)?.[0];
  if (uiWord && (visual.length || !files.length)) {
    reasons.push(`the title or description mentions "${uiWord}"`);
    confidence = visual.length ? Math.min(0.95, confidence + 0.05) : 0.4;
  }
  const eligibility = confidence > 0 ? 'visual' : 'non_visual';
  if (eligibility === 'non_visual') reasons.push(files.length ? 'no changed file affects what users see' : 'no changed files given');

  let suggestedFormat = 'none';
  if (eligibility === 'visual') {
    const onlyStatic = visual.length > 0 && visual.every(f => STYLE_ONLY.test(f));
    const motion = MOTION_WORDS.test(text) || HANDLERS.test(diff);
    suggestedFormat = onlyStatic && !motion ? 'stills' : 'video';
  }
  const hasExistingMedia = MEDIA.test(body);
  if (hasExistingMedia) reasons.push('the description already has an image or video');

  const mode = SETTINGS.includes(setting) ? setting : 'ask';
  let recommendedAction = 'none';
  if (mode !== 'never' && eligibility === 'visual' && !hasExistingMedia) {
    // "always" drafts without asking only on a file match; a keyword alone earns an offer.
    recommendedAction = mode === 'always' && (visual.length > 0 || confidence >= 0.75) ? 'auto_draft' : 'offer';
  }
  if (mode === 'never') reasons.push('the project setting is "never"');
  return { setting: mode, settingSaved: SETTINGS.includes(setting), eligibility, confidence, suggestedFormat, hasExistingMedia, matchedFiles: visual, reasons, recommendedAction };
}

export function readSetting(file) {
  try { const v = JSON.parse(readFileSync(file, 'utf8')).proof; return SETTINGS.includes(v) ? v : null; } catch { return null; }
}

export function writeSetting(file, value) {
  let cfg = {};
  if (existsSync(file)) {
    try { cfg = JSON.parse(readFileSync(file, 'utf8')); }
    catch { throw new Error(`${file} is not valid JSON; fix it before changing the setting`); }
  }
  if (value === null) delete cfg.proof; else cfg.proof = value;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  return cfg;
}

export function sayAction(a) {
  if (a.recommendedAction === 'offer') return `Offer: "This PR changes what users see. Want a ${a.suggestedFormat === 'stills' ? 'before/after screenshot' : 'short video'} for reviewers? (Say 'always' or 'never' to stop being asked.)"`;
  if (a.recommendedAction === 'auto_draft') return `Draft a ${a.suggestedFormat === 'stills' ? 'before/after screenshot set' : 'recording'} now, then show it to the user before posting.`;
  return 'Say nothing about a recording.';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = resolve(args.config ?? '.atelier/config.json');
  if (args.help) { console.log('Usage: assess.mjs [--pr N | --title T --body-file F --files A,B] [--diff-file F] [--json]\n       assess.mjs setting [ask|always|never|reset]'); process.exit(0); }

  if (args._[0] === 'setting') {
    const v = args._[1];
    if (v === undefined) { const s = readSetting(config); console.log(`${s ?? 'ask'}${s ? '' : ' (not set; ask is the default)'}  ${config}`); process.exit(0); }
    if (![...SETTINGS, 'reset'].includes(v)) { console.error(`Setting must be one of ${SETTINGS.join(', ')} or reset`); process.exit(2); }
    try { writeSetting(config, v === 'reset' ? null : v); } catch (e) { console.error(e.message); process.exit(2); }
    console.log(`proof: ${v === 'reset' ? 'ask (default)' : v}  saved in ${config}`);
    process.exit(0);
  }

  let title = args.title ?? '', body = args.body ?? '', files = [...(args.file ?? [])];
  if (args.files) files.push(...args.files.split(',').map(s => s.trim()).filter(Boolean));
  try {
    if (args['body-file']) body = readFileSync(args['body-file'], 'utf8');
    if (args['files-from']) files.push(...readFileSync(args['files-from'] === '-' ? 0 : args['files-from'], 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
  } catch (e) { console.error(e.message); process.exit(2); }
  if (args.pr) {
    try {
      const pr = JSON.parse(execFileSync('gh', ['pr', 'view', String(args.pr), '--json', 'title,body,files'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
      title = pr.title ?? ''; body = pr.body ?? ''; files.push(...(pr.files ?? []).map(f => f.path));
    } catch (e) { console.error(`Could not read PR ${args.pr} with gh: ${String(e.stderr || e.message).split('\n')[0]}`); process.exit(2); }
  }
  if (!files.length && !title) { console.error('Give --pr N, or --title and the changed files'); process.exit(2); }
  let diff = '';
  if (args['diff-file']) { try { diff = readFileSync(args['diff-file'], 'utf8'); } catch (e) { console.error(e.message); process.exit(2); } }

  const a = assess({ title, body, files, diff, setting: readSetting(config) });
  if (args.json) { console.log(JSON.stringify({ ...a, configPath: config }, null, 2)); process.exit(0); }
  console.log(`${a.recommendedAction}  (${a.eligibility}, ${a.suggestedFormat}, confidence ${a.confidence.toFixed(2)}, setting ${a.setting})`);
  for (const r of a.reasons) console.log(`  - ${r}`);
  console.log(sayAction(a));
}

function parseArgs(argv) {
  const o = { _: [], file: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--json') o.json = true;
    else if (a === '--file') o.file.push(argv[++i]);
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
    else o._.push(a);
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
