#!/usr/bin/env node
// A stand-in for `claude` and `codex` in the eval self-test. It finds the task
// by its prompt, does what FAKE_AGENT says, and prints usage in the real
// agent's format, so the runner is tested without API keys.
//
//   FAKE_AGENT=solve    apply the task's reference solution (the default)
//   FAKE_AGENT=nothing  change nothing
//   FAKE_AGENT=stray    solve, then also edit a file outside the task's scope
//   FAKE_AGENT=break    write code that fails the checks
//   FAKE_AGENT=error    report an error and exit 1
import { readFileSync, readdirSync, cpSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TASKS = join(dirname(fileURLToPath(import.meta.url)), '../../evals/tasks');
const argv = process.argv.slice(2);
const isCodex = argv[0] === 'exec';
const prompt = isCodex ? argv.at(-1) : argv[argv.indexOf('-p') + 1];
const task = readdirSync(TASKS).map(d => ({ d, t: JSON.parse(readFileSync(join(TASKS, d, 'task.json'), 'utf8')) })).find(({ t }) => prompt.startsWith(t.prompt));
const mode = process.env.FAKE_AGENT ?? 'solve';
const withAtelier = existsSync('AGENTS.md');

if (!task) { console.error('fake-agent: no task matches the prompt'); process.exit(3); }
if (mode === 'solve' || mode === 'stray') cpSync(join(TASKS, task.d, 'solution'), '.', { recursive: true });
if (mode === 'stray') writeFileSync('notes.txt', 'unrelated\n');
if (mode === 'break') {
  for (const f of ['src/format/money.js', 'src/billing/invoice.js', 'public/styles.css']) writeFileSync(f, 'this is not valid {\n');
}
if (withAtelier) { mkdirSync('.atelier', { recursive: true }); writeFileSync('.atelier/plan.md', '# Plan\n\n## Planned files\n'); }

// With Atelier the stand-in "spends" more, so the report's ratios are testable.
const scale = withAtelier ? 2 : 1;
if (isCodex) {
  const lines = [{ type: 'thread.started', thread_id: 'fake' }, { type: 'turn.started' }];
  if (mode === 'error') lines.push({ type: 'turn.failed', error: { message: 'fake failure' } });
  else lines.push({ type: 'turn.completed', usage: { input_tokens: 20000 * scale, cached_input_tokens: 15000 * scale, output_tokens: 1000 * scale, reasoning_output_tokens: 200 } });
  console.log(lines.map(l => JSON.stringify(l)).join('\n'));
} else {
  console.log(JSON.stringify({
    type: 'result', subtype: mode === 'error' ? 'error_during_execution' : 'success', is_error: mode === 'error',
    result: mode === 'error' ? 'fake failure' : 'done', num_turns: 4 * scale, duration_ms: 1000, session_id: 'fake',
    total_cost_usd: 0.05 * scale,
    usage: { input_tokens: 100 * scale, cache_creation_input_tokens: 900 * scale, cache_read_input_tokens: 9000 * scale, output_tokens: 500 * scale },
    modelUsage: { 'fake-model': {} },
  }));
}
process.exit(mode === 'error' ? 1 : 0);
