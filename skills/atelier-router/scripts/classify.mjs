#!/usr/bin/env node
// atelier-router: deterministic tier classifier.
//
// Reads the files a change touches (planned or already changed) and RISK.md,
// and returns the minimum tier (T0-T3) with the reasons. No model calls.
//
//   node classify.mjs --diff-base origin/main          # files changed since main
//   node classify.mjs --files "src/auth/login.ts,README.md"
//   git diff --name-only main | node classify.mjs --stdin
//   node classify.mjs --files src/app.tsx --min-tier T2 --json
//
// Options
//   --risk PATH       RISK.md location (default: RISK.md in the current folder)
//   --min-tier Tn     never return a lower tier (tiers only go up)
//   --prototype       no repository / concept work: T0 unless a rule forces higher
//   --json            machine-readable output
//
// Exit codes: 0 classified, 2 bad input.

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const TIERS = ['T0', 'T1', 'T2', 'T3'];
// ---------------------------------------------------------------------------

export function classify(files, riskGlobs, { prototype = false, minTier, riskFound = true } = {}) {
  const reasons = [];
  let tier = prototype ? 0 : (files.length ? 1 : 0);
  const raise = (t, why) => { if (t > tier) tier = t; reasons.push(`${TIERS[t]}: ${why}`); };

  // 1. RISK.md globs
  for (const { glob, why } of riskGlobs) {
    const re = globToRegex(glob);
    const hits = files.filter(f => re.test(f));
    if (hits.length) raise(3, `matches RISK.md \`${glob}\`${why ? ` (${why})` : ''}: ${list(hits)}`);
  }

  // 2. Built-in critical paths
  const builtIn = [
    [/(^|\/)(migrations?|migrate)(\/|$)|(^|\/)[^/]*\.(sql)$/i, 'database migration or schema'],
    [/(^|\/)(auth|authn|authz|authentication|authorization|login|session|sessions|permissions?|rbac|acl|oauth|sso)(\/|\.|_|-|$)/i, 'authentication or permissions'],
    [/(^|\/|_|-)(payments?|billing|checkout|invoices?|subscriptions?|stripe|paystack|flutterwave)(\/|\.|_|-|$)/i, 'payments or billing'],
    [/(^|\/)\.github\/workflows\//, 'CI/CD pipeline'],
    [/(^|\/)(terraform|infra|infrastructure|k8s|kubernetes|helm|deploy|deployment)(\/|$)|(^|\/)\.env(\.|$)/i, 'infrastructure, deployment or environment configuration'],
  ];
  for (const [re, why] of builtIn) {
    const hits = files.filter(f => re.test(f));
    if (hits.length) raise(3, `${why}: ${list(hits)}`);
  }

  // 3. Dependency changes
  const manifests = /(^|\/)(package\.json|requirements[^/]*\.txt|pyproject\.toml|Pipfile|go\.mod|Cargo\.toml|Gemfile|composer\.json|pom\.xml|build\.gradle(\.kts)?)$/;
  const depHits = files.filter(f => manifests.test(f));
  if (depHits.length) raise(2, `dependency manifest changed (review new or upgraded packages): ${list(depHits)}`);

  // 4. Low-risk-only changes
  const lowRisk = /(\.(md|mdx|txt|rst|png|jpe?g|gif|svg|webp|ico|css|scss|less)$)|(^|\/)(docs?|__tests__|tests?|spec|e2e|locales?|i18n)\/|\.(test|spec)\.[a-z]+$/i;
  const nonLow = files.filter(f => !lowRisk.test(f) && !/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(f));
  if (files.length && !nonLow.length && tier < 2) reasons.push('T1: only docs, tests, styles, assets or translations');

  // 5. Code changes outside the low-risk set. Not for prototypes: concept work
  // stays T0 unless one of the risk rules above raised it.
  if (nonLow.length && tier < 2 && !prototype) {
    const areas = new Set(nonLow.map(f => f.split('/').slice(0, f.split('/').length > 2 ? 2 : 1).join('/')));
    raise(2, `code changes in ${areas.size} area(s): ${list([...areas])}`);
  }

  if (!files.length) reasons.push(prototype ? 'T0: prototype or concept work' : 'T0: no files touched');
  else if (prototype && tier === 0) reasons.push('T0: prototype or concept work; no risk rule applies');

  // 6. Escalate-only floor
  if (minTier && TIERS.includes(minTier) && TIERS.indexOf(minTier) > tier) {
    tier = TIERS.indexOf(minTier);
    reasons.push(`${minTier}: raised to the minimum tier already set for this task (tiers never go down)`);
  }

  return { tier: TIERS[tier], reasons, files, riskFileFound: riskFound };
}

export function parseRiskGlobs(md) {
  // Reads the first column of markdown table rows: | `glob` | reason |
  const out = [];
  for (const line of md.split('\n')) {
    const m = line.match(/^\|\s*`?([^|`]+?)`?\s*\|\s*([^|]*)\|/);
    if (!m) continue;
    const glob = m[1].trim(); const why = m[2].trim();
    if (/^-+$/.test(glob) || /^path/i.test(glob) || glob.includes('{{')) continue;
    out.push({ glob, why });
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
    else if (c === '{') { const end = glob.indexOf('}', i); re += '(' + glob.slice(i + 1, end).split(',').map(escape).join('|') + ')'; i = end; }
    else re += escape(c);
  }
  // A bare folder glob like "src/auth/" or "src/auth" also matches everything below it.
  const folder = glob.endsWith('/') || !/[*?.{]/.test(glob.split('/').pop());
  return new RegExp('^' + re.replace(/\/$/, '') + (folder ? '(\\/.*)?$' : '$'));
}

function escape(s) { return s.replace(/[.+^$()|[\]\\]/g, '\\$&'); }
function list(a) { return a.slice(0, 5).join(', ') + (a.length > 5 ? ` (+${a.length - 5} more)` : ''); }

function readFiles(a) {
  let raw = [];
  if (a.files) raw = a.files.split(/[,\n]/);
  else if (a['diff-base']) {
    try { raw = execFileSync('git', ['diff', '--name-only', `${a['diff-base']}...HEAD`], { encoding: 'utf8' }).split('\n'); }
    catch (e) { console.error(`git diff failed: ${e.message}`); process.exit(2); }
  } else if (a.stdin) raw = readFileSync(0, 'utf8').split('\n');
  return raw.map(s => s.trim().replace(/^\.\//, '')).filter(Boolean);
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--help', '-h'].includes(a)) o.help = true;
    else if (['--json', '--stdin', '--prototype'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    console.log('Usage: classify.mjs (--files A,B | --diff-base REF | --stdin) [--risk RISK.md] [--min-tier Tn] [--prototype] [--json]');
    process.exit(0);
  }

  const files = readFiles(args);
  const riskPath = args.risk ?? 'RISK.md';
  const riskGlobs = existsSync(riskPath) ? parseRiskGlobs(readFileSync(riskPath, 'utf8')) : [];
  const result = classify(files, riskGlobs, { prototype: !!args.prototype, minTier: args['min-tier'], riskFound: existsSync(riskPath) });

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Tier: ${result.tier}`);
    for (const r of result.reasons) console.log(`  - ${r}`);
    if (!result.riskFileFound) console.log(`  (no ${riskPath} found; only built-in rules applied)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
