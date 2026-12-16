#!/usr/bin/env node
// atelier-qa bite check: do the tests catch bugs in the lines this change touched?
//
// Plants one small bug at a time (a flipped comparison, && for ||, a negated
// condition, an off-by-one, true for false) in the changed lines of source files,
// runs the project's test command, and counts how many planted bugs the tests catch.
// A bug the tests miss is a gap: write a test that fails on it. This is the idea behind
// Meta's mutation-guided test generation, at the scale of one pull request:
// https://engineering.fb.com/2025/02/05/security/revolutionizing-software-testing-llm-powered-bug-catchers-meta-ach/
//
// Every file is restored after each run, and on Ctrl-C or a kill signal. A copy of each
// original is kept in .atelier/bite-check/backup until the run ends.
//
//   node bite-check.mjs --test "npm test" --base origin/main --tier T2
//   node bite-check.mjs --test "npm run test:unit" --files src/price.ts,src/dates.ts --min 80
//
// Options:
//   --test CMD      the project's test command (required); exit 0 means the tests passed
//   --base REF      compare with this git ref to find changed lines (default origin/main)
//   --files A,B     only these source files (default: every changed source file)
//   --tier T2|T3    sets --min: 70 for T2, 85 for T3
//   --min N         percent of planted bugs that must be caught (default 0: report only)
//   --max N         most bugs to plant (default 25), spread across the changed lines
//   --timeout S     seconds per test run (default 300); a run that times out counts as caught
//   --json          print the result as JSON
//
// Exit codes: 0 at or above --min, 1 below it, 2 could not run (no changes, tests already failing).

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, copyFileSync, realpathSync } from 'node:fs';
import { join, extname, dirname, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const BARS = { T2: 70, T3: 85 };
const SOURCE = /\.(m?[jt]sx?|cjs|cts|mts|py|rb|go|java|kt|cs|php|swift|rs)$/i;
const TESTISH = /(^|\/)(tests?|__tests__|spec|e2e|fixtures?)\/|\.(test|spec)\.[a-z]+$|_test\.(py|go)$|(^|\/)test_[^/]+\.py$/i;
const SKIP_LINE = /^\s*(\/\/|#|\*|\/\*|import\b|from\s+\S+\s+import\b|export\s+\{|require\(|package\b|using\b)/;

// Each operator: a name, a pattern on the line (strings blanked), and its replacement.
// Comparisons must have spaces around them, so TypeScript generics and JSX tags are left
// alone; numbers change only on lines that compare something.
export const OPERATORS = [
  { name: 'flip equality', re: /(?<=\s)(===|!==|==|!=)(?=\s)/g, to: m => ({ '===': '!==', '!==': '===', '==': '!=', '!=': '==' })[m] },
  { name: 'shift boundary', re: /(?<=\s)(<=|>=|<|>)(?=\s)/g, to: m => ({ '<=': '<', '>=': '>', '<': '<=', '>': '>=' })[m] },
  { name: 'swap and/or', re: /(?<=\s)(&&|\|\||and|or)(?=\s)/g, to: m => ({ '&&': '||', '||': '&&', and: 'or', or: 'and' })[m] },
  { name: 'flip boolean', re: /\b(true|false|True|False)\b/g, to: m => ({ true: 'false', false: 'true', True: 'False', False: 'True' })[m] },
  { name: 'off by one', re: /(?<![\w.$])\d+(?![\w.])/g, to: m => String(Number(m) + 1), when: code => /\s(<=|>=|<|>|===|==|!==|!=)\s/.test(code) },
  { name: 'plus for minus', re: /(?<=[\w)\]]\s)([+-])(?=\s)/g, to: m => (m === '+' ? '-' : '+') },
];

// "if (cond)" and "while (cond)" become "if (!(cond))": the whole condition, found by
// matching parentheses rather than a pattern.
function negations(line, code) {
  const out = [];
  for (const m of code.matchAll(/\b(if|while)\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    let depth = 0, close = -1;
    for (let i = open; i < code.length; i++) {
      if (code[i] === '(') depth++;
      else if (code[i] === ')' && --depth === 0) { close = i; break; }
    }
    if (close < 0) continue;
    out.push(line.slice(0, open + 1) + '!(' + line.slice(open + 1, close) + ')' + line.slice(close));
  }
  return out;
}

export function changedLines(base, files = null, cwd = '.') {
  let diff;
  try { diff = execFileSync('git', ['diff', '-U0', '--no-color', base, '--', ...(files ?? [])], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { throw new Error(`git diff against ${base} failed: ${String(e.stderr || e.message).split('\n')[0]}`); }
  const out = new Map();
  let file = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); if (file === '/dev/null') file = null; continue; }
    const h = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (h && file) {
      const start = Number(h[1]), count = h[2] === undefined ? 1 : Number(h[2]);
      if (!out.has(file)) out.set(file, new Set());
      for (let i = 0; i < count; i++) out.get(file).add(start + i);
    }
  }
  for (const f of [...out.keys()]) if (!SOURCE.test(f) || TESTISH.test(f)) out.delete(f);
  return out;
}

// Every possible single-point mutation on the given lines of one file's text.
export function candidates(file, text, lines) {
  const src = text.split('\n');
  const list = [];
  const add = (n, operator, line, mutated) => {
    if (mutated === line) return;
    list.push({ file, line: n, operator, before: line.trim(), after: mutated.trim(), apply: t => { const l = t.split('\n'); l[n - 1] = mutated; return l.join('\n'); } });
  };
  for (const n of [...lines].sort((a, b) => a - b)) {
    const line = src[n - 1];
    if (line === undefined || !line.trim() || SKIP_LINE.test(line)) continue;
    const code = stripStrings(line);
    for (const op of OPERATORS) {
      if (op.when && !op.when(code)) continue;
      for (const m of code.matchAll(op.re)) {
        const original = line.slice(m.index, m.index + m[0].length);
        const replacement = op.to(original);
        if (replacement !== undefined) add(n, op.name, line, line.slice(0, m.index) + replacement + line.slice(m.index + m[0].length));
      }
    }
    for (const mutated of negations(line, code)) add(n, 'negate condition', line, mutated);
  }
  return list;
}

// Blank out string literals so operators inside them aren't mutated (keeps positions).
function stripStrings(line) {
  return line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, s => s[0] + ' '.repeat(s.length - 2) + s[0]).replace(/\/\/.*$|#(?!\[).*$/, s => ' '.repeat(s.length));
}

// Up to max mutants, spread so each changed line gets one before any gets two.
export function pick(all, max) {
  const byLine = new Map();
  for (const c of all) { const k = `${c.file}:${c.line}`; if (!byLine.has(k)) byLine.set(k, []); byLine.get(k).push(c); }
  const queues = [...byLine.values()];
  const out = [];
  for (let round = 0; out.length < max && queues.some(q => q.length > round); round++)
    for (const q of queues) if (q[round] && out.length < max) out.push(q[round]);
  return out;
}

// Runs the test command in its own process group, without blocking, so a Ctrl-C or kill
// reaches this script at once and can stop the run and restore the files.
let current = null;
export function runTests(cmd, cwd, timeoutS) {
  return new Promise(res => {
    const child = spawn(cmd, { cwd, shell: true, stdio: 'ignore', detached: true });
    current = child;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; killGroup(child); }, timeoutS * 1000);
    child.on('close', (code, signal) => {
      clearTimeout(timer); current = null;
      res(timedOut || signal ? 'timeout' : code === 0 ? 'pass' : 'fail');
    });
  });
}
function killGroup(child) { try { process.kill(-child.pid, 'SIGKILL'); } catch { try { child.kill('SIGKILL'); } catch { /* gone */ } } }

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.test) {
    console.log('Usage: bite-check.mjs --test CMD [--base REF] [--files A,B] [--tier T2|T3] [--min N] [--max N] [--timeout S] [--json]');
    process.exit(args.help ? 0 : 2);
  }
  const cwd = resolve('.');
  const min = args.min !== undefined ? Number(args.min) : (BARS[args.tier] ?? 0);
  const max = Number(args.max ?? 25), timeout = Number(args.timeout ?? 300);
  const files = args.files ? args.files.split(',').map(s => s.trim()).filter(Boolean) : null;

  let lines;
  try { lines = changedLines(args.base ?? 'origin/main', files, cwd); } catch (e) { console.error(e.message); process.exit(2); }
  const all = [];
  for (const [f, ls] of lines) if (existsSync(join(cwd, f))) all.push(...candidates(f, readFileSync(join(cwd, f), 'utf8'), ls));
  if (!all.length) { console.error('No changed source lines to plant bugs in (tests and comments are skipped).'); process.exit(2); }
  const chosen = pick(all, max);

  if (await runTests(args.test, cwd, timeout) !== 'pass') { console.error(`The tests don't pass before any bug is planted. Fix that first: ${args.test}`); process.exit(2); }

  // Keep originals safe: in memory, and on disk until the run ends.
  const backupDir = join(cwd, '.atelier', 'bite-check', 'backup');
  const originals = new Map();
  for (const f of new Set(chosen.map(c => c.file))) {
    originals.set(f, readFileSync(join(cwd, f), 'utf8'));
    mkdirSync(dirname(join(backupDir, f)), { recursive: true });
    copyFileSync(join(cwd, f), join(backupDir, f));
  }
  const restore = () => { for (const [f, t] of originals) writeFileSync(join(cwd, f), t); };
  const onSignal = sig => { if (current) killGroup(current); restore(); rmSync(backupDir, { recursive: true, force: true }); console.error(`\nStopped by ${sig}; every file restored.`); process.exit(130); };
  process.on('SIGINT', onSignal); process.on('SIGTERM', onSignal);

  const results = [];
  try {
    for (const [i, c] of chosen.entries()) {
      writeFileSync(join(cwd, c.file), c.apply(originals.get(c.file)));
      const outcome = await runTests(args.test, cwd, timeout);
      restore();
      results.push({ file: c.file, line: c.line, operator: c.operator, before: c.before, after: c.after, caught: outcome !== 'pass', outcome });
      if (!args.json) process.stdout.write(`  ${outcome !== 'pass' ? '✓' : '✗'} ${i + 1}/${chosen.length} ${c.file}:${c.line} ${c.operator}\n`);
    }
  } finally {
    restore();
    rmSync(backupDir, { recursive: true, force: true });
  }

  const caught = results.filter(r => r.caught).length;
  const score = Math.round((caught / results.length) * 100);
  const pass = score >= min;
  const summary = { score, caught, planted: results.length, min, pass, missed: results.filter(r => !r.caught) };
  if (args.json) console.log(JSON.stringify({ ...summary, results }, null, 2));
  else {
    console.log(`\nCaught ${caught} of ${results.length} planted bugs (${score}%)${min ? `; the bar is ${min}%` : ''}.`);
    if (summary.missed.length) {
      console.log('Not caught (write a test that fails on each, or say why it changes nothing):');
      for (const m of summary.missed) console.log(`  - ${m.file}:${m.line} ${m.operator}: ${m.before}  →  ${m.after}`);
    }
    console.log(pass ? 'PASS' : 'FAIL');
  }
  process.exit(pass ? 0 : 1);
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (a === '--json') o.json = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch(e => { console.error(e.stack || e.message); process.exit(2); });
