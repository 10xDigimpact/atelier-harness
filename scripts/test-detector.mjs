#!/usr/bin/env node
// Runs the atelier-design detector on tests/detector/good (must be clean) and tests/detector/bad (must trip every rule).
import { scan } from '../skills/atelier-design/detector/detect.mjs';

const root = new URL('..', import.meta.url).pathname;
let fail = 0;
const good = scan([root + 'tests/detector/good']);
const goodOk = good.findings.length === 0;
if (!goodOk) fail++;
console.log(`${goodOk ? '✓' : '✗'} good fixtures: ${good.scanned} files, ${good.errors} errors, ${good.warnings} warnings`);
if (!goodOk) for (const f of good.findings) console.log(`    ${f.file}:${f.line} [${f.id}] ${f.message}`);

const bad = scan([root + 'tests/detector/bad']);
const expected = ['placeholder-copy', 'outline-removed', 'gradient-text', 'ai-gradient', 'default-font', 'tiny-text', 'extreme-z-index', 'slow-motion', 'img-missing-alt', 'hardcoded-colour', 'important-overuse', 'no-reduced-motion'];
const found = new Set(bad.findings.map(f => f.id));
for (const id of expected) {
  const ok = found.has(id); if (!ok) fail++;
  console.log(`${ok ? '✓' : '✗'} bad fixtures trip ${id}`);
}
const badFails = !bad.pass; if (!badFails) fail++;
console.log(`${badFails ? '✓' : '✗'} bad fixtures fail the check (${bad.errors} errors, ${bad.warnings} warnings)`);
const strict = scan([root + 'tests/detector/good'], { strict: true });
if (!strict.pass) fail++;
console.log(`${strict.pass ? '✓' : '✗'} good fixtures also pass in --strict mode`);

const total = 1 + expected.length + 2;
console.log(`\n${total - fail} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
