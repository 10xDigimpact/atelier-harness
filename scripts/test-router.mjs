#!/usr/bin/env node
// Runs the atelier-router classifier against tests/router/cases.json.
import { readFileSync } from 'node:fs';
import { classify, parseRiskGlobs } from '../skills/atelier-router/scripts/classify.mjs';

const root = new URL('..', import.meta.url).pathname;
const globs = parseRiskGlobs(readFileSync(root + 'tests/router/RISK.md', 'utf8'));
const cases = JSON.parse(readFileSync(root + 'tests/router/cases.json', 'utf8'));
let fail = 0;
for (const c of cases) {
  const r = classify(c.files, globs, { prototype: !!c.prototype, minTier: c.minTier });
  const ok = r.tier === c.expect;
  if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} ${c.name}: expected ${c.expect}, got ${r.tier}${ok ? '' : '\n    ' + r.reasons.join('\n    ')}`);
}
console.log(`\n${cases.length - fail} passed, ${fail} failed (${globs.length} RISK.md globs parsed)`);
process.exit(fail ? 1 : 0);
