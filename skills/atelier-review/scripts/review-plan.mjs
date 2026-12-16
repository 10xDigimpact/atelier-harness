#!/usr/bin/env node
// atelier-review: review plan
//
// Decides who reviews a change, how hard, and with which model class, from the tier and
// the files changed. Deterministic, so every agent and CI spend the same effort on the
// same change. No model calls.
//
//   node review-plan.mjs --tier T2 --diff-base origin/main
//   node review-plan.mjs --tier T3 --files "src/auth/login.ts,src/ui/Button.tsx" --json
//
// Options:
//   --tier Tn            required; from atelier-router's classifier
//   --files A,B | --diff-base REF | --stdin   the changed files
//   --lines N            changed lines (default: counted from --diff-base, else unknown)
//   --json               machine-readable output
//
// Exit codes: 0 plan printed, 2 bad input.

import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TIERS = ['T0', 'T1', 'T2', 'T3'];

// Files nobody should spend review tokens on.
export const SKIP = [
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|poetry\.lock|Pipfile\.lock|Cargo\.lock|go\.sum|composer\.lock|Gemfile\.lock)$/,
  /(^|\/)(dist|build|out|coverage|vendor|node_modules|\.next|\.atelier\/(recordings|screens|cache))\//,
  /\.(min\.(js|css)|map|snap|png|jpe?g|gif|webp|avif|ico|svg|mp4|webm|mp3|wav|woff2?|ttf|otf|pdf|zip)$/i,
];
const UI = /\.(tsx|jsx|vue|svelte|astro|html|css|scss|sass|less)$/i;
const TESTS = /(^|\/)(__tests__|tests?|spec|e2e)\/|\.(test|spec)\.[a-z]+$/i;
const SECURITY = /(^|\/|_|-)(auth|login|session|token|jwt|oauth|sso|crypto|password|secret|permission|rbac|acl|upload|webhook|payment|billing|admin)(\/|\.|_|-|s\b|$)|(^|\/)\.github\/workflows\/|(^|\/)Dockerfile$|(^|\/)\.env/i;
const DEPS = /(^|\/)(package\.json|requirements[^/]*\.txt|pyproject\.toml|Gemfile|go\.mod|Cargo\.toml|composer\.json)$/;

// Lines changed above which a reviewer can no longer hold the change in mind.
export const SPLIT_AT = { T1: 400, T2: 1000, T3: 1500 };

export function plan(tier, files, { lines = null } = {}) {
  if (!TIERS.includes(tier)) throw new Error(`unknown tier ${tier}; use T0, T1, T2 or T3`);
  const reviewable = files.filter(f => !SKIP.some(r => r.test(f)));
  const skipped = files.filter(f => !reviewable.includes(f));
  const ui = reviewable.filter(f => UI.test(f));
  const code = reviewable.filter(f => !TESTS.test(f));
  const sec = reviewable.filter(f => SECURITY.test(f) || DEPS.test(f));
  const reasons = [];
  const reviewers = [];
  const add = (lens, model, why) => { reviewers.push({ lens, model }); reasons.push(`${lens} (${model}): ${why}`); };

  if (tier === 'T0' || !reviewable.length) {
    reasons.push(!reviewable.length ? 'nothing reviewable changed' : 'T0: prototype or concept work, no reviewers');
  } else if (tier === 'T1') {
    add('general', 'fast', 'T1: one fast pass over the whole change');
  } else {
    const model = tier === 'T3' ? 'deep' : 'standard';
    add('correctness', model, 'logic, edge cases and error handling in changed behaviour');
    add('tests', model, 'tests cover the changed behaviour and would fail without the change');
    add('standards', model, 'the change follows AGENTS.md, DESIGN.md, RISK.md and the plan');
    if (ui.length) add('design', model, `UI files changed: ${ui.slice(0, 3).join(', ')}${ui.length > 3 ? ` (+${ui.length - 3})` : ''}`);
    if (tier === 'T3') add('security', 'deep', 'T3: always');
    else if (sec.length) add('security', model, `security-sensitive files: ${sec.slice(0, 3).join(', ')}`);
    if (tier === 'T3') add('correctness', 'second-model', 'T3: an independent pass by a different model family');
  }

  const evaluator = { T0: 'none', T1: 'none', T2: 'once at the end', T3: 'after each milestone' }[tier];
  const limit = SPLIT_AT[tier];
  const oversized = limit != null && lines != null && lines > limit;
  return {
    tier, reviewers, evaluator,
    humanSignoff: tier === 'T3',
    blockOn: tier === 'T3' ? ['blocker', 'major'] : ['blocker'],
    files: { reviewable: reviewable.length, skipped: skipped.length, ui: ui.length, code: code.length },
    lines, oversized,
    advice: oversized ? `${lines} changed lines is over ${limit} for ${tier}; split the PR so each part can be reviewed properly.` : null,
    reasons,
  };
}

function readFiles(a) {
  if (a.files) return a.files.split(',').map(s => s.trim()).filter(Boolean);
  if (a['diff-base']) return execFileSync('git', ['diff', '--name-only', `${a['diff-base']}...HEAD`], { encoding: 'utf8' }).split('\n').filter(Boolean);
  if (a.stdin) return readFileSync(0, 'utf8').split('\n').map(s => s.trim()).filter(Boolean);
  return null;
}

function countLines(base) {
  try {
    const out = execFileSync('git', ['diff', '--numstat', `${base}...HEAD`], { encoding: 'utf8' });
    return out.split('\n').filter(Boolean).reduce((n, l) => {
      const [add, del, file] = l.split('\t');
      if (SKIP.some(r => r.test(file)) || add === '-') return n;
      return n + Number(add) + Number(del);
    }, 0);
  } catch { return null; }
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || !a.tier) {
    console.log('Usage: review-plan.mjs --tier Tn (--files A,B | --diff-base REF | --stdin) [--lines N] [--json]');
    process.exit(a.help ? 0 : 2);
  }
  let files;
  try { files = readFiles(a); } catch (e) { console.error(`git diff failed: ${e.message.split('\n')[0]}`); process.exit(2); }
  if (!files) { console.error('Give --files, --diff-base or --stdin'); process.exit(2); }
  const lines = a.lines != null ? Number(a.lines) : (a['diff-base'] ? countLines(a['diff-base']) : null);
  let p;
  try { p = plan(a.tier, files, { lines }); } catch (e) { console.error(e.message); process.exit(2); }
  if (a.json) { console.log(JSON.stringify(p, null, 2)); return; }
  console.log(`Review plan for ${p.tier}: ${p.reviewers.length ? p.reviewers.map(r => `${r.lens} (${r.model})`).join(', ') : 'no reviewers'}`);
  for (const r of p.reasons) console.log(`  - ${r}`);
  console.log(`  evaluator: ${p.evaluator}; blocks on: ${p.blockOn.join(', ')}; human sign-off: ${p.humanSignoff ? 'yes' : 'no'}`);
  console.log(`  files: ${p.files.reviewable} to review, ${p.files.skipped} skipped (lockfiles, generated, binary)`);
  if (p.advice) console.log(`  ! ${p.advice}`);
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--json', '--stdin'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
