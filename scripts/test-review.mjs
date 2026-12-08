#!/usr/bin/env node
// Tests for atelier-review: the review plan per tier and the gate's decisions.
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { plan } from '../skills/atelier-review/scripts/review-plan.mjs';
import { validate, gate, toMarkdown, MARKER } from '../skills/atelier-review/scripts/review-gate.mjs';

const root = new URL('..', import.meta.url).pathname;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };
const lenses = p => p.reviewers.map(r => `${r.lens}:${r.model}`).join(',');

// --- Plan ---
ok(plan('T0', ['src/app.tsx']).reviewers.length === 0, 'T0: no reviewers');
ok(lenses(plan('T1', ['src/util.ts'])) === 'general:fast', 'T1: one fast general pass');
ok(lenses(plan('T2', ['src/util.ts', 'src/util.test.ts'])) === 'correctness:standard,tests:standard,standards:standard', 'T2 backend: correctness, tests, standards');
ok(plan('T2', ['src/ui/Card.tsx']).reviewers.some(r => r.lens === 'design'), 'T2 with UI files adds design');
ok(plan('T2', ['src/api/webhook.ts']).reviewers.some(r => r.lens === 'security'), 'T2 with a webhook adds security');
ok(plan('T2', ['package.json', 'src/a.ts']).reviewers.some(r => r.lens === 'security'), 'T2 with a dependency change adds security');
ok(!plan('T2', ['src/a.ts']).reviewers.some(r => r.lens === 'security'), 'T2 ordinary code: no security reviewer');
const t3 = plan('T3', ['src/billing/invoice.ts', 'src/ui/Pay.tsx']);
ok(['correctness:deep', 'tests:deep', 'standards:deep', 'design:deep', 'security:deep', 'correctness:second-model'].every(x => lenses(t3).includes(x)), 'T3: all lenses deep plus a second model');
ok(t3.humanSignoff && t3.blockOn.join() === 'blocker,major' && t3.evaluator === 'after each milestone', 'T3: human sign-off, blocks on major, evaluator per milestone');
ok(plan('T2', ['package-lock.json', 'dist/app.js', 'logo.png']).reviewers.length === 0, 'only lockfiles, build output and images: nothing to review');
ok(plan('T2', ['src/a.ts'], { lines: 1200 }).oversized && !plan('T2', ['src/a.ts'], { lines: 800 }).oversized, 'oversized above 1000 lines at T2');
let threw = false; try { plan('T9', []); } catch { threw = true; } ok(threw, 'unknown tier rejected');

// --- Validation ---
ok(validate({ lens: 'correctness', findings: [] }).length === 0, 'empty findings list is a valid review');
const bad = validate({ lens: 'vibes', findings: [{ severity: 'urgent', confidence: 'sure' }] });
ok(bad.some(p => p.includes('"lens"')) && bad.some(p => p.includes('"severity"')) && bad.some(p => p.includes('"confidence"')) && bad.some(p => p.includes('"title"')), 'bad lens, severity, confidence and missing title reported');

// --- Gate ---
const f = (o) => ({ severity: 'minor', confidence: 'high', file: 'src/a.ts', line: 3, title: 'Thing is wrong', evidence: 'ran x, got y', ...o });
const t2plan = plan('T2', ['src/a.ts']);
const all = (findings) => t2plan.reviewers.map(r => ({ lens: r.lens, findings: r.lens === 'correctness' ? findings : [] }));

ok(gate(all([]), { blockOn: t2plan.blockOn, required: t2plan.reviewers }).pass, 'clean reviews pass');
ok(!gate(all([f({ severity: 'blocker' })]), { blockOn: ['blocker'], required: t2plan.reviewers }).pass, 'verified blocker blocks');
ok(gate(all([f({ severity: 'blocker', confidence: 'low' })]), { blockOn: ['blocker'] }).pass, 'low-confidence blocker does not block');
const noEv = gate(all([f({ severity: 'blocker', evidence: '' })]), { blockOn: ['blocker'] });
ok(noEv.pass && noEv.findings[0].verified === false, 'blocker without evidence is shown but does not block');
ok(gate(all([f({ severity: 'major' })]), { blockOn: ['blocker'] }).pass, 'major passes at T2');
ok(!gate(all([f({ severity: 'major' })]), { blockOn: ['blocker', 'major'] }).pass, 'major blocks at T3');
const missing = gate([{ lens: 'correctness', findings: [] }], { blockOn: ['blocker'], required: t2plan.reviewers });
ok(!missing.pass && missing.missing.map(m => m.lens).join() === 'tests,standards', 'planned reviewers that did not report block the gate');
const t3plan = plan('T3', ['src/billing/x.ts']);
const t3reviews = t3plan.reviewers.map(r => ({ lens: r.lens, slot: r.model, findings: [] }));
ok(gate(t3reviews, { blockOn: t3plan.blockOn, required: t3plan.reviewers }).pass, 'T3: two correctness slots filled by slot name');
const oneCorrect = t3reviews.filter(r => r.slot !== 'second-model');
const m3 = gate(oneCorrect, { blockOn: t3plan.blockOn, required: t3plan.reviewers });
ok(!m3.pass && m3.missing.length === 1 && m3.missing[0].model === 'second-model', 'T3: missing second-model pass is reported');
const dup = gate([{ lens: 'correctness', findings: [f({ severity: 'major', title: 'Thing is wrong!' })] }, { lens: 'tests', findings: [f({ severity: 'blocker', confidence: 'medium', title: 'thing is WRONG' })] }], { blockOn: ['blocker'] });
ok(dup.findings.length === 1 && dup.findings[0].severity === 'blocker' && dup.findings[0].lenses.join() === 'correctness,tests' && !dup.pass, 'duplicates merged, keeping the higher severity and both lenses');

// --- Markdown ---
const md = toMarkdown(gate(all([f({ severity: 'blocker', suggestion: 'Return early' }), f({ severity: 'nit', title: 'Rename x', line: 9 })]), { blockOn: ['blocker'], required: t2plan.reviewers }), { tier: 'T2' });
ok(md.startsWith(MARKER) && md.includes('## ❌ Atelier review (T2)') && md.includes('| ⛔ blocker | high | `src/a.ts:3` | Thing is wrong |'), 'summary marks the blocking finding');
ok(md.includes('**Evidence**') && md.includes('**Suggestion:** Return early') && md.includes('1 nit(s)'), 'evidence, suggestion and folded nits');

// --- CLI ---
const dir = '/tmp/atelier-review-test'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'plan.json'), JSON.stringify(t2plan));
for (const r of all([])) writeFileSync(join(dir, `${r.lens}.json`), JSON.stringify(r));
const gateCli = join(root, 'skills/atelier-review/scripts/review-gate.mjs');
const r1 = spawnSync(process.execPath, [gateCli, '--plan', join(dir, 'plan.json'), '--out', join(dir, 'out.md'), ...['correctness', 'tests', 'standards'].map(l => join(dir, `${l}.json`))], { encoding: 'utf8' });
ok(r1.status === 0 && r1.stdout.includes('PASS') && readFileSync(join(dir, 'out.md'), 'utf8').includes('✅'), `CLI pass exits 0 and writes --out (exit ${r1.status})`);
writeFileSync(join(dir, 'correctness.json'), JSON.stringify({ lens: 'correctness', findings: [f({ severity: 'blocker' })] }));
const r2 = spawnSync(process.execPath, [gateCli, '--plan', join(dir, 'plan.json'), ...['correctness', 'tests', 'standards'].map(l => join(dir, `${l}.json`))], { encoding: 'utf8' });
ok(r2.status === 1 && r2.stdout.includes('BLOCKED: 1 blocking finding'), `CLI blocked exits 1 (exit ${r2.status})`);
writeFileSync(join(dir, 'broken.json'), '{ "lens": "correctness" ');
const r3 = spawnSync(process.execPath, [gateCli, join(dir, 'broken.json')], { encoding: 'utf8' });
ok(r3.status === 2, `invalid JSON exits 2 (exit ${r3.status})`);
const planCli = spawnSync(process.execPath, [join(root, 'skills/atelier-review/scripts/review-plan.mjs'), '--tier', 'T3', '--files', 'src/auth/login.ts', '--json'], { encoding: 'utf8' });
ok(planCli.status === 0 && JSON.parse(planCli.stdout).reviewers.length === 5, 'plan CLI prints JSON (T3 backend: 5 reviewers)');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
