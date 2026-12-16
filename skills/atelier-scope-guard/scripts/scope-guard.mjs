#!/usr/bin/env node
// atelier-scope-guard: compares the files a change touched with the files its plan named.
//
// The plan lists files (globs allowed) under a "Planned files" heading. Files changed
// outside that list must be explained under an "Unplanned files" heading, or the check fails.
//
//   node scope-guard.mjs --plan .atelier/plan.md --diff-base origin/main
//   node scope-guard.mjs --pr-body --diff-base origin/main --require-plan     # in GitHub Actions
//   node scope-guard.mjs --plan plan.md --files "src/a.ts,src/b.ts" --json
//
// Plan format (markdown, in a file or the PR description):
//
//   ## Planned files
//   - `src/reports/**`
//   - `src/routes/reports.ts`
//
//   ## Unplanned files
//   - `src/lib/date.ts`: fixed a timezone bug the new report exposed
//
// Always allowed without a plan entry: lockfiles, CHANGELOG.md, and .atelier/.
// Exit codes: 0 in scope, 1 unexplained files (or no plan with --require-plan), 2 bad input.

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ALWAYS_ALLOWED = [
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|Pipfile\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock)$/,
  /(^|\/)CHANGELOG\.md$/i,
  /^\.atelier\//,
];

export function parsePlan(md) {
  const planned = section(md, /planned files/i);
  const explained = section(md, /unplanned files/i);
  return {
    found: planned !== null,
    planned: planned ? bulletPaths(planned) : [],
    explained: explained ? bulletPaths(explained) : [],
  };
}

export function check(files, plan) {
  const plannedRes = plan.planned.map(globToRegex);
  const explainedRes = plan.explained.map(globToRegex);
  const result = { inPlan: [], allowed: [], explained: [], unexplained: [], plannedNotTouched: [] };
  for (const f of files) {
    if (plannedRes.some(r => r.test(f))) result.inPlan.push(f);
    else if (ALWAYS_ALLOWED.some(r => r.test(f))) result.allowed.push(f);
    else if (explainedRes.some(r => r.test(f))) result.explained.push(f);
    else result.unexplained.push(f);
  }
  plan.planned.forEach((g, i) => { if (!files.some(f => plannedRes[i].test(f))) result.plannedNotTouched.push(g); });
  return result;
}

function section(md, headingRe) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex(l => /^#{1,6}\s/.test(l) && headingRe.test(l) && !(headingRe.source === 'planned files' && /unplanned/i.test(l)));
  if (start < 0) return null;
  const level = lines[start].match(/^#+/)[0].length;
  const body = [];
  for (const l of lines.slice(start + 1)) {
    const h = l.match(/^(#{1,6})\s/);
    if (h && h[1].length <= level) break;
    body.push(l);
  }
  return body.join('\n');
}

function bulletPaths(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*[-*+]\s+(.*)$/);
    if (!m) continue;
    const code = m[1].match(/`([^`]+)`/);
    const path = (code ? code[1] : m[1].split(/\s+[—:-]\s+|:\s/)[0]).trim().replace(/^\.\//, '');
    if (path && !/^<!--/.test(path)) out.push(path);
  }
  return out;
}

export function globToRegex(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') { re += '.*'; i++; if (glob[i + 1] === '/') i++; }
      else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') { const end = glob.indexOf('}', i); re += '(' + glob.slice(i + 1, end).split(',').map(esc).join('|') + ')'; i = end; }
    else re += esc(c);
  }
  const folder = glob.endsWith('/') || !/[*?.{]/.test(glob.split('/').pop());
  return new RegExp('^' + re.replace(/\/$/, '') + (folder ? '(\\/.*)?$' : '$'));
}
function esc(s) { return s.replace(/[.+^$()|[\]\\]/g, '\\$&'); }

function readFiles(a) {
  let raw = [];
  if (a.files) raw = a.files.split(/[,\n]/);
  else if (a['diff-base']) {
    try { raw = execFileSync('git', ['diff', '--name-only', `${a['diff-base']}...HEAD`], { encoding: 'utf8' }).split('\n'); }
    catch (e) { console.error(`git diff failed: ${e.message}`); process.exit(2); }
  } else if (a.stdin) raw = readFileSync(0, 'utf8').split('\n');
  return raw.map(s => s.trim().replace(/^\.\//, '')).filter(Boolean);
}

function readPlanText(a) {
  if (a.plan) {
    if (!existsSync(a.plan)) return '';
    return readFileSync(a.plan, 'utf8');
  }
  if (a['pr-body']) {
    const p = process.env.GITHUB_EVENT_PATH;
    if (!p || !existsSync(p)) { console.error('--pr-body needs GITHUB_EVENT_PATH (run inside GitHub Actions on a pull_request event)'); process.exit(2); }
    return JSON.parse(readFileSync(p, 'utf8')).pull_request?.body ?? '';
  }
  console.error('Give --plan FILE or --pr-body'); process.exit(2);
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--help', '-h'].includes(a)) o.help = true;
    else if (['--json', '--stdin', '--pr-body', '--require-plan'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: scope-guard.mjs (--plan FILE | --pr-body) (--files A,B | --diff-base REF | --stdin) [--require-plan] [--json]');
    process.exit(0);
  }
  const plan = parsePlan(readPlanText(args));
  const files = readFiles(args);

  if (!plan.found) {
    const msg = 'No "Planned files" section found in the plan.';
    if (args.json) console.log(JSON.stringify({ planFound: false, files }, null, 2));
    else console.log(args['require-plan'] ? `✗ ${msg} Tier T2 and above must list planned files.` : `! ${msg} Scope not checked.`);
    process.exit(args['require-plan'] ? 1 : 0);
  }

  const r = check(files, plan);
  if (args.json) {
    console.log(JSON.stringify({ planFound: true, ...r }, null, 2));
  } else {
    console.log(`Scope guard: ${files.length} file(s) changed, ${plan.planned.length} planned entr${plan.planned.length === 1 ? 'y' : 'ies'}`);
    console.log(`  ✓ in plan: ${r.inPlan.length}`);
    if (r.allowed.length) console.log(`  ✓ always allowed: ${r.allowed.join(', ')}`);
    if (r.explained.length) console.log(`  ✓ unplanned but explained: ${r.explained.join(', ')}`);
    for (const f of r.unexplained) console.log(`  ✗ not in plan: ${f}`);
    if (r.plannedNotTouched.length) console.log(`  ! planned but not changed: ${r.plannedNotTouched.join(', ')}`);
    if (r.unexplained.length) console.log('\nAdd each file to "Planned files", explain it under "Unplanned files", or revert it.');
  }
  process.exit(r.unexplained.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
