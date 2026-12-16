#!/usr/bin/env node
// atelier-qa plan check
//
// Reads a QA plan (.atelier/qa/<feature>.md, format in reference/test-plan.md) and fails
// it when it is malformed or too thin for its tier. With --generated it also checks that
// every scenario has a test file that mentions the scenario's ID.
//
//   node plan-check.mjs .atelier/qa/team-invites.md
//   node plan-check.mjs .atelier/qa/team-invites.md --tier T3 --generated
//   node plan-check.mjs .atelier/qa/*.md --json
//
// Options:
//   --tier T0..T3   overrides the plan's "Tier:" line
//   --generated     also require each scenario's test file to exist and contain its ID
//   --root DIR      where test paths are relative to (default: current directory)
//   --json          print the results as JSON
//
// Exit codes: 0 every plan passes, 1 a plan fails, 2 bad input.

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const TYPES = ['happy', 'edge', 'negative', 'a11y', 'abuse'];
export const LAYERS = ['unit', 'api', 'e2e'];
export const MINIMUM = {
  T0: {},
  T1: { happy: 1 },
  T2: { happy: 1, edge: 1, negative: 1 },
  T3: { happy: 1, edge: 1, negative: 1, abuse: 1, a11y: 1 },
};
const COLUMNS = ['id', 'scenario', 'expected', 'type', 'layer', 'test'];

export function parsePlan(text) {
  const lines = text.split('\n');
  const title = lines.find(l => /^#\s+QA plan:/i.test(l));
  const tier = (text.match(/^Tier:\s*(T[0-3])\b/m) ?? [])[1] ?? null;
  const headerAt = lines.findIndex(l => /^\|/.test(l) && cells(l).map(c => c.toLowerCase()).includes('id'));
  const header = headerAt >= 0 ? cells(lines[headerAt]).map(c => c.toLowerCase()) : [];
  const rows = [];
  for (let i = headerAt + 2; headerAt >= 0 && i < lines.length && /^\|/.test(lines[i]); i++) {
    const c = cells(lines[i]);
    const row = { line: i + 1 };
    header.forEach((h, k) => { row[h] = (c[k] ?? '').trim(); });
    rows.push(row);
  }
  const notTested = /^##\s+Not tested\s*$/mi.test(text);
  return { feature: title ? title.replace(/^#\s+QA plan:\s*/i, '').trim() : null, tier, header, rows, notTested };
}

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(s => s.trim().replace(/\\\|/g, '|'));
}

export function checkPlan(plan, { tier = null, generated = false, root = '.', read = p => readFileSync(p, 'utf8'), exists = existsSync } = {}) {
  const problems = [];
  const t = tier ?? plan.tier;
  if (!plan.feature) problems.push('missing the "# QA plan: <feature>" title');
  if (!t || !MINIMUM[t]) problems.push('missing "Tier: T0" to "T3" (or pass --tier)');
  const missingCols = COLUMNS.filter(c => !plan.header.includes(c));
  if (missingCols.length) problems.push(`the scenario table needs the columns ${COLUMNS.join(', ')}; missing ${missingCols.join(', ')}`);
  if (!plan.notTested) problems.push('missing the "## Not tested" section (write "Nothing left out." if so)');

  const seen = new Set();
  const counts = Object.fromEntries(TYPES.map(k => [k, 0]));
  for (const r of plan.rows) {
    const at = `line ${r.line}`;
    if (!/^Q\d+$/.test(r.id ?? '')) problems.push(`${at}: ID "${r.id}" should be Q and a number`);
    else if (seen.has(r.id)) problems.push(`${at}: ID ${r.id} is used twice`);
    seen.add(r.id);
    if (!r.scenario) problems.push(`${at}: ${r.id}: no scenario`);
    if (!r.expected) problems.push(`${at}: ${r.id}: no expected result`);
    if (!TYPES.includes(r.type)) problems.push(`${at}: ${r.id}: type "${r.type}" should be one of ${TYPES.join(', ')}`);
    else counts[r.type]++;
    if (!LAYERS.includes(r.layer)) problems.push(`${at}: ${r.id}: layer "${r.layer}" should be one of ${LAYERS.join(', ')}`);
  }
  if (!missingCols.length && !plan.rows.length && t !== 'T0') problems.push('the scenario table has no rows');
  for (const [type, n] of Object.entries(MINIMUM[t] ?? {}))
    if (counts[type] < n) problems.push(`${t} needs at least ${n} ${type} scenario${n > 1 ? 's' : ''}; the plan has ${counts[type]}`);

  if (generated) {
    for (const r of plan.rows) {
      if (!/^Q\d+$/.test(r.id ?? '')) continue;
      const file = (r.test ?? '').replace(/`/g, '').trim();
      if (!file || file === '-') { problems.push(`${r.id}: no test file in the Test column`); continue; }
      const path = resolve(root, file);
      if (!exists(path)) { problems.push(`${r.id}: test file ${file} does not exist`); continue; }
      if (!new RegExp(`\\b${r.id}\\b`).test(read(path))) problems.push(`${r.id}: ${file} has no test mentioning ${r.id}; start the test's title with it`);
    }
  }
  return { tier: t, counts, scenarios: plan.rows.length, problems, pass: problems.length === 0 };
}

function main() {
  const args = { files: [] };
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--generated' || a === '--json' || a === '--help' || a === '-h') args[a.replace(/^-+/, '')] = true;
    else if (a === '--tier' || a === '--root') args[a.slice(2)] = argv[++i];
    else args.files.push(a);
  }
  if (args.help || args.h || !args.files.length) {
    console.log('Usage: plan-check.mjs PLAN.md... [--tier T0..T3] [--generated] [--root DIR] [--json]');
    process.exit(args.help || args.h ? 0 : 2);
  }
  if (args.tier && !MINIMUM[args.tier]) { console.error('--tier takes T0, T1, T2 or T3'); process.exit(2); }
  const results = [];
  for (const f of args.files) {
    if (!existsSync(f)) { console.error(`No plan at ${f}`); process.exit(2); }
    const r = checkPlan(parsePlan(readFileSync(f, 'utf8')), { tier: args.tier ?? null, generated: !!args.generated, root: args.root ?? '.' });
    results.push({ file: f, ...r });
  }
  if (args.json) console.log(JSON.stringify(results, null, 2));
  else for (const r of results) {
    console.log(`${r.pass ? '✓' : '✗'} ${r.file}  ${r.tier ?? '?'}, ${r.scenarios} scenario(s): ${TYPES.map(t => `${r.counts[t]} ${t}`).join(', ')}`);
    for (const p of r.problems) console.log(`    - ${p}`);
  }
  process.exit(results.every(r => r.pass) ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
