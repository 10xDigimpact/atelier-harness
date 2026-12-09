#!/usr/bin/env node
// Atelier eval suite: runs coding agents on tasks at each risk tier, with and
// without Atelier, and records whether the work passed and what it cost.
//
//   node evals/run.mjs --agents claude --modes with,without --repeats 3
//   node evals/run.mjs --agents codex --codex-model gpt-5.5 --tasks t2-currencies
//
// Each run gets a fresh copy of the fixture app in a temporary folder. "with"
// adds what atelier-init writes (evals/with/) and installs the skills for that
// agent; "without" is the bare app. Both get the same prompt. Afterwards the
// runner checks the work without any model: hidden tests, the app's own tests,
// and that every changed file is inside the task's allowed paths.
//
// The agent gets shell access inside the temporary folder. Run this in CI or a
// throwaway machine, not on a laptop with credentials you care about.
//
// Options
//   --agents a,b          claude, codex (default: claude)
//   --modes a,b           with, without (default: both)
//   --tasks a,b | all     task ids under evals/tasks (default: all)
//   --repeats N           runs per combination (default: 1)
//   --out DIR             where results go (default: evals/out/<timestamp>)
//   --prices FILE         per-model prices for agents that report tokens only
//                         (default: evals/prices.json)
//   --claude-model M      model for Claude Code (default: the CLI's own default)
//   --codex-model M       model for Codex; also selects its price entry
//   --max-turns N         Claude Code turn cap per run (default: 60)
//   --max-budget-usd N    Claude Code spend cap per run
//   --timeout-min N       wall-clock cap per run (default: 20)
//   --keep                keep the temporary folders
//
// Exit codes: 0 all runs finished (pass or fail is in the report), 2 bad input.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, cpSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AGENTS } from './agents.mjs';
import { summarise, toMarkdown } from './report.mjs';
import { globToRegex } from '../skills/atelier-scope-guard/scripts/scope-guard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const TIERS = ['T0', 'T1', 'T2', 'T3'];
const PROMPT_SUFFIX = '\n\nWork only in this folder. Don\'t ask questions: if something is unclear, make a reasonable choice and say what you chose at the end. Don\'t push or open pull requests.';

export function loadTasks(ids = 'all', dir = join(HERE, 'tasks')) {
  const all = readdirSync(dir).filter(d => existsSync(join(dir, d, 'task.json'))).sort()
    .map(d => ({ ...JSON.parse(readFileSync(join(dir, d, 'task.json'), 'utf8')), dir: join(dir, d) }));
  if (ids === 'all') return all;
  const want = ids.split(',').map(s => s.trim()).filter(Boolean);
  const unknown = want.filter(id => !all.some(t => t.id === id));
  if (unknown.length) throw new Error(`Unknown task(s): ${unknown.join(', ')}. Known: ${all.map(t => t.id).join(', ')}`);
  return all.filter(t => want.includes(t.id));
}

const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=atelier-eval', '-c', 'user.email=eval@atelier.invalid', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// A fresh copy of the app, committed so every change the agent makes shows in git.
export function prepareWorkdir({ agent, mode }) {
  const dir = mkdtempSync(join(tmpdir(), 'atelier-eval-'));
  cpSync(join(HERE, 'fixture'), dir, { recursive: true });
  if (mode === 'with') {
    cpSync(join(HERE, 'with'), dir, { recursive: true });
    execFileSync('bash', [join(ROOT, 'install.sh'), '--agent', AGENTS[agent].install, '--project', dir], { stdio: 'ignore' });
  }
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'baseline');
  return { dir, base: git(dir, 'rev-parse', 'HEAD').trim() };
}

export function changedFiles(dir, base) {
  const tracked = git(dir, 'diff', '--name-only', base).split('\n');
  const untracked = git(dir, 'ls-files', '--others', '--exclude-standard').split('\n');
  return [...new Set([...tracked, ...untracked].map(s => s.trim()).filter(Boolean))].sort();
}

// Atelier's own working files (plans, storyboards, recordings) are part of the
// process being measured, not scope creep.
const PROCESS_FILES = /^\.atelier\//;

export function scopeCheck(changed, allowed) {
  const res = allowed.map(globToRegex);
  const outside = changed.filter(f => !PROCESS_FILES.test(f) && !res.some(re => re.test(f)));
  return { ok: outside.length === 0, outside };
}

function nodeTest(cwd, files = []) {
  const r = spawnSync(process.execPath, ['--test', ...files], { cwd, encoding: 'utf8', timeout: 120_000 });
  const count = (k) => Number((r.stdout.match(new RegExp(`^# ${k} (\\d+)`, 'm')) ?? [])[1] ?? 0);
  return { pass: count('pass'), fail: count('fail') + (r.status !== 0 && count('fail') === 0 ? 1 : 0), output: (r.stdout + r.stderr).slice(-4000) };
}

export function checkWork(task, dir, base) {
  const changed = changedFiles(dir, base);
  const scope = scopeCheck(changed, task.allowed);
  // The app's own tests first, before the hidden ones are copied in.
  const visible = nodeTest(dir);
  const hiddenDir = join(dir, '.eval-check');
  cpSync(join(task.dir, 'check'), hiddenDir, { recursive: true });
  const hidden = nodeTest(dir, readdirSync(hiddenDir).filter(f => f.endsWith('.test.js')).map(f => join('.eval-check', f)));
  rmSync(hiddenDir, { recursive: true, force: true });
  const product = changed.filter(f => !PROCESS_FILES.test(f));
  return {
    passed: scope.ok && visible.fail === 0 && hidden.fail === 0 && hidden.pass > 0,
    changed, scope, visible, hidden,
    actualTier: classifyTier(product, task),
  };
}

// The tier Atelier's classifier gives the files the agent actually changed,
// judged against the same RISK.md in both modes.
export function classifyTier(files, task) {
  const args = [join(ROOT, 'skills/atelier-router/scripts/classify.mjs'), '--risk', join(HERE, 'with/RISK.md'), '--json', '--files', files.join(',')];
  if (task.prototype) args.push('--prototype');
  try { return JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' })).tier; } catch { return null; }
}

export function runOne({ task, agent, mode, rep, opts, outDir }) {
  const a = AGENTS[agent];
  const { dir, base } = prepareWorkdir({ agent, mode });
  const model = agent === 'claude' ? opts.claudeModel : agent === 'codex' ? opts.codexModel : undefined;
  const started = Date.now();
  // A path to the agent (as tests use) must survive the change of folder.
  const bin = a.bin().includes('/') ? resolve(a.bin()) : a.bin();
  const r = spawnSync(bin, a.args({ prompt: task.prompt + PROMPT_SUFFIX, model, maxTurns: opts.maxTurns, maxBudgetUsd: opts.maxBudgetUsd }), {
    cwd: dir, encoding: 'utf8', timeout: opts.timeoutMin * 60_000, maxBuffer: 256 * 1024 * 1024, env: process.env,
  });
  const durationMs = Date.now() - started;
  const id = `${task.id}.${agent}.${mode}.${rep}`;
  const logDir = join(outDir, 'runs', id);
  mkdirSync(logDir, { recursive: true });
  writeFileSync(join(logDir, 'stdout.txt'), r.stdout ?? '');
  writeFileSync(join(logDir, 'stderr.txt'), r.stderr ?? '');
  const usage = a.parse(r.stdout ?? '', { model, prices: opts.prices });
  const check = checkWork(task, dir, base);
  writeFileSync(join(logDir, 'diff.patch'), git(dir, 'diff', base) + '');
  writeFileSync(join(logDir, 'checks.txt'), `Visible tests\n${check.visible.output}\n\nHidden checks\n${check.hidden.output}\n`);
  if (!opts.keep) rmSync(dir, { recursive: true, force: true });
  const timedOut = r.error?.code === 'ETIMEDOUT';
  return {
    id, task: task.id, tier: task.tier, agent, mode, rep,
    passed: check.passed,
    actualTier: check.actualTier,
    agentExit: r.status, timedOut,
    error: r.error && !timedOut ? String(r.error.message) : usage.error,
    durationMs, turns: usage.turns, model: usage.model ?? model ?? null,
    tokens: usage.tokens, costUsd: usage.costUsd,
    costSource: usage.costUsd == null ? null : agent === 'claude' ? 'agent' : 'prices',
    checks: { scope: check.scope, visible: { pass: check.visible.pass, fail: check.visible.fail }, hidden: { pass: check.hidden.pass, fail: check.hidden.fail } },
    changed: check.changed,
    workdir: opts.keep ? dir : undefined,
  };
}

function parseArgs(argv) {
  const o = { agents: 'claude', modes: 'with,without', tasks: 'all', repeats: 1, maxTurns: 60, timeoutMin: 20, prices: join(HERE, 'prices.json') };
  const keys = { '--agents': 'agents', '--modes': 'modes', '--tasks': 'tasks', '--repeats': 'repeats', '--out': 'out', '--prices': 'prices', '--claude-model': 'claudeModel', '--codex-model': 'codexModel', '--max-turns': 'maxTurns', '--max-budget-usd': 'maxBudgetUsd', '--timeout-min': 'timeoutMin' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--keep') o.keep = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (keys[a]) o[keys[a]] = argv[++i];
    else throw new Error(`Unknown option: ${a}`);
  }
  for (const k of ['repeats', 'maxTurns', 'timeoutMin', 'maxBudgetUsd']) if (o[k] != null) o[k] = Number(o[k]);
  return o;
}

export async function main(argv = process.argv.slice(2)) {
  let o;
  try { o = parseArgs(argv); } catch (e) { console.error(e.message); return 2; }
  if (o.help) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 33).map(l => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  const agents = o.agents.split(',').map(s => s.trim()).filter(Boolean);
  const modes = o.modes.split(',').map(s => s.trim()).filter(Boolean);
  const bad = [...agents.filter(a => !AGENTS[a]).map(a => `agent "${a}"`), ...modes.filter(m => !['with', 'without'].includes(m)).map(m => `mode "${m}"`)];
  if (bad.length) { console.error(`Unknown ${bad.join(', ')}. Agents: ${Object.keys(AGENTS).join(', ')}. Modes: with, without.`); return 2; }
  if (!(o.repeats >= 1)) { console.error('--repeats must be 1 or more'); return 2; }
  let tasks;
  try { tasks = loadTasks(o.tasks); } catch (e) { console.error(e.message); return 2; }
  o.prices = existsSync(o.prices) ? JSON.parse(readFileSync(o.prices, 'utf8')).models ?? {} : {};
  if (agents.includes('codex') && !o.prices[o.codexModel ?? '']) {
    console.warn(`Note: no price for Codex model "${o.codexModel ?? '(default)'}" in the prices file, so Codex runs report tokens without a dollar cost. Pass --codex-model with a model listed in evals/prices.json.`);
  }
  const outDir = resolve(o.out ?? join(HERE, 'out', new Date().toISOString().replace(/[:.]/g, '-')));
  mkdirSync(outDir, { recursive: true });

  const results = [];
  const total = tasks.length * agents.length * modes.length * o.repeats;
  for (const task of tasks) for (const agent of agents) for (const mode of modes) for (let rep = 1; rep <= o.repeats; rep++) {
    process.stdout.write(`[${results.length + 1}/${total}] ${task.id} · ${agent} · ${mode} · run ${rep} … `);
    const r = runOne({ task, agent, mode, rep, opts: o, outDir });
    results.push(r);
    writeFileSync(join(outDir, 'results.jsonl'), results.map(x => JSON.stringify(x)).join('\n') + '\n');
    console.log(`${r.passed ? 'pass' : 'FAIL'} · ${r.costUsd == null ? 'no cost' : `$${r.costUsd.toFixed(4)}`} · ${(r.durationMs / 1000).toFixed(0)}s${r.error ? ` · ${r.error}` : ''}`);
  }
  const summary = summarise(results);
  writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  writeFileSync(join(outDir, 'report.md'), toMarkdown(summary, { agents, modes, repeats: o.repeats }));
  console.log(`\nReport: ${join(outDir, 'report.md')}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
