#!/usr/bin/env node
// atelier-evaluate: acceptance coverage
//
// Checks that every acceptance criterion in the plan is covered by a storyboard chapter
// that verifies it (has an expect step), and, given recordings, that the chapter passed.
// Deterministic; the evaluator agent writes the storyboards, this script keeps it honest.
//
//   node coverage.mjs --plan .atelier/plan.md --storyboards .atelier/storyboards
//   node coverage.mjs --plan .atelier/plan.md --storyboards .atelier/storyboards --results .atelier/recordings
//   node coverage.mjs --pr-body --storyboards .atelier/storyboards     # in GitHub Actions
//
// Plan format, under a heading containing "Acceptance criteria":
//   - AC1: A visitor can start a trial without a card
// Storyboard chapters name what they cover:
//   { "title": "Start a trial", "covers": ["AC1"], "steps": [ ..., { "expect": { "text": "Welcome" } } ] }
//
// Exit codes: 0 every criterion covered, verified (and passed, with --results);
//             1 a criterion is uncovered, unverified or failed; 2 bad input.

import { readFileSync, readdirSync, existsSync, statSync, realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const VERIFY = ['expect', 'expectUrl'];

export function parseCriteria(md) {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex(l => /^#{1,6}\s.*acceptance criteria/i.test(l));
  if (start < 0) return null;
  const level = lines[start].match(/^#+/)[0].length;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    const h = lines[i].match(/^(#{1,6})\s/);
    if (h && h[1].length <= level) break;
    const m = lines[i].match(/^\s*(?:[-*]|\d+[.)])\s+(?:\[[ xX]\]\s+)?\**(AC\d+)\**\s*[:.)\-–—]?\s*(.*)$/);
    if (m) out.push({ id: m[1].toUpperCase(), text: m[2].trim() });
  }
  return out;
}

export function loadStoryboards(paths) {
  const files = [];
  for (const p of paths) {
    if (!existsSync(p)) continue;
    if (statSync(p).isDirectory()) {
      for (const n of readdirSync(p).sort()) if (n.endsWith('.json')) files.push(join(p, n));
    } else files.push(p);
  }
  return files.map(f => ({ file: f, sb: JSON.parse(readFileSync(f, 'utf8')) }));
}

export function coverage(criteria, boards, results = null) {
  const ids = new Set(criteria.map(c => c.id));
  const rows = criteria.map(c => ({ ...c, chapters: [], status: 'uncovered' }));
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  const unknown = [];
  for (const { file, sb } of boards) {
    (sb.chapters ?? []).forEach((ch, idx) => {
      const covers = (ch.covers ?? []).map(x => String(x).toUpperCase());
      const verifies = (ch.steps ?? []).some(s => VERIFY.some(k => k in (s ?? {})));
      const proof = results?.[sb.name];
      const ran = proof?.chapters?.[idx];
      const result = !results ? null : !proof ? 'not run' : !ran ? 'not run' : ran.ok ? 'passed' : `failed: ${ran.error}`;
      for (const id of covers) {
        if (!ids.has(id)) { unknown.push(`${basename(file)} → "${ch.title}" covers ${id}, which is not in the plan`); continue; }
        byId[id].chapters.push({ storyboard: sb.name, file: basename(file), title: ch.title, verifies, result });
      }
    });
  }
  for (const r of rows) {
    if (!r.chapters.length) { r.status = 'uncovered'; continue; }
    const verifying = r.chapters.filter(c => c.verifies);
    if (!verifying.length) { r.status = 'unverified'; continue; }
    if (!results) { r.status = 'covered'; continue; }
    if (verifying.some(c => c.result?.startsWith('failed'))) r.status = 'failed';
    else if (verifying.some(c => c.result === 'passed')) r.status = 'passed';
    else r.status = 'not run';
  }
  const good = results ? ['passed'] : ['covered'];
  return { rows, unknown, pass: rows.length > 0 && rows.every(r => good.includes(r.status)) };
}

export function loadResults(dir) {
  const out = {};
  if (!dir || !existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    // A storyboard recorded with --label before/after: judge the "after" run.
    for (const p of [join(dir, name, 'proof.json'), join(dir, name, 'after', 'proof.json')]) {
      if (existsSync(p)) { out[name] = JSON.parse(readFileSync(p, 'utf8')); break; }
    }
  }
  return out;
}

export function toMarkdown(r) {
  const icon = { passed: '✅', covered: '✅', 'not run': '⚪', unverified: '⚠️', uncovered: '❌', failed: '❌' };
  const l = ['| Criterion | Status | Covered by |', '| --- | --- | --- |'];
  for (const row of r.rows) {
    const by = row.chapters.map(c => `${c.storyboard} → ${c.title}${c.verifies ? '' : ' (no expect)'}${c.result && c.result !== 'passed' ? ` (${c.result})` : ''}`).join('<br>') || '–';
    l.push(`| **${row.id}** ${row.text.replace(/\|/g, '\\|')} | ${icon[row.status]} ${row.status} | ${by.replace(/\|/g, '\\|')} |`);
  }
  if (r.unknown.length) l.push('', ...r.unknown.map(u => `- ⚠️ ${u}`));
  return l.join('\n') + '\n';
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || (!a.plan && !a['pr-body']) || !a.storyboards) {
    console.log('Usage: coverage.mjs (--plan FILE | --pr-body) --storyboards DIR_OR_FILES [--results DIR] [--json]');
    process.exit(a.help ? 0 : 2);
  }
  let md;
  try {
    if (a.plan) md = readFileSync(a.plan, 'utf8');
    else md = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH ?? '', 'utf8')).pull_request?.body ?? '';
  } catch (e) { console.error(`Could not read the plan: ${e.message}`); process.exit(2); }
  const criteria = parseCriteria(md);
  if (!criteria) { console.error('No "Acceptance criteria" section in the plan.'); process.exit(a['allow-missing'] ? 0 : 1); }
  if (!criteria.length) { console.error('The "Acceptance criteria" section has no items like "- AC1: …".'); process.exit(1); }
  let boards;
  try { boards = loadStoryboards(a.storyboards.split(',')); } catch (e) { console.error(`Could not read storyboards: ${e.message}`); process.exit(2); }
  const results = a.results ? loadResults(a.results) : null;
  const r = coverage(criteria, boards, results);
  if (a.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`Acceptance coverage: ${criteria.length} criteria, ${boards.length} storyboard(s)${results ? `, ${Object.keys(results).length} recording(s)` : ''}\n`);
    console.log(toMarkdown(r));
    console.log(r.pass ? 'PASS' : 'FAIL: every criterion needs a storyboard chapter that covers it with an expect step' + (results ? ', and that chapter must pass.' : '.'));
  }
  process.exit(r.pass ? 0 : 1);
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--json', '--pr-body', '--allow-missing'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
