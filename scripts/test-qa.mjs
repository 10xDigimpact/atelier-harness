#!/usr/bin/env node
// Tests for atelier-qa's scripts. No browser and no network.

import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parsePlan, checkPlan } from '../skills/atelier-qa/scripts/plan-check.mjs';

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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
