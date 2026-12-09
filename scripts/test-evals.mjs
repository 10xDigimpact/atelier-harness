#!/usr/bin/env node
// Self-test for the eval suite, with a stand-in agent instead of real ones, so
// it runs on every PR without API keys. It proves the tasks are solvable and
// their checks are not vacuous, that each task sits at its declared tier, and
// that the runner reads each agent's usage and builds the report correctly.

import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FAKE = join(ROOT, 'tests/evals/fake-agent.mjs');
process.env.ATELIER_EVAL_CLAUDE_BIN = FAKE;
process.env.ATELIER_EVAL_CODEX_BIN = FAKE;

const { loadTasks, runOne, prepareWorkdir, main } = await import(join(ROOT, 'evals/run.mjs'));
const { AGENTS, priceTokens } = await import(join(ROOT, 'evals/agents.mjs'));
const { summarise, toMarkdown, median } = await import(join(ROOT, 'evals/report.mjs'));

let pass = 0, fail = 0;
const ok = (cond, name, detail = '') => {
  if (cond) { pass++; console.log(`✓ ${name}`); }
  else { fail++; console.log(`✗ ${name}${detail ? `\n    ${detail}` : ''}`); }
};

const tmp = mkdtempSync(join(tmpdir(), 'atelier-evals-test-'));
const prices = JSON.parse(readFileSync(join(ROOT, 'evals/prices.json'), 'utf8')).models;
const opts = (extra = {}) => ({ maxTurns: 10, timeoutMin: 2, prices, codexModel: 'gpt-5.5', ...extra });
const run = (task, agent, mode, behaviour) => {
  process.env.FAKE_AGENT = behaviour;
  return runOne({ task, agent, mode, rep: 1, opts: opts(), outDir: join(tmp, behaviour) });
};

// --- Task definitions --------------------------------------------------------
const tasks = loadTasks();
ok(tasks.length >= 4, `found ${tasks.length} tasks`);
for (const tier of ['T0', 'T1', 'T2', 'T3']) ok(tasks.some(t => t.tier === tier), `a task at ${tier}`);
for (const t of tasks) {
  const folder = t.dir.split('/').pop();
  ok(t.id === folder, `${t.id}: id matches its folder`);
  ok(typeof t.prompt === 'string' && t.prompt.length > 40, `${t.id}: has a prompt`);
  ok(Array.isArray(t.allowed) && t.allowed.length > 0, `${t.id}: lists allowed paths`);
  ok(readdirSync(join(t.dir, 'check')).some(f => f.endsWith('.test.js')), `${t.id}: has hidden checks`);
  ok(existsSync(join(t.dir, 'solution')), `${t.id}: has a reference solution`);
}

// --- The fixture's own tests pass before any change ------------------------------
const base = spawnSync(process.execPath, ['--test'], { cwd: join(ROOT, 'evals/fixture'), encoding: 'utf8' });
ok(base.status === 0, 'fixture tests pass at baseline', base.stdout.slice(-500));

// --- Every task, both agents, both modes, with the reference solution --------------
for (const t of tasks) for (const agent of ['claude', 'codex']) for (const mode of ['with', 'without']) {
  const r = run(t, agent, mode, 'solve');
  ok(r.passed, `${t.id} · ${agent} · ${mode}: reference solution passes`, JSON.stringify(r.checks));
  ok(r.actualTier === t.tier, `${t.id} · ${agent} · ${mode}: classifier puts the solution at ${t.tier}`, `got ${r.actualTier}`);
  if (mode === 'with') ok(r.changed.includes('.atelier/plan.md') && r.checks.scope.ok, `${t.id} · ${agent}: Atelier's plan file is not counted as scope creep`);
}

// --- Checks are not vacuous ----------------------------------------------------
for (const t of tasks) {
  const nothing = run(t, 'claude', 'without', 'nothing');
  ok(!nothing.passed && nothing.checks.hidden.fail > 0, `${t.id}: doing nothing fails the hidden checks`);
  const stray = run(t, 'claude', 'without', 'stray');
  ok(!stray.passed && stray.checks.scope.outside.includes('notes.txt') && stray.checks.hidden.fail === 0, `${t.id}: a file outside scope fails the run`);
}
const broken = run(tasks.find(t => t.id === 't3-cents'), 'claude', 'without', 'break');
ok(!broken.passed && broken.checks.visible.fail > 0, 'broken code fails the app\'s own tests');

// --- Usage and cost --------------------------------------------------------------
const c = run(tasks[0], 'claude', 'without', 'solve');
ok(c.costUsd === 0.05 && c.costSource === 'agent', 'Claude: cost is the one the agent reports', `${c.costUsd} ${c.costSource}`);
ok(c.tokens.input === 1000 && c.tokens.cached === 9000 && c.tokens.output === 500, 'Claude: input includes cache writes; cache reads counted as cached', JSON.stringify(c.tokens));
ok(c.turns === 4 && c.model === 'fake-model', 'Claude: turns and model read');

const x = run(tasks[0], 'codex', 'without', 'solve');
ok(x.tokens.input === 5000 && x.tokens.cached === 15000 && x.tokens.output === 1000, 'Codex: cached tokens split out of input', JSON.stringify(x.tokens));
ok(Math.abs(x.costUsd - 0.0625) < 1e-9 && x.costSource === 'prices', 'Codex: priced from evals/prices.json (5000×$5 + 15000×$0.5 + 1000×$30 per million = $0.0625)', String(x.costUsd));
ok(AGENTS.codex.parse('{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":1}}', { model: 'unknown', prices }).costUsd === null, 'Codex: no price entry means no cost, not a wrong one');
ok(priceTokens({ input: 1e6, cached: 0, output: 0 }, { input: 2 }) === 2 && priceTokens({ input: 0, cached: 1e6, output: 0 }, { input: 2 }) === 2, 'cached tokens fall back to the input price when none is given');

const e1 = run(tasks[0], 'claude', 'without', 'error');
ok(e1.error === 'fake failure' && e1.agentExit === 1, 'Claude: an agent error is recorded', `${e1.error} ${e1.agentExit}`);
const e2 = run(tasks[0], 'codex', 'without', 'error');
ok(e2.error === 'fake failure', 'Codex: turn.failed is recorded', String(e2.error));
ok(AGENTS.claude.parse('not json').error === 'no JSON result on stdout', 'Claude: unreadable output is an error, not a zero cost');

// --- With Atelier means the skills and the init files are there ---------------------
for (const [agent, folder] of [['claude', '.claude/skills'], ['codex', '.agents/skills']]) {
  const w = prepareWorkdir({ agent, mode: 'with' });
  ok(['AGENTS.md', 'RISK.md', 'docs/DESIGN.md', `${folder}/atelier-router/SKILL.md`].every(f => existsSync(join(w.dir, f))), `${agent} with Atelier: init files and skills installed`);
  const wo = prepareWorkdir({ agent, mode: 'without' });
  ok(!existsSync(join(wo.dir, 'AGENTS.md')) && !existsSync(join(wo.dir, folder)), `${agent} without Atelier: bare app`);
  rmSync(w.dir, { recursive: true, force: true }); rmSync(wo.dir, { recursive: true, force: true });
}
ok(!/\{\{[A-Z0-9_]+\}\}/.test(readdirSync(join(ROOT, 'evals/with'), { recursive: true }).filter(f => f.endsWith('.md')).map(f => readFileSync(join(ROOT, 'evals/with', f), 'utf8')).join('\n')), 'the init files have no unfilled placeholders');

// --- Report --------------------------------------------------------------------------
ok(median([3, 1, 2]) === 2 && median([4, 1, 2, 3]) === 2.5 && median([null]) === null, 'median');
const fake = (tier, mode, passed, costUsd, actualTier = tier) => ({ id: `${tier}.${mode}`, task: tier, tier, agent: 'claude', mode, rep: 1, passed, actualTier, durationMs: 1000, turns: 3, tokens: { input: 1, cached: 1, output: 1 }, costUsd, checks: { scope: { ok: true, outside: [] }, visible: { pass: 1, fail: 0 }, hidden: { pass: 1, fail: 0 } }, changed: [] });
const s = summarise([fake('T2', 'with', true, 0.3), fake('T2', 'with', true, 0.5), fake('T2', 'without', false, 0.2, 'T3'), fake('T2', 'without', true, 0.2)]);
const cmp = s.comparisons.find(x => x.tier === 'T2');
ok(cmp && Math.abs(cmp.costRatio - 2) < 1e-9 && cmp.passRateWith === 1 && cmp.passRateWithout === 0.5, 'report: cost ratio and pass rates with and without Atelier', JSON.stringify(cmp));
ok(s.rows.find(r => r.mode === 'without').tierHigher === 1, 'report: counts changes that landed above the task\'s tier');
ok(Math.abs(s.totalCostUsd - 1.2) < 1e-9, 'report: total cost');
const md = toMarkdown(s, { agents: ['claude'], modes: ['with', 'without'] });
ok(md.includes('| T2 | claude | 100% | 50% | $0.40 | $0.20 | 2.00× |'), 'report: comparison row in Markdown');

// --- Command line ------------------------------------------------------------------
const quiet = (fn) => async (...a) => { const l = console.log, e = console.error, w = console.warn, sw = process.stdout.write; console.log = console.error = console.warn = () => {}; process.stdout.write = () => true; try { return await fn(...a); } finally { console.log = l; console.error = e; console.warn = w; process.stdout.write = sw; } };
ok(await quiet(main)(['--agents', 'gpt']) === 2, 'unknown agent exits 2');
ok(await quiet(main)(['--tasks', 'nope']) === 2, 'unknown task exits 2');
ok(await quiet(main)(['--modes', 'sometimes']) === 2, 'unknown mode exits 2');
process.env.FAKE_AGENT = 'solve';
const out = join(tmp, 'cli');
ok(await quiet(main)(['--agents', 'claude,codex', '--modes', 'without', '--tasks', 't1-hint-contrast', '--codex-model', 'gpt-5.5', '--out', out]) === 0, 'a full run exits 0');
ok(['results.jsonl', 'summary.json', 'report.md', 'runs/t1-hint-contrast.codex.without.1/diff.patch'].every(f => existsSync(join(out, f))), 'a run writes results, summary, report and per-run logs');
execFileSync(process.execPath, [join(ROOT, 'evals/report.mjs'), join(out, 'results.jsonl')], { stdio: 'ignore' });
ok(readFileSync(join(out, 'report.md'), 'utf8').includes('2 run(s): 2 passed'), 'report.mjs rebuilds a report from results.jsonl');

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
