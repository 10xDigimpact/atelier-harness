#!/usr/bin/env node
// Runs atelier-scope-guard against tests/scope-guard/cases.json, then checks the CLI's --pr-body mode.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parsePlan, check } from '../skills/atelier-scope-guard/scripts/scope-guard.mjs';

const root = new URL('..', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(root + 'tests/scope-guard/cases.json', 'utf8'));
let fail = 0;
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

for (const c of cases) {
  const plan = parsePlan(c.plan);
  let ok;
  if ('expectPlanFound' in c) ok = plan.found === c.expectPlanFound;
  else ok = plan.found && same(check(c.files, plan).unexplained, c.expectUnexplained);
  if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} ${c.name}${ok ? '' : '  got: ' + JSON.stringify(plan.found ? check(c.files, plan) : plan)}`);
}

// CLI: --pr-body reads the plan from a GitHub event file; exit 1 on an unexplained file.
const dir = mkdtempSync(join(tmpdir(), 'scope-'));
const event = join(dir, 'event.json');
writeFileSync(event, JSON.stringify({ pull_request: { body: '## Planned files\n- `src/a.ts`\n' } }));
const run = files => {
  try { execFileSync('node', [root + 'skills/atelier-scope-guard/scripts/scope-guard.mjs', '--pr-body', '--files', files], { env: { ...process.env, GITHUB_EVENT_PATH: event }, stdio: 'pipe' }); return 0; }
  catch (e) { return e.status; }
};
for (const [name, files, expect] of [['CLI in scope exits 0', 'src/a.ts', 0], ['CLI out of scope exits 1', 'src/a.ts,src/b.ts', 1]]) {
  const code = run(files); const ok = code === expect; if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} ${name} (exit ${code})`);
}
const noPlan = join(dir, 'empty.json');
writeFileSync(noPlan, JSON.stringify({ pull_request: { body: 'no plan here' } }));
let code; try { execFileSync('node', [root + 'skills/atelier-scope-guard/scripts/scope-guard.mjs', '--pr-body', '--require-plan', '--files', 'src/a.ts'], { env: { ...process.env, GITHUB_EVENT_PATH: noPlan }, stdio: 'pipe' }); code = 0; } catch (e) { code = e.status; }
if (code !== 1) fail++;
console.log(`${code === 1 ? '✓' : '✗'} CLI --require-plan with no plan exits 1 (exit ${code})`);

const total = cases.length + 3;
console.log(`\n${total - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
