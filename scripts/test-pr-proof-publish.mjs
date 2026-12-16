#!/usr/bin/env node
// Tests for the atelier-pr-proof publisher. No browser and no network: builds proof folders
// in a temp directory and checks the comment body, the attachments and the CLI dry run.

import { mkdirSync, writeFileSync, rmSync, readFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadProofs, buildBody, buildDraft, ghSupportsAttach, MARKER, gitlabProject, swapPaths } from '../skills/atelier-pr-proof/scripts/publish.mjs';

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

// 9. Upload refused (as GitHub does for the built-in Actions token): falls back to a summary comment,
//    and replaces the earlier proof comment only after the new one is posted. Uses a fake gh.
const bin = join(tmp, 'bin'); mkdirSync(bin, { recursive: true });
const log = join(tmp, 'gh.log');
writeFileSync(join(bin, 'gh'), [
  '#!/bin/sh',
  `echo "$*" >> ${log}`,
  'case "$*" in',
  '  "pr comment --help") echo "  --attach strings   Upload a file"; exit 0 ;;',
  '  *"--attach"*) echo "could not upload /tmp/x/proof.mp4: attaching files requires write access to the repository no comment was posted" >&2; exit 1 ;;',
  `  "pr comment"*) prev=""; for a in "$@"; do [ "$prev" = "--body-file" ] && cp "$a" ${join(tmp, 'posted.md')}; prev="$a"; done; echo "https://github.com/o/r/pull/7#issuecomment-999"; exit 0 ;;`,
  '  "api --paginate"*) printf "111\\n999\\n"; exit 0 ;;',
  '  "api -X DELETE"*) exit 0 ;;',
  'esac',
  'exit 3',
].join('\n') + '\n');
chmodSync(join(bin, 'gh'), 0o755);
const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
const pub = join(root, 'skills/atelier-pr-proof/scripts/publish.mjs');
const r3 = spawnSync(process.execPath, [pub, '--yes', '--pr', '7', '--repo', 'o/r', '--artifact-url', 'https://example.com/run/9', one], { encoding: 'utf8', env });
const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
const posted = readFileSync(join(tmp, 'posted.md'), 'utf8');
ok(r3.status === 0 && r3.stdout.includes('Posted proof summary (no media)'), `refused upload falls back to a summary comment (exit ${r3.status})`);
ok(posted.includes('(could not upload proof.mp4: attaching files requires write access to the repository)') && posted.includes('[download](https://example.com/run/9)') && !posted.includes('](/'), 'fallback comment explains why and links the files');
const postIdx = calls.findLastIndex(c => c.startsWith('pr comment 7') && !c.includes('--attach'));
const delIdx = calls.findIndex(c => c.startsWith('api -X DELETE'));
ok(calls.some(c => c === 'api -X DELETE repos/o/r/issues/comments/111') && !calls.some(c => c.endsWith('/999')), 'old proof comment deleted, new one kept');
ok(postIdx >= 0 && delIdx > postIdx, 'old comment deleted only after the new one posted');
const r4 = spawnSync(process.execPath, [pub, '--yes', '--strict', '--pr', '7', '--repo', 'o/r', one], { encoding: 'utf8', env });
ok(r4.status === 1, `--strict fails when media was not attached (exit ${r4.status})`);

// 9b. The short cut is posted in place of the full recording when there is one
const sc = fakeProof(join(tmp, 'short', 'trial-signup'));
writeFileSync(join(sc, 'short.mp4'), Buffer.alloc(2000, 1));
writeFileSync(join(sc, 'proof.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(sc, 'proof.json'), 'utf8')), short: 'short.mp4' }));
const bs = buildBody(loadProofs([sc]));
ok(bs.body.includes(`![](${join(sc, 'short.mp4')})`) && !bs.attach.includes(join(sc, 'proof.mp4')), 'short.mp4 is the video posted; the full recording is not uploaded');

// 9c. Stitched before/after images are posted in place of the GIF table
const cmpDir = join(tmp, 'cmp', 'trial-signup');
fakeProof(join(cmpDir, 'before'), { label: 'before' });
const afterDir = fakeProof(join(cmpDir, 'after'), { label: 'after' });
for (const w of [375, 768, 1440]) writeFileSync(join(cmpDir, `compare-w${w}.png`), Buffer.alloc(2000, 1));
writeFileSync(join(afterDir, 'proof.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(afterDir, 'proof.json'), 'utf8')), stills: true, gif: null, mp4: null, video: null, compare: [375, 768, 1440].map(w => ({ width: w, file: `../compare-w${w}.png` })) }));
const bc = buildBody(loadProofs([cmpDir]));
ok(bc.body.includes(`![Before and after at 768 px](${join(cmpDir, 'compare-w768.png')})`) && !bc.body.includes('| Before | After |'), 'stitched pairs posted, no GIF table');
ok(bc.attach.length === 3 && !bc.body.includes('final-w375.png'), 'only the three comparisons are uploaded');

// 10. Draft before posting: without --yes, draft.md is written and gh is never asked to post.
const d = buildDraft(buildBody(loadProofs([one])), { pr: 7, repo: 'o/r' });
ok(d.startsWith('<!-- Draft of the proof comment for PR #7 in o/r. Nothing has been posted. -->'), 'draft says it is a draft and where it would go');
ok(d.includes('**Files that would be uploaded to GitHub (4):**') && d.includes(`- \`${join(one, 'proof.mp4')}\` (0.0 MB)`), 'draft lists every file to upload with its size');
ok(d.includes('Then post with `--yes`.'), 'draft ends with what to check and how to post');
const dOver = buildDraft(buildBody(loadProofs([one]), { limits: { image: 1000, video: 1000 } }));
ok(dOver.includes('- none') && dOver.includes('Left out: '), 'draft names files left out for size');
writeFileSync(log, '');
rmSync(join(one, 'draft.md'), { force: true });
const r5 = spawnSync(process.execPath, [pub, '--pr', '7', '--repo', 'o/r', one], { encoding: 'utf8', env });
const calls5 = readFileSync(log, 'utf8').split('\n').filter(Boolean);
ok(r5.status === 0 && r5.stdout.includes('Nothing posted') && r5.stdout.includes('--yes'), `without --yes nothing is posted (exit ${r5.status})`);
ok(!calls5.some(c => c.startsWith('pr comment 7') || c.startsWith('api')), `gh was not asked to post or delete anything (${calls5.length} call(s): ${calls5.join(' | ')})`);
let draftText = ''; try { draftText = readFileSync(join(one, 'draft.md'), 'utf8'); } catch {}
ok(draftText.includes(MARKER) && draftText.includes('Files that would be uploaded'), 'draft.md written in the proof folder');
const r6 = spawnSync(process.execPath, [pub, '--pr', '7', '--repo', 'o/r', one], { encoding: 'utf8', env: { ...env, GITHUB_ACTIONS: 'true' } });
ok(r6.stdout.includes('::notice::Proof comment drafted, not posted'), 'in Actions, a notice says to add --yes');
const r7 = spawnSync(process.execPath, [pub, '--yes', '--repo', 'o/r', one], { encoding: 'utf8', env: { ...env, GITHUB_EVENT_PATH: '' } });
ok(r7.status === 2 && r7.stderr.includes('Give --pr N'), `--yes without a PR number exits 2 (exit ${r7.status})`);
for (const f of ['.github/workflows/pr-proof-publish.yml', 'skills/atelier-init/templates/atelier.yml'])
  ok(/publish\.mjs \\\n\s+--yes /.test(readFileSync(join(root, f), 'utf8')), `${f} posts with --yes`);

// 11. GitLab: uploads through glab, one note, earlier proof notes replaced. Uses a fake glab.
ok(gitlabProject('acme/web app') === 'acme%2Fweb%20app' && gitlabProject('42') === '42' && gitlabProject(undefined) === ':id', 'project path encoded, numeric ID kept, current repo by default');
ok(swapPaths('![](/a/x.mp4) and ![b](/a/x.mp4)', new Map([['/a/x.mp4', '/uploads/z/x.mp4']])) === '![](/uploads/z/x.mp4) and ![b](/uploads/z/x.mp4)', 'every reference to an uploaded file is swapped for its URL');
const glLog = join(tmp, 'glab.log'), glPosted = join(tmp, 'gl-note.json');
writeFileSync(join(bin, 'glab'), [
  '#!/bin/sh',
  `echo "$*" >> ${glLog}`,
  'case "$*" in',
  '  *"/uploads --form file=@"*final-w1440.png) echo "413 Request Entity Too Large" >&2; exit 1 ;;',
  '  *"/uploads --form file=@"*) f="${6#file=@}"; echo "{\\"url\\":\\"/uploads/abc/$(basename "$f")\\"}"; exit 0 ;;',
  `  *"/notes --input "*) cp "$6" ${glPosted}; echo '{"id":999}'; exit 0 ;;`,
  `  "api --paginate "*) printf '%s\\n' '{"id":111,"body":"${MARKER} old"}' '{"id":999,"body":"${MARKER} new"}' '{"id":222,"body":"looks good"}'; exit 0 ;;`,
  '  "api --method DELETE "*) exit 0 ;;',
  'esac',
  'exit 3',
].join('\n') + '\n');
chmodSync(join(bin, 'glab'), 0o755);
writeFileSync(glLog, '');
const g0 = spawnSync(process.execPath, [pub, '--gitlab', '--mr', '5', one], { encoding: 'utf8', env });
ok(g0.status === 0 && readFileSync(glLog, 'utf8') === '' && readFileSync(join(one, 'draft.md'), 'utf8').includes('merge request !5') && readFileSync(join(one, 'draft.md'), 'utf8').includes('uploaded to GitLab (4)'), 'GitLab without --yes: draft for the merge request, glab never called');
const gd = spawnSync(process.execPath, [pub, '--gitlab', '--dry-run', '--mr', '5', '--project', 'acme/web', one], { encoding: 'utf8', env });
ok(gd.stdout.includes('glab api --method POST projects/acme%2Fweb/uploads --form file=@') && gd.stdout.includes('projects/acme%2Fweb/merge_requests/5/notes'), 'dry run prints the glab commands');
const g1 = spawnSync(process.execPath, [pub, '--gitlab', '--yes', '--mr', '5', '--artifact-url', 'https://example.com/job/1', one], { encoding: 'utf8', env });
const glCalls = readFileSync(glLog, 'utf8').split('\n').filter(Boolean);
const note = JSON.parse(readFileSync(glPosted, 'utf8')).body;
ok(g1.status === 0 && g1.stdout.includes('Posted proof to merge request !5 (replaced 1 earlier note(s))'), `posts to the merge request (exit ${g1.status}): ${g1.stdout.trim().split('\n')[0]}`);
ok(glCalls.filter(c => c.includes('/uploads --form file=@')).length === 4 && glCalls.every(c => !c.includes('pr comment')), 'each file sent to the uploads API through glab');
ok(note.includes('![](/uploads/abc/proof.mp4)') && note.includes('/uploads/abc/final-w375.png') && !note.includes(one), 'note uses the uploaded URLs, no local paths');
ok(note.includes('Not uploaded: final-w1440.png (413 Request Entity Too Large)') && !note.includes('final-w1440.png)'), 'a refused file is named and left out');
ok(note.includes('Each push replaces this note.') && note.includes('[download](https://example.com/job/1)'), 'note wording and download link');
const glPost = glCalls.findIndex(c => c.includes('/notes --input')), glDel = glCalls.findIndex(c => c.startsWith('api --method DELETE'));
ok(glCalls.some(c => c.endsWith('merge_requests/5/notes/111')) && !glCalls.some(c => c.includes('DELETE') && /\/(999|222)$/.test(c)) && glDel > glPost, 'only the earlier proof note is deleted, after the new one is up');
const g2 = spawnSync(process.execPath, [pub, '--gitlab', '--yes', one], { encoding: 'utf8', env: { ...env, CI_MERGE_REQUEST_IID: '' } });
ok(g2.status === 2 && g2.stderr.includes('Give --mr IID'), `GitLab without a merge request number exits 2 (exit ${g2.status})`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
