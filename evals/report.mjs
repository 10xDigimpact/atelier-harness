// Turns eval results into a summary and a Markdown report.
//
//   node evals/report.mjs evals/out/<run>/results.jsonl   # rebuild a report

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const TIERS = ['T0', 'T1', 'T2', 'T3'];

export function median(xs) {
  const v = xs.filter(x => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const totalTokens = (t) => (t ? t.input + t.cached + t.output : null);

function group(runs) {
  const costs = runs.map(r => r.costUsd).filter(c => c != null);
  return {
    runs: runs.length,
    passed: runs.filter(r => r.passed).length,
    passRate: runs.length ? runs.filter(r => r.passed).length / runs.length : null,
    medianCostUsd: median(costs),
    totalCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    costedRuns: costs.length,
    medianTokens: median(runs.map(r => totalTokens(r.tokens))),
    medianSeconds: median(runs.map(r => r.durationMs / 1000)),
    medianTurns: median(runs.map(r => r.turns)),
    tierMatched: runs.filter(r => r.actualTier === r.tier).length,
    tierHigher: runs.filter(r => r.actualTier && TIERS.indexOf(r.actualTier) > TIERS.indexOf(r.tier)).length,
    tierLower: runs.filter(r => r.actualTier && TIERS.indexOf(r.actualTier) < TIERS.indexOf(r.tier)).length,
  };
}

export function summarise(results) {
  const rows = [];
  const keys = [...new Set(results.map(r => `${r.tier}|${r.agent}|${r.mode}`))];
  for (const key of keys) {
    const [tier, agent, mode] = key.split('|');
    rows.push({ tier, agent, mode, ...group(results.filter(r => r.tier === tier && r.agent === agent && r.mode === mode)) });
  }
  rows.sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.agent.localeCompare(b.agent) || (a.mode === 'with' ? -1 : 1));

  const comparisons = [];
  for (const r of rows.filter(r => r.mode === 'with')) {
    const w = rows.find(x => x.tier === r.tier && x.agent === r.agent && x.mode === 'without');
    if (!w) continue;
    comparisons.push({
      tier: r.tier, agent: r.agent,
      passRateWith: r.passRate, passRateWithout: w.passRate,
      medianCostWith: r.medianCostUsd, medianCostWithout: w.medianCostUsd,
      costRatio: r.medianCostUsd != null && w.medianCostUsd ? r.medianCostUsd / w.medianCostUsd : null,
      tokenRatio: r.medianTokens != null && w.medianTokens ? r.medianTokens / w.medianTokens : null,
    });
  }
  const costs = results.map(r => r.costUsd).filter(c => c != null);
  return {
    runs: results.length,
    passed: results.filter(r => r.passed).length,
    totalCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    uncostedRuns: results.length - costs.length,
    rows, comparisons,
    results: results.map(({ workdir, ...r }) => r),
  };
}

const usd = (x) => (x == null ? '—' : x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(2)}`);
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const num = (x) => (x == null ? '—' : Math.round(x).toLocaleString('en-US'));
const ratio = (x) => (x == null ? '—' : `${x.toFixed(2)}×`);

export function toMarkdown(s, { agents = [], modes = [], repeats = 1 } = {}) {
  const out = [];
  out.push('# Atelier eval report', '');
  out.push(`${s.runs} run(s): ${s.passed} passed. Agents: ${agents.join(', ') || '—'}. Modes: ${modes.join(', ') || '—'}. Repeats: ${repeats}. Total cost: ${usd(s.totalCostUsd)}${s.uncostedRuns ? ` (${s.uncostedRuns} run(s) without a price)` : ''}.`, '');
  out.push('A run passes when the hidden checks and the app\'s own tests pass and every changed file is inside the task\'s allowed paths. Medians are over runs. Claude Code reports its own cost; other agents are priced from token counts and `evals/prices.json`.', '');

  out.push('## Cost per tier', '');
  out.push('| Tier | Agent | Atelier | Pass | Median cost | Median tokens | Median time | Median turns |');
  out.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of s.rows) {
    out.push(`| ${r.tier} | ${r.agent} | ${r.mode} | ${r.passed}/${r.runs} (${pct(r.passRate)}) | ${usd(r.medianCostUsd)} | ${num(r.medianTokens)} | ${r.medianSeconds == null ? '—' : `${Math.round(r.medianSeconds)}s`} | ${num(r.medianTurns)} |`);
  }
  out.push('');

  if (s.comparisons.length) {
    out.push('## With and without Atelier', '');
    out.push('| Tier | Agent | Pass with | Pass without | Median cost with | Median cost without | Cost ratio | Token ratio |');
    out.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const c of s.comparisons) {
      out.push(`| ${c.tier} | ${c.agent} | ${pct(c.passRateWith)} | ${pct(c.passRateWithout)} | ${usd(c.medianCostWith)} | ${usd(c.medianCostWithout)} | ${ratio(c.costRatio)} | ${ratio(c.tokenRatio)} |`);
    }
    out.push('', 'A cost ratio above 1× is what the process costs at that tier; read it next to the pass rates.', '');
  }

  out.push('## Tier of the change', '');
  out.push('What Atelier\'s classifier gives the files each run changed, against the task\'s tier. "Higher" usually means the agent touched more than the task needed.', '');
  out.push('| Tier | Agent | Atelier | Same tier | Higher | Lower |');
  out.push('| --- | --- | --- | --- | --- | --- |');
  for (const r of s.rows) out.push(`| ${r.tier} | ${r.agent} | ${r.mode} | ${r.tierMatched} | ${r.tierHigher} | ${r.tierLower} |`);
  out.push('');

  out.push('## Runs', '');
  out.push('| Run | Result | Cost | Tokens | Time | Tier of change | Notes |');
  out.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const r of s.results) {
    const notes = [];
    if (!r.checks.scope.ok) notes.push(`outside scope: ${r.checks.scope.outside.map(f => `\`${f}\``).join(', ')}`);
    if (r.checks.hidden.fail) notes.push(`${r.checks.hidden.fail} hidden check(s) failed`);
    if (r.checks.visible.fail) notes.push(`${r.checks.visible.fail} app test(s) failed`);
    if (r.timedOut) notes.push('timed out');
    if (r.error) notes.push(r.error.replace(/\|/g, '\\|').replace(/\s+/g, ' '));
    out.push(`| \`${r.id}\` | ${r.passed ? '✅ pass' : '❌ fail'} | ${usd(r.costUsd)} | ${num(totalTokens(r.tokens))} | ${Math.round(r.durationMs / 1000)}s | ${r.actualTier ?? '—'} | ${notes.join('; ') || '—'} |`);
  }
  out.push('');
  return out.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) { console.error('Usage: report.mjs results.jsonl'); process.exit(2); }
  const results = readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const s = summarise(results);
  const md = toMarkdown(s, { agents: [...new Set(results.map(r => r.agent))], modes: [...new Set(results.map(r => r.mode))], repeats: Math.max(...results.map(r => r.rep)) });
  writeFileSync(join(dirname(file), 'report.md'), md);
  writeFileSync(join(dirname(file), 'summary.json'), JSON.stringify(s, null, 2) + '\n');
  console.log(md);
}
