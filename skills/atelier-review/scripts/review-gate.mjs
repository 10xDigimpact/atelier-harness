#!/usr/bin/env node
// atelier-review: review gate
//
// Reads the findings each reviewer wrote (one JSON file per lens), checks them, merges
// duplicates, decides pass or fail for the tier, and writes the PR comment. The decision
// is deterministic: models find problems, this script decides what blocks.
//
//   node review-gate.mjs --plan plan.json .atelier/review/*.json
//   node review-gate.mjs --plan plan.json --post --pr 42 .atelier/review/*.json
//
// Findings file format: reference/findings.md
//
// Options:
//   --plan FILE     output of review-plan.mjs --json; sets what blocks and which lenses must report
//   --block LIST    instead of --plan: severities that block, e.g. "blocker,major" (default "blocker")
//   --post --pr N   post the summary as a PR comment (replaces the previous one) with gh
//   --out FILE      also write the summary markdown to FILE
//   --json          print the decision as JSON
//
// Exit codes: 0 pass, 1 blocked (or a required reviewer did not report), 2 bad input.

import { readFileSync, writeFileSync, mkdtempSync, realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MARKER = '<!-- atelier-review -->';
export const SEVERITIES = ['blocker', 'major', 'minor', 'nit'];
export const CONFIDENCE = ['high', 'medium', 'low'];
export const LENSES = ['general', 'correctness', 'tests', 'standards', 'design', 'security'];

export function validate(doc, name = 'review') {
  const p = [];
  if (!doc || typeof doc !== 'object') return [`${name}: not a JSON object`];
  if (!LENSES.includes(doc.lens)) p.push(`${name}: "lens" must be one of ${LENSES.join(', ')}`);
  if (doc.slot != null && !['fast', 'standard', 'deep', 'second-model'].includes(doc.slot)) p.push(`${name}: "slot" must be fast, standard, deep or second-model`);
  if (!Array.isArray(doc.findings)) p.push(`${name}: "findings" must be an array (empty if nothing found)`);
  (doc.findings ?? []).forEach((f, i) => {
    const at = `${name} finding ${i + 1}`;
    if (!SEVERITIES.includes(f?.severity)) p.push(`${at}: "severity" must be one of ${SEVERITIES.join(', ')}`);
    if (!CONFIDENCE.includes(f?.confidence)) p.push(`${at}: "confidence" must be one of ${CONFIDENCE.join(', ')}`);
    if (!f?.title || typeof f.title !== 'string') p.push(`${at}: "title" is required`);
    if (f?.file != null && typeof f.file !== 'string') p.push(`${at}: "file" must be a path`);
    if (f?.line != null && !Number.isInteger(f.line)) p.push(`${at}: "line" must be a whole number`);
  });
  return p;
}

const norm = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function gate(reviews, { blockOn = ['blocker'], required = [] } = {}) {
  const merged = new Map();
  for (const r of reviews) {
    for (const f of r.findings) {
      const key = `${f.file ?? ''}:${f.line ?? ''}:${norm(f.title)}`;
      const prev = merged.get(key);
      if (prev) {
        if (!prev.lenses.includes(r.lens)) prev.lenses.push(r.lens);
        if (SEVERITIES.indexOf(f.severity) < SEVERITIES.indexOf(prev.severity)) prev.severity = f.severity;
        if (CONFIDENCE.indexOf(f.confidence) < CONFIDENCE.indexOf(prev.confidence)) prev.confidence = f.confidence;
        if (!prev.evidence && f.evidence) prev.evidence = f.evidence;
      } else {
        merged.set(key, { ...f, lenses: [r.lens], reviewer: r.reviewer ?? null });
      }
    }
  }
  const findings = [...merged.values()].sort((a, b) =>
    SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || CONFIDENCE.indexOf(a.confidence) - CONFIDENCE.indexOf(b.confidence));
  for (const f of findings) {
    f.verified = Boolean(f.evidence && String(f.evidence).trim());
    // A finding blocks only if it is severe enough for the tier, the reviewer is confident,
    // and it shows evidence (a quote, a failing input, a command and its output).
    f.blocks = blockOn.includes(f.severity) && f.confidence !== 'low' && f.verified;
  }
  // Each required slot (lens + model class from the plan) must be filled by one findings file.
  // A file that names no "slot" fills the first open slot for its lens.
  const open = required.map(q => ({ ...q, filled: false }));
  for (const r of reviews) {
    const exact = open.find(q => !q.filled && q.lens === r.lens && r.slot && q.model === r.slot);
    const any = open.find(q => !q.filled && q.lens === r.lens && !r.slot);
    (exact ?? any ?? {}).filled = true;
  }
  const missing = open.filter(q => !q.filled).map(({ lens, model }) => ({ lens, model }));
  const blocking = findings.filter(f => f.blocks);
  return { pass: blocking.length === 0 && missing.length === 0, blocking, findings, missing, blockOn, lenses: reviews.map(r => r.lens) };
}

export function toMarkdown(result, { tier = null } = {}) {
  const icon = result.pass ? '✅' : '❌';
  const counts = SEVERITIES.map(s => `${result.findings.filter(f => f.severity === s).length} ${s}`).join(', ');
  const out = [MARKER, `## ${icon} Atelier review${tier ? ` (${tier})` : ''}`, ''];
  out.push(`Reviewers: ${result.lenses.length ? [...new Set(result.lenses)].join(', ') : 'none'}. Findings: ${counts}. Blocks on: ${result.blockOn.join(', ')} (confident, with evidence).`, '');
  if (result.missing.length) out.push(`**Did not report:** ${result.missing.map(m => `${m.lens} (${m.model})`).join(', ')}. The review is incomplete.`, '');
  const row = f => `| ${f.blocks ? '⛔ ' : ''}${f.severity} | ${f.confidence} | ${f.file ? `\`${f.file}${f.line ? `:${f.line}` : ''}\`` : ''} | ${esc(f.title)}${f.verified ? '' : ' _(no evidence)_'} | ${f.lenses.join(', ')} |`;
  const main = result.findings.filter(f => f.severity !== 'nit');
  const nits = result.findings.filter(f => f.severity === 'nit');
  if (main.length) {
    out.push('| Severity | Confidence | Where | Finding | Lens |', '| --- | --- | --- | --- | --- |', ...main.map(row), '');
    for (const f of main.filter(f => f.blocks || f.severity === 'major')) {
      out.push(`<details><summary>${esc(f.title)}</summary>`, '');
      if (f.evidence) out.push('**Evidence**', '', '```', String(f.evidence).slice(0, 1200), '```', '');
      if (f.suggestion) out.push(`**Suggestion:** ${f.suggestion}`, '');
      out.push('</details>', '');
    }
  } else out.push('No findings above nit.', '');
  if (nits.length) out.push(`<details><summary>${nits.length} nit(s)</summary>`, '', ...nits.map(f => `- ${f.file ? `\`${f.file}${f.line ? `:${f.line}` : ''}\` ` : ''}${esc(f.title)}`), '', '</details>', '');
  out.push('<sub>Reviewed by `atelier-review`. Each push replaces this comment.</sub>');
  return out.join('\n') + '\n';
}

function esc(s) { return String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '); }

function post(pr, body) {
  const file = join(mkdtempSync(join(tmpdir(), 'atelier-review-')), 'body.md');
  writeFileSync(file, body);
  const url = execFileSync('gh', ['pr', 'comment', String(pr), '--body-file', file], { encoding: 'utf8' }).trim();
  const keep = (url.match(/issuecomment-(\d+)/) ?? [])[1];
  try {
    const repo = process.env.GITHUB_REPOSITORY ?? execFileSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], { encoding: 'utf8' }).trim();
    const ids = execFileSync('gh', ['api', '--paginate', `repos/${repo}/issues/${pr}/comments`, '--jq', `.[] | select(.body | contains("${MARKER}")) | .id`], { encoding: 'utf8' }).split('\n').filter(Boolean);
    for (const id of ids) if (id !== keep) { try { execFileSync('gh', ['api', '-X', 'DELETE', `repos/${repo}/issues/comments/${id}`], { stdio: 'ignore' }); } catch {} }
  } catch {}
  return url;
}

function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || (!a._.length && !a.plan)) {
    console.log('Usage: review-gate.mjs [--plan plan.json | --block blocker,major] [--post --pr N] [--out FILE] [--json] FINDINGS.json...');
    process.exit(a.help ? 0 : 2);
  }
  let planDoc = null;
  try { if (a.plan) planDoc = JSON.parse(readFileSync(a.plan, 'utf8')); } catch (e) { console.error(`Could not read plan: ${e.message}`); process.exit(2); }
  const reviews = [];
  const problems = [];
  for (const f of a._) {
    try {
      const doc = JSON.parse(readFileSync(f, 'utf8'));
      const p = validate(doc, basename(f));
      if (p.length) problems.push(...p); else reviews.push(doc);
    } catch (e) { problems.push(`${basename(f)}: ${e.message}`); }
  }
  if (problems.length) { console.error('Findings files are not valid:\n' + problems.map(p => '  - ' + p).join('\n')); process.exit(2); }

  const blockOn = planDoc?.blockOn ?? (a.block ? a.block.split(',') : ['blocker']);
  const result = gate(reviews, { blockOn, required: planDoc?.reviewers ?? [] });
  const md = toMarkdown(result, { tier: planDoc?.tier });
  if (a.out) writeFileSync(a.out, md);
  if (a.json) console.log(JSON.stringify(result, null, 2));
  else {
    console.log(md);
    console.log(result.pass ? 'PASS' : `BLOCKED: ${result.blocking.length} blocking finding(s)${result.missing.length ? `, ${result.missing.length} reviewer(s) did not report` : ''}`);
  }
  if (a.post) {
    if (!a.pr) { console.error('--post needs --pr N'); process.exit(2); }
    try { console.log(`Posted: ${post(a.pr, md)}`); }
    catch (e) { console.log(`::warning::Could not post the review comment: ${String(e.stderr || e.message).split('\n')[0]}`); }
  }
  process.exit(result.pass ? 0 : 1);
}

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--json', '--post'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
    else o._.push(a);
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
