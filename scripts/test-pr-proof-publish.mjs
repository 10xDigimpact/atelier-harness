#!/usr/bin/env node
// Tests for the atelier-pr-proof publisher. No browser and no network: builds proof folders
// in a temp directory and checks the comment body, the attachments and the CLI dry run.

import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadProofs, buildBody, ghSupportsAttach, MARKER } from '../skills/atelier-pr-proof/scripts/publish.mjs';

const root = new URL('..', import.meta.url).pathname;
const tmp = '/tmp/atelier-publish-test';
rmSync(tmp, { recursive: true, force: true });

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${msg}`); };

function fakeProof(dir, { name = 'trial-signup', label = null, pass: p = true, bytes = 2000 } = {}) {
  mkdirSync(dir, { recursive: true });
  const files = ['proof.mp4', 'preview.gif', 'final-w375.png', 'final-w768.png', 'final-w1440.png'];
  for (const f of files) writeFileSync(join(dir, f), Buffer.alloc(bytes, 1));
  const proof = {
    name, label, url: 'http://localhost:4173', recordedAt: '2026-12-08T21:00:00.000Z', viewport: { width: 1280, height: 800 },
    chapters: [
      { title: 'Open the landing page', startMs: 0, ok: true, error: null },
      { title: 'Start a trial', startMs: 1500, ok: p, error: p ? null : 'click: Timeout 10000ms exceeded' },
    ],
    consoleErrors: p ? [] : ['signup failed: 500 from /api/trial'], pageErrors: [], failedRequests: [],
    screenshots: [375, 768, 1440].map(w => ({ width: w, file: `final-w${w}.png` })),
    video: 'proof.webm', mp4: 'proof.mp4', gif: 'preview.gif', durationMs: 6200, pass: p,
  };
  writeFileSync(join(dir, 'proof.json'), JSON.stringify(proof));
  return dir;
}

// 1. Single proof
const one = fakeProof(join(tmp, 'one', 'trial-signup'));
const b1 = buildBody(loadProofs([one]));
ok(b1.body.startsWith(MARKER), 'body starts with the marker used to replace old comments');
ok(b1.body.includes('## ✅ Atelier proof') && b1.body.includes('#### Proof: trial-signup ✅'), 'overall and per-proof status');
ok(b1.body.includes('| 0:01 | Start a trial | ✓ |') || b1.body.includes('| 0:02 | Start a trial | ✓ |'), 'chapter table from the recorder');
ok(!b1.body.includes('Files: '), 'recorder file list left out');
ok(b1.body.includes(`\n\n![](${join(one, 'proof.mp4')})\n\n`), 'video reference alone in its paragraph (renders as a player)');
ok(['final-w375.png', 'final-w768.png', 'final-w1440.png'].every(f => b1.body.includes(`](${join(one, f)})`)), 'three screenshots referenced');
ok(b1.attach.length === 4 && b1.attach.every(a => b1.body.includes(`(${a})`)), 'every attachment is referenced by the same path');

// 2. Before and after
const ba = join(tmp, 'ba', 'trial-signup');
fakeProof(join(ba, 'before'), { label: 'before' }); fakeProof(join(ba, 'after'), { label: 'after' });
const proofs = loadProofs([ba]);
ok(proofs.map(p => p.proof.label).join(',') === 'before,after', 'before is ordered ahead of after');
const b2 = buildBody(proofs);
ok(b2.body.includes('| Before | After |') && b2.body.includes(`![before](${join(ba, 'before', 'preview.gif')})`) && b2.body.includes(`![after](${join(ba, 'after', 'preview.gif')})`), 'side-by-side GIFs');
ok(b2.body.includes(`![](${join(ba, 'after', 'proof.mp4')})`) && !b2.body.includes(join(ba, 'before', 'proof.mp4')), 'video of the after run only');

// 3. Over the size limit
const b3 = buildBody(loadProofs([one]), { limits: { image: 1000, video: 1000 } });
ok(b3.attach.length === 0 && b3.skipped.length === 4 && b3.body.includes("over GitHub's"), 'files over the limit are skipped and named');

// 4. No media
const b4 = buildBody(loadProofs([one]), { media: false, artifactUrl: 'https://example.com/run/1' });
ok(b4.attach.length === 0 && !b4.body.includes('](/') && b4.body.includes('[download](https://example.com/run/1)'), 'summary-only body links to the artifact');

// 5. Failing proof
const bad = fakeProof(join(tmp, 'bad', 'trial-signup'), { pass: false });
const b5 = buildBody(loadProofs([bad]));
ok(b5.body.includes('## ❌ Atelier proof') && b5.body.includes('✗ click: Timeout') && b5.body.includes('signup failed'), 'failure, failed step and error shown');

// 6. Bad input
let threw = false; try { mkdirSync(join(tmp, 'empty'), { recursive: true }); loadProofs([join(tmp, 'empty')]); } catch { threw = true; }
ok(threw, 'folder with no proof.json is rejected');

// 7. CLI dry run
const r = spawnSync(process.execPath, [join(root, 'skills/atelier-pr-proof/scripts/publish.mjs'), '--dry-run', '--pr', '7', '--repo', 'o/r', one], { encoding: 'utf8' });
ok(r.status === 0 && r.stdout.includes('gh pr comment 7 --repo o/r --body-file <body.md> --attach'), `dry run prints the gh command (exit ${r.status})`);
const r2 = spawnSync(process.execPath, [join(root, 'skills/atelier-pr-proof/scripts/publish.mjs'), '--dry-run', join(tmp, 'empty')], { encoding: 'utf8' });
ok(r2.status === 2, `bad folder exits 2 (exit ${r2.status})`);

// 8. CLI capability check
ok(ghSupportsAttach(() => '  --attach strings   Upload a file') === true, 'detects --attach in gh help');
ok(ghSupportsAttach(() => '  -b, --body string') === false, 'older gh without --attach detected');
ok(ghSupportsAttach(() => { throw new Error('gh not found'); }) === false, 'missing gh treated as no attach');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
