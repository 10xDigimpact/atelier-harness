#!/usr/bin/env node
// Tests for atelier-evaluate's acceptance coverage check, using tests/evaluate fixtures.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseCriteria, loadStoryboards, loadResults, coverage, toMarkdown } from '../skills/atelier-evaluate/scripts/coverage.mjs';

const root = new URL('..', import.meta.url).pathname;
const fx = join(root, 'tests/evaluate');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };

const plan = readFileSync(join(fx, 'plan.md'), 'utf8');
const crit = parseCriteria(plan);
ok(crit.map(c => c.id).join() === 'AC1,AC2,AC3,AC4', 'reads AC1–AC4, including a checkbox item, and stops at the next section');
ok(crit[0].text === 'A visitor can start a trial from the landing page without a card.', 'criterion text kept');
ok(parseCriteria('# Plan\n\nNo criteria here') === null, 'missing section is null');
ok(parseCriteria('## Acceptance Criteria\n\n1. **AC1** — works\n2) AC2. also works').map(c => c.id).join() === 'AC1,AC2', 'numbered, bold and dash styles');

const boards = loadStoryboards([join(fx, 'storyboards')]);
const noRun = coverage(crit, boards);
const st = id => noRun.rows.find(r => r.id === id).status;
ok(st('AC1') === 'covered' && st('AC3') === 'covered' && st('AC4') === 'covered', 'chapters with expect steps cover AC1, AC3, AC4');
ok(st('AC2') === 'unverified', 'chapter without an expect leaves AC2 unverified');
ok(!noRun.pass, 'an unverified criterion fails the check');
ok(noRun.unknown.length === 1 && noRun.unknown[0].includes('AC7'), 'chapter covering an unknown criterion is reported');

const results = loadResults(join(fx, 'results'));
const run = coverage(crit, boards, results);
const rs = id => run.rows.find(r => r.id === id).status;
ok(rs('AC1') === 'passed' && rs('AC4') === 'passed', 'recorded passing chapters mark AC1 and AC4 passed');
ok(rs('AC3') === 'failed' && run.rows.find(r => r.id === 'AC3').chapters[0].result.startsWith('failed: expect'), 'failed chapter marks AC3 failed with the reason');
const missingRun = coverage(crit, boards, { 'trial-signup': results['trial-signup'] });
ok(missingRun.rows.find(r => r.id === 'AC4').status === 'not run', 'storyboard without a recording is "not run"');

const allGood = coverage([{ id: 'AC1', text: 'x' }], [{ file: 'a.json', sb: { name: 'a', chapters: [{ title: 't', covers: ['ac1'], steps: [{ expectUrl: '/done' }] }] } }], { a: { chapters: [{ ok: true }] } });
ok(allGood.pass, 'every criterion passed → pass (ids are case-insensitive, expectUrl counts)');
ok(!coverage([], []).pass, 'no criteria never passes');

const md = toMarkdown(run);
ok(md.includes('| **AC3**') && md.includes('❌ failed') && md.includes('⚠️ unverified') && md.includes('(no expect)'), 'markdown table shows statuses');

// Before/after recordings: judge the after run
const tmp = '/tmp/atelier-eval-test'; rmSync(tmp, { recursive: true, force: true });
mkdirSync(join(tmp, 'trial-signup', 'after'), { recursive: true });
writeFileSync(join(tmp, 'trial-signup', 'after', 'proof.json'), JSON.stringify({ chapters: [{ ok: true }, { ok: true }] }));
ok(loadResults(tmp)['trial-signup']?.chapters?.length === 2, 'labelled recordings: reads the "after" run');

const cli = join(root, 'skills/atelier-evaluate/scripts/coverage.mjs');
const r1 = spawnSync(process.execPath, [cli, '--plan', join(fx, 'plan.md'), '--storyboards', join(fx, 'storyboards'), '--results', join(fx, 'results')], { encoding: 'utf8' });
ok(r1.status === 1 && r1.stdout.includes('FAIL'), `CLI exits 1 on failures (exit ${r1.status})`);
writeFileSync(join(tmp, 'noplan.md'), '# Plan\n');
const r2 = spawnSync(process.execPath, [cli, '--plan', join(tmp, 'noplan.md'), '--storyboards', join(fx, 'storyboards')], { encoding: 'utf8' });
ok(r2.status === 1 && r2.stderr.includes('No "Acceptance criteria"'), `plan without criteria exits 1 (exit ${r2.status})`);
const r3 = spawnSync(process.execPath, [cli, '--plan', join(tmp, 'noplan.md'), '--storyboards', join(fx, 'storyboards'), '--allow-missing'], { encoding: 'utf8' });
ok(r3.status === 0, `--allow-missing lets a plan without criteria through (exit ${r3.status})`);
const evt = join(tmp, 'event.json'); writeFileSync(evt, JSON.stringify({ pull_request: { body: plan } }));
const r4 = spawnSync(process.execPath, [cli, '--pr-body', '--storyboards', join(fx, 'storyboards'), '--json'], { encoding: 'utf8', env: { ...process.env, GITHUB_EVENT_PATH: evt } });
ok(r4.status === 1 && JSON.parse(r4.stdout).rows.length === 4, 'reads criteria from the PR description');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
