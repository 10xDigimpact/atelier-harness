#!/usr/bin/env node
// atelier-qa report
//
// Turns a QA plan, its check, and a bite-check result into the report that goes into
// the PR description and that atelier-review's tests reviewer reads:
// .atelier/qa/<feature>-report.md.
//
//   node bite-check.mjs --test "npm test" --tier T2 --json > .atelier/qa/team-invites-bite.json
//   node qa-report.mjs .atelier/qa/team-invites.md --bite .atelier/qa/team-invites-bite.json
//
// Options:
//   --bite FILE   the JSON bite-check.mjs printed with --json (optional below T2)
//   --tier T0..T3 overrides the plan's "Tier:" line
//   --root DIR    where test paths are relative to (default: current directory)
//   --out FILE    default: the plan's path with -report.md in place of .md
//   --stdout      print the report instead of writing it
//
// Exit codes: 0 report written (it says what failed), 2 bad input.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parsePlan, checkPlan, TYPES } from './plan-check.mjs';
import { BARS } from './bite-check.mjs';

export const REPORT_MARK = '<!-- atelier-qa-report -->';

export function buildReport(planText, { bite = null, tier = null, root = '.' } = {}) {
  const plan = parsePlan(planText);
  const check = checkPlan(plan, { tier, generated: true, root });
  const t = check.tier;
  const needsBite = t === 'T2' || t === 'T3';
  const bar = BARS[t] ?? 0;
  const lines = [REPORT_MARK, `## QA: ${plan.feature ?? 'unnamed'} (${t ?? 'no tier'})`, ''];

  const verdicts = [];
  verdicts.push(check.pass ? 'plan and tests match' : `plan check: ${check.problems.length} problem${check.problems.length === 1 ? '' : 's'}`);
  if (bite) verdicts.push(`bite check: ${bite.caught} of ${bite.planted} planted bugs caught (${bite.score}%${bar ? `, bar ${bar}%` : ''})`);
  else if (needsBite) verdicts.push(`bite check: not run (${t} needs ${bar}%)`);
  const ok = check.pass && (!needsBite || (bite && bite.score >= bar));
  lines.push(`${ok ? '✅' : '❌'} ${verdicts.join('; ')}.`, '');

  lines.push(`${check.scenarios} scenario${check.scenarios === 1 ? '' : 's'}: ${TYPES.map(k => `${check.counts[k]} ${k}`).join(', ')}.`, '');
  lines.push('| ID | Scenario | Type | Layer | Test |', '| --- | --- | --- | --- | --- |');
  for (const r of plan.rows) lines.push(`| ${r.id} | ${esc(r.scenario)} | ${r.type} | ${r.layer} | ${r.test && r.test !== '-' ? `\`${r.test.replace(/`/g, '')}\`` : '–'} |`);
  lines.push('');

  if (check.problems.length) {
    lines.push('**Plan check problems**', '');
    for (const p of check.problems) lines.push(`- ${p}`);
    lines.push('');
  }
  if (bite?.missed?.length) {
    lines.push('**Planted bugs the tests missed**', '');
    for (const m of bite.missed) lines.push(`- \`${m.file}:${m.line}\` ${m.operator}: \`${esc(m.before)}\` → \`${esc(m.after)}\``);
    lines.push('');
  }
  const nt = planText.split(/^##\s+Not tested\s*$/mi)[1];
  if (nt !== undefined) {
    const body = nt.split(/^##\s/m)[0].trim();
    lines.push('**Not tested**', '', body || '_(empty: the plan should say "Nothing left out." or list reasons)_', '');
  }
  lines.push('<sub>Written by `atelier-qa`. The tests reviewer in `atelier-review` reads it.</sub>');
  return { text: lines.join('\n') + '\n', ok, tier: t, check, bite };
}

function esc(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/`/g, "'"); }

function main() {
  const argv = process.argv.slice(2);
  const o = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--stdout' || a === '--help' || a === '-h') o[a.replace(/^-+/, '')] = true;
    else if (['--bite', '--tier', '--root', '--out'].includes(a)) o[a.slice(2)] = argv[++i];
    else o.files.push(a);
  }
  if (o.help || o.h || o.files.length !== 1) { console.log('Usage: qa-report.mjs PLAN.md [--bite BITE.json] [--tier T0..T3] [--root DIR] [--out FILE | --stdout]'); process.exit(o.help || o.h ? 0 : 2); }
  const planFile = o.files[0];
  if (!existsSync(planFile)) { console.error(`No plan at ${planFile}`); process.exit(2); }
  let bite = null;
  if (o.bite) {
    try { bite = JSON.parse(readFileSync(o.bite, 'utf8')); } catch (e) { console.error(`Could not read ${o.bite}: ${e.message}`); process.exit(2); }
    if (typeof bite.score !== 'number' || !Array.isArray(bite.missed)) { console.error(`${o.bite} isn't bite-check.mjs --json output`); process.exit(2); }
  }
  const r = buildReport(readFileSync(planFile, 'utf8'), { bite, tier: o.tier ?? null, root: o.root ?? '.' });
  if (o.stdout) { process.stdout.write(r.text); process.exit(0); }
  const out = o.out ?? planFile.replace(/\.md$/, '-report.md');
  writeFileSync(out, r.text);
  console.log(`${r.ok ? '✓' : '✗'} ${out}`);
  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
