#!/usr/bin/env node
// Tests for atelier-qa's scripts. No browser and no network.

import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parsePlan, checkPlan } from '../skills/atelier-qa/scripts/plan-check.mjs';
import { candidates, pick, changedLines } from '../skills/atelier-qa/scripts/bite-check.mjs';
import { buildReport, REPORT_MARK } from '../skills/atelier-qa/scripts/qa-report.mjs';
import { execFileSync, spawn } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const tmp = '/tmp/atelier-qa-test';
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${msg}`); };

// The documented example must pass its own checker.
const ref = readFileSync(join(root, 'skills/atelier-qa/reference/test-plan.md'), 'utf8');
const example = ref.match(/```markdown\n([\s\S]*?)\n```/)[1];
const ex = checkPlan(parsePlan(example));
ok(ex.pass && ex.tier === 'T2' && ex.scenarios === 7, `the example in reference/test-plan.md passes (${ex.problems.join('; ') || '7 scenarios, T2'})`);
ok(checkPlan(parsePlan(example), { tier: 'T3' }).pass, 'the example also meets T3 (it has abuse and a11y rows)');

const plan = rows => `# QA plan: x\n\nTier: T2\n\n| ID | Scenario | Expected | Type | Layer | Test |\n| --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}\n\n## Not tested\n\nNothing left out.\n`;
const H = '| Q1 | Sign up | Welcome | happy | e2e | t/a.spec.ts |';
const E = '| Q2 | 255-char email | Accepted | edge | unit | t/b.test.ts |';
const N = '| Q3 | No email | "Enter your email" | negative | e2e | t/a.spec.ts |';
const has = (r, s) => r.problems.some(p => p.includes(s));

ok(checkPlan(parsePlan(plan([H, E, N]))).pass, 'a T2 plan with happy, edge and negative passes');
ok(has(checkPlan(parsePlan(plan([H, E]))), 'T2 needs at least 1 negative'), 'T2 without a negative scenario fails and says so');
ok(has(checkPlan(parsePlan(plan([H, E, N])), { tier: 'T3' }), 'T3 needs at least 1 abuse') && has(checkPlan(parsePlan(plan([H, E, N])), { tier: 'T3' }), '1 a11y'), 'T3 asks for abuse and a11y too');
ok(checkPlan(parsePlan(plan([H])), { tier: 'T1' }).pass, 'T1 needs only a happy path');
ok(has(checkPlan(parsePlan(plan([H, E, N, '| Q3 | Again | x | edge | unit | - |']))), 'used twice'), 'duplicate IDs fail');
ok(has(checkPlan(parsePlan(plan([H, E, N, '| Q4 | Odd | x | weird | unit | - |']))), 'type "weird"'), 'unknown type fails');
ok(has(checkPlan(parsePlan(plan([H, E, N, '| Q4 | Odd | x | edge | browser | - |']))), 'layer "browser"'), 'unknown layer fails');
ok(has(checkPlan(parsePlan(plan([H, E, N, '| Q4 | Odd |  | edge | unit | - |']))), 'no expected result'), 'a scenario with no expected result fails');
ok(has(checkPlan(parsePlan(plan([H, E, N]).replace('## Not tested', '## Other'))), 'Not tested'), 'a plan without "Not tested" fails');
ok(has(checkPlan(parsePlan(plan([H, E, N]).replace('Tier: T2', ''))), 'missing "Tier'), 'a plan without a tier fails unless --tier is given');
ok(has(checkPlan(parsePlan(plan([H, E, N]).replace('| Expected ', '| Result '))), 'missing expected'), 'a missing column is named');
ok(checkPlan(parsePlan(plan(['| Q1 | Pipe \\| in text | ok | happy | e2e | t/a.spec.ts |', E, N]))).pass, 'an escaped pipe inside a cell is fine');

// --generated
const proj = join(tmp, 'proj');
mkdirSync(join(proj, 't'), { recursive: true });
writeFileSync(join(proj, 't/a.spec.ts'), "test('Q1 signs up', async () => {});\ntest('Q3 asks for an email', async () => {});\n");
writeFileSync(join(proj, 't/b.test.ts'), "it('Q2 accepts a 255-character email', () => {});\n");
ok(checkPlan(parsePlan(plan([H, E, N])), { generated: true, root: proj }).pass, '--generated passes when every scenario has a file mentioning its ID');
writeFileSync(join(proj, 't/b.test.ts'), "it('accepts a long email', () => {});\n");
ok(has(checkPlan(parsePlan(plan([H, E, N])), { generated: true, root: proj }), 'Q2: t/b.test.ts has no test mentioning Q2'), '--generated fails when the file lacks the ID');
ok(has(checkPlan(parsePlan(plan([H, E, N.replace('t/a.spec.ts', 't/missing.spec.ts')])), { generated: true, root: proj }), 'does not exist'), '--generated fails on a missing file');
ok(has(checkPlan(parsePlan(plan([H, E, N.replace('t/a.spec.ts', '-')])), { generated: true, root: proj }), 'no test file'), '--generated fails on a scenario with no test yet');
writeFileSync(join(proj, 't/b.test.ts'), "it('Q20 something else', () => {});\n");
ok(has(checkPlan(parsePlan(plan([H, E, N])), { generated: true, root: proj }), 'mentioning Q2'), 'Q20 does not count as Q2');

// The code examples in the references are valid code (they were also run once with
// fast-check and Hypothesis installed; CI checks the syntax only, to stay offline).
for (const f of ['property-tests.md', 'playwright-rules.md', 'edge-cases.md', 'test-plan.md', 'abuse-cases.md']) {
  const text = readFileSync(join(root, 'skills/atelier-qa/reference', f), 'utf8');
  for (const [i, [, lang, code]] of [...text.matchAll(/```(js|python)\n([\s\S]*?)```/g)].entries()) {
    const file = join(tmp, `${f}-${i}.${lang === 'js' ? 'mjs' : 'py'}`);
    writeFileSync(file, code);
    const r = lang === 'js' ? spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' }) : spawnSync('python3', ['-m', 'py_compile', file], { encoding: 'utf8' });
    ok(r.status === 0, `${f}: ${lang} example ${i + 1} is valid code${r.status ? ` (${(r.stderr || '').split('\n')[0]})` : ''}`);
  }
}
const skill = readFileSync(join(root, 'skills/atelier-qa/SKILL.md'), 'utf8');
ok(['edge-cases.md', 'property-tests.md', 'abuse-cases.md'].every(f => skill.includes(`reference/${f}`)), 'SKILL.md tells the agent when to load the edge-case, property-test and abuse-case references');
const abuse = readFileSync(join(root, 'skills/atelier-qa/reference/abuse-cases.md'), 'utf8');
ok(Array.from({ length: 10 }, (_, i) => `A${String(i + 1).padStart(2, '0')} `).every(c => abuse.includes(`**${c}`)), 'abuse-cases.md covers all ten OWASP Top 10:2025 categories');
ok(/never production/i.test(abuse) && /never production/i.test(skill), 'both say abuse tests never run against production');

// CLI
const cli = join(root, 'skills/atelier-qa/scripts/plan-check.mjs');
writeFileSync(join(tmp, 'good.md'), plan([H, E, N]));
writeFileSync(join(tmp, 'thin.md'), plan([H]));
let r = spawnSync(process.execPath, [cli, join(tmp, 'good.md')], { encoding: 'utf8' });
ok(r.status === 0 && r.stdout.includes('1 happy, 1 edge, 1 negative'), `CLI passes a good plan (exit ${r.status})`);
r = spawnSync(process.execPath, [cli, join(tmp, 'good.md'), join(tmp, 'thin.md')], { encoding: 'utf8' });
ok(r.status === 1 && r.stdout.includes('needs at least 1 edge'), `CLI fails when any plan fails (exit ${r.status})`);
r = spawnSync(process.execPath, [cli, join(tmp, 'good.md'), '--tier', 'T9'], { encoding: 'utf8' });
ok(r.status === 2, `bad --tier exits 2 (exit ${r.status})`);
r = spawnSync(process.execPath, [cli, join(tmp, 'nope.md')], { encoding: 'utf8' });
ok(r.status === 2, `missing plan exits 2 (exit ${r.status})`);
r = spawnSync(process.execPath, [cli, join(tmp, 'good.md'), '--json'], { encoding: 'utf8' });
ok(JSON.parse(r.stdout)[0].pass === true, '--json prints the results');

// QA report: plan, check and bite result in one Markdown section for the PR and the reviewer.
{
  const proj2 = join(tmp, 'report');
  mkdirSync(join(proj2, 't'), { recursive: true });
  writeFileSync(join(proj2, 't/a.spec.ts'), "test('Q1 signs up', () => {});\ntest('Q3 asks for an email', () => {});\n");
  writeFileSync(join(proj2, 't/b.test.ts'), "it('Q2 accepts a long email', () => {});\n");
  const good = plan([H, E, N]);
  const biteOk = { score: 80, caught: 8, planted: 10, missed: [{ file: 'src/a.ts', line: 4, operator: 'shift boundary', before: 'if (n < 255)', after: 'if (n <= 255)' }] };
  const r1 = buildReport(good, { bite: biteOk, root: proj2 });
  ok(r1.ok && r1.text.startsWith(REPORT_MARK) && r1.text.includes('✅ plan and tests match; bite check: 8 of 10 planted bugs caught (80%, bar 70%).'), 'report: plan matches and the bite score clears the T2 bar');
  ok(r1.text.includes('| Q2 | 255-char email | edge | unit | `t/b.test.ts` |') && r1.text.includes('1 happy, 1 edge, 1 negative'), 'report lists every scenario with its test and the counts');
  ok(r1.text.includes('`src/a.ts:4` shift boundary: `if (n < 255)` → `if (n <= 255)`'), 'report lists each planted bug the tests missed');
  ok(r1.text.includes('**Not tested**') && r1.text.includes('Nothing left out.'), "report carries the plan's Not tested list");
  const r2 = buildReport(good, { root: proj2 });
  ok(!r2.ok && r2.text.includes('bite check: not run (T2 needs 70%)'), 'report: a T2 plan with no bite check is not ok, and says so');
  const r3 = buildReport(good, { bite: { ...biteOk, score: 50, caught: 5 }, root: proj2 });
  ok(!r3.ok && r3.text.startsWith(REPORT_MARK + '\n## QA: x (T2)\n\n❌'), 'report: a bite score under the bar is not ok');
  const r4 = buildReport(plan([H]).replace('Tier: T2', 'Tier: T1'), { root: proj2 });
  ok(r4.ok && !r4.text.includes('bite check'), 'report: T1 needs no bite check');
  const r5 = buildReport(good.replace('t/b.test.ts |', 't/missing.test.ts |'), { bite: biteOk, root: proj2 });
  ok(!r5.ok && r5.text.includes('**Plan check problems**') && r5.text.includes('does not exist'), 'report: plan problems are listed');
  const rc = join(root, 'skills/atelier-qa/scripts/qa-report.mjs');
  writeFileSync(join(proj2, 'plan.md'), good);
  writeFileSync(join(proj2, 'bite.json'), JSON.stringify(biteOk));
  let cr = spawnSync(process.execPath, [rc, 'plan.md', '--bite', 'bite.json'], { cwd: proj2, encoding: 'utf8' });
  ok(cr.status === 0 && readFileSync(join(proj2, 'plan-report.md'), 'utf8').includes('80%'), `CLI writes plan-report.md next to the plan (exit ${cr.status})`);
  writeFileSync(join(proj2, 'bad.json'), '{"x":1}');
  cr = spawnSync(process.execPath, [rc, 'plan.md', '--bite', 'bad.json'], { cwd: proj2, encoding: 'utf8' });
  ok(cr.status === 2, `CLI refuses a file that isn't bite-check output (exit ${cr.status})`);
  const lens = readFileSync(join(root, 'skills/atelier-review/reference/lenses/tests.md'), 'utf8');
  ok(lens.includes('.atelier/qa/*-report.md') && lens.includes('planted bug the tests missed'), "atelier-review's tests lens reads the QA report");
  const router = readFileSync(join(root, 'skills/atelier-router/SKILL.md'), 'utf8');
  ok(['| T1 |', '| T2 |', '| T3 |'].every(t => router.split('\n').find(l => l.startsWith(t))?.includes('atelier-qa')), 'atelier-router puts atelier-qa in the T1, T2 and T3 steps');
}

// The CI job atelier-init installs in projects.
{
  const tpl = readFileSync(join(root, 'skills/atelier-init/templates/atelier.yml'), 'utf8');
  const job = tpl.split(/^  qa:$/m)[1]?.split(/^  [a-z-]+:$/m)[0] ?? '';
  ok(job.length > 0, 'the atelier-init workflow has a qa job');
  ok(/if: \$\{\{ vars\.ATELIER_SKIP_QA != 'true' && needs\.tier\.outputs\.tier != 'T0' \}\}/.test(job), 'qa skips T0 and can be turned off with ATELIER_SKIP_QA');
  ok(job.includes('plan-check.mjs') && job.includes('--generated'), 'qa checks each changed plan against its tests');
  ok(job.includes('bite-check.mjs') && job.includes('--tier "$TIER"') && /env\.TIER == 'T2' \|\| env\.TIER == 'T3'/.test(job), 'qa runs the bite check at T2 and T3, with the tier bar');
  ok(job.includes('ATELIER_BITE_TEST_CMD') && job.includes('ATELIER_BITE_MAX') && job.includes('ATELIER_SKIP_BITE_CHECK'), 'the bite check takes a faster test command, a bug budget and an off switch');
  ok(job.includes('ATELIER_REQUIRE_QA_PLAN') && job.includes('needs a QA plan'), 'a T2 or T3 change without a plan fails, unless the project turns that off');
  ok(job.includes('qa-report.mjs') && job.includes('GITHUB_STEP_SUMMARY'), 'the QA report goes into the run summary');
  ok(job.includes('if [ "$code" = "2" ]'), 'nothing to plant bugs in (exit 2) is not a failure');
  const init = readFileSync(join(root, 'skills/atelier-init/SKILL.md'), 'utf8');
  ok(['.atelier/bite-check/', '.atelier/qa/*-report.md', '.atelier/qa/*-bite.json'].every(g => init.includes(g)), 'atelier-init ignores generated QA files');
  ok(init.includes('`qa`') && init.includes('ATELIER_BITE_TEST_CMD'), 'atelier-init names the qa job as required and documents its variables');
}

// Bite check: a throwaway git repository with a change and two test suites, one weak, one strong.
{
  const line = c => candidates('a.ts', c, new Set([1])).map(x => x.operator);
  ok(line('const m = new Map<string, number>();').length === 0, 'TypeScript generics are not mutated');
  ok(line('return <Button disabled={x}>Go</Button>;').length === 0, 'JSX tags are not mutated');
  ok(line('log("a < b && c")').length === 0, 'operators inside strings are not mutated');
  ok(line('// if (a === b) return;').length === 0 && line("import { a } from './a.js';").length === 0, 'comments and imports are skipped');
  ok(line('setTimeout(run, 500);').length === 0, 'numbers change only on lines that compare something');
  ok(['flip equality', 'shift boundary', 'swap and/or', 'off by one', 'negate condition'].every(o => line('if (a === 1 && b >= 2) go();').includes(o)), 'a guarded line gets every applicable operator');
  const many = candidates('a.js', 'if (a === 1 && b >= 2) x();\nif (c > 3) y();\nreturn d - e;', new Set([1, 2, 3]));
  const picked = pick(many, 3);
  ok(new Set(picked.map(c => c.line)).size === 3, 'with a small budget, each changed line gets a bug before any gets two');

  const repo = join(tmp, 'bite');
  mkdirSync(join(repo, 'src'), { recursive: true }); mkdirSync(join(repo, 'tests'), { recursive: true });
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: repo, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  writeFileSync(join(repo, 'src/price.mjs'), 'export function price(total) {\n  return total;\n}\n');
  writeFileSync(join(repo, 'tests/price.test.mjs'), "import { test } from 'node:test';\ntest('placeholder', () => {});\n");
  git('add', '.'); git('commit', '-q', '-m', 'base');
  const changed = [
    'export function price(total, code) {',
    "  if (total < 0) throw new Error('negative total');",
    "  if (code === 'SAVE10' && total >= 100) return total - 10;",
    '  return total;',
    '}',
  ].join('\n') + '\n';
  writeFileSync(join(repo, 'src/price.mjs'), changed);
  const weak = "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { price } from '../src/price.mjs';\ntest('Q1 full price', () => assert.equal(price(50), 50));\n";
  const strong = weak + [
    "test('Q2 discount at 100', () => assert.equal(price(100, 'SAVE10'), 90));",
    "test('Q3 no discount at 99', () => assert.equal(price(99, 'SAVE10'), 99));",
    "test('Q4 wrong code', () => assert.equal(price(200, 'SAVE20'), 200));",
    "test('Q5 negative', () => assert.throws(() => price(-1)));",
    "test('Q6 zero is fine', () => assert.equal(price(0), 0));",
    "test('Q7 no code at 150', () => assert.equal(price(150), 150));",
  ].join('\n') + '\n';
  const lines = changedLines('main', null, repo);
  ok(lines.size === 1 && [...lines.get('src/price.mjs')].join(',') === '1,2,3', `changed lines read from git, tests left out (${[...(lines.get('src/price.mjs') ?? [])].join(',')})`);

  const bc = join(root, 'skills/atelier-qa/scripts/bite-check.mjs');
  const runBite = (...a) => spawnSync(process.execPath, [bc, '--test', 'node --test tests/*.test.mjs', '--base', 'main', ...a], { cwd: repo, encoding: 'utf8' });
  writeFileSync(join(repo, 'tests/price.test.mjs'), weak);
  let r = runBite('--json', '--tier', 'T2');
  const w = JSON.parse(r.stdout || '{}');
  ok(r.status === 1 && w.score < 70 && w.missed.length > 0, `weak tests: ${w.caught}/${w.planted} caught (${w.score}%), below the T2 bar, exit ${r.status}`);
  ok(readFileSync(join(repo, 'src/price.mjs'), 'utf8') === changed && !readFileSync(join(repo, '.git/index'), 'latin1').includes('backup'), 'source restored byte for byte after the run');
  writeFileSync(join(repo, 'tests/price.test.mjs'), strong);
  r = runBite('--json', '--tier', 'T3');
  const st = JSON.parse(r.stdout || '{}');
  ok(r.status === 0 && st.score >= 85, `strong tests: ${st.caught}/${st.planted} caught (${st.score}%), meets the T3 bar, exit ${r.status}${st.missed?.length ? `; missed ${st.missed.map(m => m.after).join(' | ')}` : ''}`);
  r = runBite();
  ok(r.stdout.includes('Caught ') && r.stdout.includes('PASS'), 'plain output lists each bug and the score');

  writeFileSync(join(repo, 'tests/price.test.mjs'), weak.replace('price(50), 50', 'price(50), 51'));
  r = runBite();
  ok(r.status === 2 && r.stderr.includes("don't pass before"), `tests already failing: exit 2 (exit ${r.status})`);
  writeFileSync(join(repo, 'tests/price.test.mjs'), strong);
  r = runBite('--files', 'tests/price.test.mjs');
  ok(r.status === 2 && r.stderr.includes('No changed source lines'), `only test files changed: exit 2 (exit ${r.status})`);

  // Killed mid-run: the planted bug must not stay in the source.
  const slow = spawn(process.execPath, [bc, '--test', 'sleep 3; node --test tests/*.test.mjs', '--base', 'main'], { cwd: repo, stdio: 'ignore' });
  const closed = new Promise(res => slow.on('close', res));
  await new Promise(res => setTimeout(res, 4500)); // past the baseline run, into the first planted bug
  const during = readFileSync(join(repo, 'src/price.mjs'), 'utf8');
  slow.kill('SIGTERM');
  const code = await closed;
  ok(during !== changed, 'a bug was planted while the tests ran (the kill lands mid-run)');
  ok(readFileSync(join(repo, 'src/price.mjs'), 'utf8') === changed && code === 130, `after SIGTERM the source is restored and the exit is 130 (exit ${code})`);
  let backupLeft = true; try { readFileSync(join(repo, '.atelier/bite-check/backup/src/price.mjs')); } catch { backupLeft = false; }
  ok(!backupLeft, 'the backup copy is removed after restoring');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
