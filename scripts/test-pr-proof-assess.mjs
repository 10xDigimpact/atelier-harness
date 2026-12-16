#!/usr/bin/env node
// Tests for atelier-pr-proof's assess.mjs: which pull requests get a recording offer.
// No network: 20 sample PRs, the setting file, and the CLI with a fake gh.

import { mkdirSync, writeFileSync, readFileSync, rmSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { assess, readSetting, writeSetting, sayAction } from '../skills/atelier-pr-proof/scripts/assess.mjs';

const root = new URL('..', import.meta.url).pathname;
const cli = join(root, 'skills/atelier-pr-proof/scripts/assess.mjs');
const tmp = '/tmp/atelier-assess-test';
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${msg}`); };

// [title, files, expected eligibility, expected format, body?, diff?]
const SAMPLES = [
  ['Add pricing page', ['src/pages/pricing.tsx', 'src/components/PlanCard.tsx'], 'visual', 'video'],
  ['Tighten card spacing', ['src/styles/cards.css'], 'visual', 'stills'],
  ['New logo', ['public/logo.svg', 'public/favicon.ico'], 'visual', 'stills'],
  ['Translate settings screen to Arabic', ['src/locales/ar/settings.json'], 'visual', 'stills'],
  ['Brand colours in Tailwind', ['tailwind.config.ts'], 'visual', 'stills'],
  ['Checkout flow: add coupon field', ['src/components/Checkout.vue', 'src/api/coupons.ts'], 'visual', 'video'],
  ['Restyle button', ['src/components/Button.tsx'], 'visual', 'video', '', '+ <button onClick={save}>'],
  ['Svelte header', ['src/lib/Header.svelte'], 'visual', 'video'],
  ['Email template', ['emails/welcome.html'], 'visual', 'stills'],
  ['Sign-up form validation', ['src/components/SignUp.jsx', 'src/components/SignUp.test.jsx'], 'visual', 'video'],
  ['Fix N+1 query in orders', ['server/orders.ts', 'server/orders.test.ts'], 'non_visual', 'none'],
  ['Add users API route', ['app/api/users/route.ts'], 'non_visual', 'none'],
  ['Update README copy', ['README.md', 'docs/setup.md'], 'non_visual', 'none'],
  ['Bump dependencies', ['package.json', 'package-lock.json'], 'non_visual', 'none'],
  ['CI: cache node_modules', ['.github/workflows/ci.yml'], 'non_visual', 'none'],
  ['Add migration for invoices', ['prisma/schema.prisma', 'migrations/0042_invoices.sql'], 'non_visual', 'none'],
  ['Snapshot update', ['src/components/__tests__/Card.test.tsx', 'src/components/__snapshots__/Card.test.tsx.snap'], 'non_visual', 'none'],
  ['Stories for Button', ['src/components/Button.stories.tsx'], 'non_visual', 'none'],
  ['Redesign the dashboard', [], 'visual', 'video'],
  ['Refactor billing service', [], 'non_visual', 'none'],
];

for (const [title, files, elig, fmt, body = '', diff = ''] of SAMPLES) {
  const a = assess({ title, body, files, diff });
  ok(a.eligibility === elig && a.suggestedFormat === fmt, `${title}: ${a.eligibility}, ${a.suggestedFormat} (want ${elig}, ${fmt})`);
}

// Decision matrix
const ui = { title: 'Add pricing page', files: ['src/pages/pricing.tsx'] };
const kw = { title: 'Redesign the dashboard', files: [] };
const be = { title: 'Fix N+1 query', files: ['server/orders.ts'] };
ok(assess({ ...ui }).recommendedAction === 'offer', 'no setting saved: visual PR gets an offer (ask is the default)');
ok(assess({ ...ui, setting: 'ask' }).recommendedAction === 'offer', 'ask: visual PR gets an offer');
ok(assess({ ...ui, setting: 'always' }).recommendedAction === 'auto_draft', 'always: visual PR with a file match is drafted');
ok(assess({ ...kw, setting: 'always' }).recommendedAction === 'offer', 'always: a keyword-only match is offered, not drafted');
ok(assess({ ...ui, setting: 'never' }).recommendedAction === 'none', 'never: nothing, even for a visual PR');
ok(assess({ ...be, setting: 'always' }).recommendedAction === 'none', 'always: non-visual PR gets nothing');
ok(assess({ ...ui, setting: 'always', body: 'Before: ![x](https://github.com/user-attachments/assets/abc)' }).recommendedAction === 'none', 'existing image in the description: nothing');
ok(assess({ ...ui, body: '<video src="demo.mp4"></video>' }).hasExistingMedia === true, 'existing video tag detected');
ok(assess({ ...ui, body: 'See the screenshot below.' }).hasExistingMedia === false, 'the word "screenshot" alone is not media');
ok(assess({ title: 'Docs: fix copy', files: ['docs/guide.md'] }).eligibility === 'non_visual', 'a UI word never outvotes a non-visual file list');
ok(assess({ ...ui, setting: 'sometimes' }).setting === 'ask', 'an unknown setting falls back to ask');
ok(sayAction(assess(ui)).includes("Say 'always' or 'never'") && sayAction(assess(be)).startsWith('Say nothing'), 'offer line mentions how to change the setting; none says nothing');

// Setting file
const cfg = join(tmp, 'a', '.atelier', 'config.json');
ok(readSetting(cfg) === null, 'missing config reads as not set');
writeSetting(cfg, 'always');
ok(readSetting(cfg) === 'always', 'setting saved and read back');
writeFileSync(cfg, JSON.stringify({ other: 1, proof: 'never' }));
writeSetting(cfg, 'ask');
const kept = JSON.parse(readFileSync(cfg, 'utf8'));
ok(kept.other === 1 && kept.proof === 'ask', 'other keys in the config are kept');
writeSetting(cfg, null);
ok(!('proof' in JSON.parse(readFileSync(cfg, 'utf8'))) && readSetting(cfg) === null, 'reset removes the setting');
writeFileSync(cfg, '{ not json');
let threw = false; try { writeSetting(cfg, 'ask'); } catch (e) { threw = e.message.includes('not valid JSON'); }
ok(threw, 'a broken config is not overwritten');

// CLI
const run = (args, opts = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd: join(tmp, 'b'), ...opts });
mkdirSync(join(tmp, 'b'), { recursive: true });
let r = run(['setting']);
ok(r.status === 0 && r.stdout.startsWith('ask (not set'), 'setting with nothing saved prints ask, the default');
r = run(['setting', 'always']);
ok(r.status === 0 && readSetting(join(tmp, 'b', '.atelier', 'config.json')) === 'always', 'setting always is saved in .atelier/config.json');
r = run(['setting', 'sometimes']);
ok(r.status === 2, `an unknown setting exits 2 (exit ${r.status})`);
r = run(['--title', 'Tighten card spacing', '--files', 'src/styles/cards.css', '--json']);
const j = JSON.parse(r.stdout || '{}');
ok(r.status === 0 && j.recommendedAction === 'auto_draft' && j.suggestedFormat === 'stills' && j.configPath.endsWith('.atelier/config.json'), 'CLI reads the saved setting: always + stylesheet = draft stills');
r = run(['--title', 'Pricing', '--files-from', '-'], { input: 'src/pages/pricing.tsx\nREADME.md\n' });
ok(r.status === 0 && r.stdout.startsWith('auto_draft') && r.stdout.includes('1 of 1 changed file(s)'), 'files read from stdin; README not counted');
r = run([]);
ok(r.status === 2, `no input exits 2 (exit ${r.status})`);

// --pr through a fake gh
const bin = join(tmp, 'bin'); mkdirSync(bin, { recursive: true });
writeFileSync(join(bin, 'gh'), `#!/bin/sh\ncase "$*" in\n  "pr view 7 --json title,body,files") echo '{"title":"Add pricing page","body":"","files":[{"path":"src/pages/pricing.tsx"}]}'; exit 0 ;;\n  *) echo "no such PR" >&2; exit 1 ;;\nesac\n`);
chmodSync(join(bin, 'gh'), 0o755);
const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
r = run(['--pr', '7', '--json'], { env });
ok(r.status === 0 && JSON.parse(r.stdout).matchedFiles[0] === 'src/pages/pricing.tsx', '--pr reads title and files with gh');
r = run(['--pr', '8'], { env });
ok(r.status === 2 && r.stderr.includes('Could not read PR 8'), `--pr that gh can't read exits 2 (exit ${r.status})`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
