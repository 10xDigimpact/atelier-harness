#!/usr/bin/env node
// Tests for atelier-launch-video's script check. No browser, no Remotion, no network.

import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseScript, checkScript, readMode } from '../skills/atelier-launch-video/scripts/script-check.mjs';

const root = new URL('..', import.meta.url).pathname;
const tmp = '/tmp/atelier-launch-script-test';
rmSync(tmp, { recursive: true, force: true });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };

// A small product whose docs back the example's claims.
const proj = join(tmp, 'proj');
mkdirSync(join(proj, 'docs/specs'), { recursive: true });
writeFileSync(join(proj, 'docs/PRODUCT.md'), '# Ledgerly\n\nFinance teams reconcile by hand at month-end. Ledgerly helps them close your books in a day.\n');
writeFileSync(join(proj, 'docs/specs/bank-feeds.md'), 'Paystack and bank feeds are matched every morning at 6 AM.\n');
writeFileSync(join(proj, 'docs/specs/close.md'), 'Closing the month takes one click once every account is reconciled.\n');

const ref = readFileSync(join(root, 'skills/atelier-launch-video/reference/script-writer.md'), 'utf8');
const example = ref.match(/```markdown\n([\s\S]*?)\n```/)[1];
const ex = checkScript(parseScript(example), { root: proj });
ok(ex.pass, `the example in reference/script-writer.md passes (${ex.errors.join('; ') || `about ${ex.spokenSeconds} s spoken of ${ex.length} s`})`);
ok(parseScript(example).scenes.length === 5 && parseScript(example).claims.length === 4, 'scenes and claims tables parsed');

const edit = (from, to) => { if (!example.includes(from)) throw new Error(`fixture text not found: ${from}`); return checkScript(parseScript(example.replace(from, to)), { root: proj }); };
const has = (r, s) => r.errors.some(e => e.includes(s));

ok(has(edit('docs/specs/close.md "one click"', 'docs/specs/close.md "zero clicks"'), `doesn't contain "zero clicks"`), 'a quote the source file lacks fails');
ok(has(edit('docs/specs/close.md "one click"', 'docs/specs/missing.md "one click"'), 'does not exist'), 'a source file that does not exist fails');
ok(has(edit('docs/specs/close.md "one click"', 'docs/specs/close.md'), 'quote the words'), 'a source with no quoted words fails');
ok(has(edit('| One-click close | The Close month button, then the report | C4 |', '| One-click close | The Close month button, then the report | C9 |'), 'claim C9 is not in the Claims table'), 'a scene citing an unknown claim fails');
ok(has(edit('| Still reconciling by hand? | A spreadsheet with highlighted rows | C2 |', '| Save 40 hours a month | A spreadsheet with highlighted rows | |'), 'states "40 hours"'), 'a number with no claim behind it fails');
ok(has(edit('| Still reconciling by hand? | A spreadsheet with highlighted rows | C2 |', '| The fastest close in Africa | A spreadsheet with highlighted rows | |'), 'says "fastest"'), 'a superlative with no claim fails');
ok(!edit('Start free at ledgerly dot com. | Start free at ledgerly.com', 'Start free at ledgerly dot com. | Start free at ledgerly.com').errors.some(e => e.includes('without a claim')), 'a URL in the call to action is not mistaken for a claimed number');
ok(has(edit('| 1 | 0:00 | Close your books in a day, not a week. | Close your books in a day |', '| 1 | 0:00 | Close your books in a day, not a week. | |'), 'the first watch is usually muted'), 'a hook with no on-screen text fails');
ok(has(edit('| 5 | 0:40 | Start free at ledgerly dot com. | Start free at ledgerly.com |', '| 5 | 0:40 | Thanks for watching. | Ledgerly |'), "doesn't show the call to action"), 'an ending without the call to action fails');
ok(has(edit('Length: 60', 'Length: 10'), 'take about'), 'narration longer than the length fails');
ok(has(edit('| 2 | 0:04 |', '| 2 | 0:00 |'), 'not after the scene before'), 'scenes out of time order fail');
ok(has(edit('Status: draft', 'Status: approved'), 'Approved by'), 'approved without a name fails');
ok(has(edit('Status: draft', 'Status: maybe'), 'draft or approved'), 'an unknown status fails');
ok(has(edit('CTA: Start free at ledgerly.com\n', ''), 'missing "Cta:"'), 'a missing call to action in the header fails');
ok(edit('Ledgerly matches your', 'Our seamless engine matches your').warnings.some(w => w.includes('seamless')), 'filler words are warned about');
ok(edit('Product: Ledgerly', 'Product: Zentro').warnings.some(w => w.includes('first 10 seconds')), 'a product not named in the first 10 seconds is warned about');

// CLI: approval and the setting
mkdirSync(join(proj, 'launch/close/script'), { recursive: true });
const file = join(proj, 'launch/close/script/en-NG.md');
writeFileSync(file, example);
const cli = join(root, 'skills/atelier-launch-video/scripts/script-check.mjs');
const run = (...a) => spawnSync(process.execPath, [cli, ...a], { cwd: proj, encoding: 'utf8' });
let r = run(file);
ok(r.status === 0 && r.stdout.includes('draft'), `a good draft passes the check (exit ${r.status})`);
r = run(file, '--require-approval');
ok(r.status === 1 && r.stdout.includes('not approved yet'), `--require-approval fails a draft by default (exit ${r.status})`);
r = run('setting');
ok(r.stdout.startsWith('approve'), 'the default setting is approve');
r = run('setting', 'auto');
ok(r.status === 0 && readMode(join(proj, '.atelier/config.json')) === 'auto', 'setting auto is saved in .atelier/config.json');
r = run(file, '--require-approval');
ok(r.status === 0, `in auto mode a checked draft goes ahead (exit ${r.status})`);
run('setting', 'approve');
writeFileSync(file, example.replace('Status: draft', 'Status: approved').replace('Approved by:', 'Approved by: Ada Obi'));
r = run(file, '--require-approval');
ok(r.status === 0, `an approved script passes --require-approval (exit ${r.status})`);
r = run('setting', 'sometimes');
ok(r.status === 2, `an unknown setting exits 2 (exit ${r.status})`);
r = run(join(proj, 'nope.md'));
ok(r.status === 2, `a missing script exits 2 (exit ${r.status})`);

// The skill points at both references and states the gate.
const skill = readFileSync(join(root, 'skills/atelier-launch-video/SKILL.md'), 'utf8');
ok(skill.includes('reference/script-writer.md') && skill.includes('reference/launch-library.md'), 'SKILL.md tells the agent when to load the script and library references');
ok(/stop until (they|the user) approve/i.test(skill) && skill.includes('"launchScript": "auto"'), 'SKILL.md says to stop for approval and how to switch to auto');
const lib = readFileSync(join(root, 'skills/atelier-launch-video/reference/launch-library.md'), 'utf8');
const reviewed = lib.match(/Last reviewed: (\d{4}-\d{2}-\d{2})/)?.[1];
ok(!!reviewed, `the launch library has a "Last reviewed" date (${reviewed})`);
// A reminder, not a failure: an old library shouldn't block unrelated pull requests.
if (reviewed && (Date.now() - Date.parse(reviewed)) / 86400000 > 100) console.log(`! The launch library was last reviewed on ${reviewed}; it's due a refresh (see its last section).`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
