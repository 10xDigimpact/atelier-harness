#!/usr/bin/env node
// Self-test for the atelier-pr-proof recorder.
// Serves tests/pr-proof/site on a local port, plays each storyboard in tests/pr-proof/storyboards,
// and checks exit codes and outputs. Needs Playwright (and optionally ffmpeg).
//   node scripts/test-pr-proof.mjs [--browser /path/to/chrome]

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { validateStoryboard, fmtTime, KEY_PATTERNS } from '../skills/atelier-pr-proof/scripts/record.mjs';

const root = new URL('..', import.meta.url).pathname;
const site = join(root, 'tests/pr-proof/site');
const boards = join(root, 'tests/pr-proof/storyboards');
const out = '/tmp/atelier-pr-proof-test';
const recorder = join(root, 'skills/atelier-pr-proof/scripts/record.mjs');
const bi = process.argv.indexOf('--browser');
const browserArgs = bi > 0 ? ['--browser', process.argv[bi + 1]] : [];
const ffmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : fail++; console.log(`${cond ? '✓' : '✗'} ${msg}`); };

// Pure functions
ok(validateStoryboard(JSON.parse(readFileSync(join(boards, 'good.json'), 'utf8'))).length === 0, 'good storyboard validates');
const bad = validateStoryboard(JSON.parse(readFileSync(join(boards, 'invalid.json'), 'utf8')));
ok(bad.some(p => p.includes('kebab-case')) && bad.some(p => p.includes('unknown step')), 'invalid storyboard reports the bad name and the unknown step');
ok(fmtTime(65400) === '1:05', 'time format m:ss');

// Redaction rules (built from parts so this file holds no credential-shaped string)
const fakeKey = ['ghp', 'A'.repeat(36)].join('_');
const step = s => ({ name: 'x', chapters: [{ title: 't', steps: [s] }] });
ok(validateStoryboard(step({ fill: [{ label: 'Token' }, fakeKey] })).some(p => p.includes('looks like a real credential')), 'a credential-shaped value in a storyboard is refused');
ok(validateStoryboard(step({ goto: `/cb?token=${fakeKey}` })).some(p => p.includes('looks like a real credential')), 'a credential-shaped value in a URL is refused too');
ok(validateStoryboard(step({ fill: [{ label: 'Password' }, { env: 'DEMO_PASSWORD' }] })).length === 0, 'a fill value from the environment validates');
ok(validateStoryboard(step({ fill: [{ label: 'Password' }, { env: 'demo' }] })).some(p => p.includes('{ "env": "NAME" }')), 'a lower-case env name is refused');
ok(validateStoryboard(step({ click: { text: 'Go' }, secret: true })).some(p => p.includes('fill step only')), '"secret" on a click is refused');
ok(validateStoryboard({ ...step({ goto: '/' }), redact: [{ role: 'button', name: 'Key' }] }).some(p => p.includes("can't find elements by role")), 'a mask by role is refused with the alternatives');
ok(validateStoryboard({ ...step({ goto: '/' }), redact: [{ pattern: '(' }] }).some(p => p.includes('not a valid regular expression')), 'a bad mask pattern is refused');
ok(validateStoryboard({ ...step({ goto: '/' }), redact: ['#key', { text: 'Ada' }, { label: 'IBAN', exact: true }, { testId: 'k' }, { placeholder: 'Card' }, { pattern: '\\d{4}' }] }).length === 0, 'every documented mask form validates');
ok(KEY_PATTERNS.every(p => { try { new RegExp(p); return true; } catch { return false; } }), 'built-in credential patterns compile');
ok(new RegExp(KEY_PATTERNS.join('|')).test(['sk', 'test', 'ATELIERDEMO0000000'].join('_')) && !new RegExp(KEY_PATTERNS.join('|')).test('ada@example.com'), 'credential patterns match a key and not an email');

// Counts pure-red pixels (the colour the fixture draws its secrets in) in an image or video, via ffmpeg.
function redPixels(file, video = false) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, ...(video ? ['-vf', 'fps=6,scale=640:-2'] : []), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 512 * 1024 * 1024 });
  let n = 0;
  for (let i = 0; i < raw.length; i += 3) if (raw[i] > 180 && raw[i + 1] < 60 && raw[i + 2] < 60) n++;
  return n;
}

// Local server
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const file = join(site, p === '/' ? 'index.html' : p);
  if (!file.startsWith(site) || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}`;
rmSync(out, { recursive: true, force: true });

function record(board, extra = [], env = {}) {
  // Async child process so the server in this process keeps answering.
  return new Promise(resolve => {
    const p = spawn(process.execPath, [recorder, '--storyboard', join(boards, board), '--url', url, '--out', out, ...browserArgs, ...extra], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
    let text = '';
    p.stdout.on('data', d => text += d); p.stderr.on('data', d => text += d);
    p.on('close', code => resolve({ code, text }));
  });
}

try {
  // 1. Good storyboard
  const g = await record('good.json');
  ok(g.code === 0, `good storyboard passes (exit ${g.code})`);
  if (g.code !== 0) console.log(g.text.split('\n').map(l => '    ' + l).join('\n'));
  const dir = join(out, 'trial-signup');
  const proof = existsSync(join(dir, 'proof.json')) ? JSON.parse(readFileSync(join(dir, 'proof.json'), 'utf8')) : null;
  ok(proof?.chapters?.length === 3 && proof.chapters.every(c => c.ok), 'proof.json lists 3 passing chapters');
  ok(proof?.chapters?.every((c, i, a) => i === 0 || c.startMs >= a[i - 1].startMs), 'chapter times increase');
  ok(existsSync(join(dir, 'proof.webm')) && statSync(join(dir, 'proof.webm')).size > 10000, 'WebM video recorded');
  ok(['final-w375.png', 'final-w768.png', 'final-w1440.png'].every(f => existsSync(join(dir, f))), 'final screenshots at 375, 768 and 1440 px');
  const md = existsSync(join(dir, 'proof.md')) ? readFileSync(join(dir, 'proof.md'), 'utf8') : '';
  ok(md.includes('| 0:00 | Open the landing page | ✓ |') && md.includes('Console and page errors: **0**'), 'proof.md has the chapter table and error count');
  if (ffmpeg) {
    ok(proof?.mp4 === 'proof.mp4' && statSync(join(dir, 'proof.mp4')).size > 5000, 'H.264 MP4 made with ffmpeg');
    const codec = !existsSync(join(dir, 'proof.mp4')) ? 'missing' : execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', join(dir, 'proof.mp4')], { encoding: 'utf8' }).trim();
    ok(codec === 'h264', `MP4 codec is h264 (${codec})`);
    ok(proof?.gif === 'preview.gif' && statSync(join(dir, 'preview.gif')).size < 10 * 1024 * 1024, 'GIF preview under GitHub\'s 10 MB image limit');
  } else console.log('- ffmpeg not installed: MP4 and GIF checks skipped');

  // 2. Missing element: exit 1, later chapters skipped, still writes video and proof
  const m = await record('missing-element.json');
  const mp = JSON.parse(readFileSync(join(out, 'missing-element', 'proof.json'), 'utf8'));
  ok(m.code === 1, `missing element fails (exit ${m.code})`);
  ok(!mp.chapters[1].ok && mp.chapters[1].error.startsWith('click:') && mp.chapters[2].error === 'skipped after an earlier failure', 'failed chapter named, later chapter skipped');
  ok(existsSync(join(out, 'missing-element', 'proof.webm')), 'video still saved when a step fails');

  // 3. Console error: exit 1; passes with --allow-console-errors
  const c = await record('console-error.json');
  const cp = JSON.parse(readFileSync(join(out, 'console-error', 'proof.json'), 'utf8'));
  ok(c.code === 1 && cp.consoleErrors.some(e => e.includes('signup failed')), `console error fails the proof (exit ${c.code})`);
  const c2 = await record('console-error.json', ['--allow-console-errors', '--no-video-convert']);
  ok(c2.code === 0, `--allow-console-errors lets it pass (exit ${c2.code})`);

  // 4. Labels keep before/after apart
  const l = await record('good.json', ['--label', 'before', '--no-video-convert']);
  ok(l.code === 0 && existsSync(join(out, 'trial-signup', 'before', 'proof.json')), 'label writes to <name>/before');

  // 5. Invalid storyboard: exit 2
  const i = await record('invalid.json');
  ok(i.code === 2 && i.text.includes('unknown step'), `invalid storyboard exits 2 (exit ${i.code})`);

  // 6. Redaction. The fixture draws its name, workspace key, typed password and revealed key in pure red.
  const env = await record('secrets.json', ['--no-video-convert'], { DEMO_PASSWORD: '' });
  ok(env.code === 2 && env.text.includes('Set DEMO_PASSWORD'), `a missing environment value stops before recording (exit ${env.code})`);
  const s = await record('secrets.json', ['--no-video-convert'], { DEMO_PASSWORD: 'red-password-123' });
  ok(s.code === 0, `masked storyboard passes, with expect steps still finding masked text (exit ${s.code})`);
  if (s.code !== 0) console.log(s.text.split('\n').map(l => '    ' + l).join('\n'));
  const sp = JSON.parse(readFileSync(join(out, 'secrets', 'proof.json'), 'utf8'));
  ok(sp.redaction?.masked >= 3 && sp.redaction.secretFields === 1 && sp.redaction.rules === 2, `proof.json counts the masks (${JSON.stringify(sp.redaction)})`);
  ok(readFileSync(join(out, 'secrets', 'proof.md'), 'utf8').includes('Redacted: '), 'proof.md says what was redacted');
  const u = await record('secrets-unmasked.json', ['--no-video-convert']);
  ok(u.code === 0, `unmasked control passes (exit ${u.code})`);
  if (ffmpeg) {
    const shots = ['final-w375.png', 'final-w768.png', 'final-w1440.png'];
    const leaked = shots.map(f => redPixels(join(out, 'secrets', f)));
    const control = shots.map(f => redPixels(join(out, 'secrets-unmasked', f)));
    ok(control.every(n => n > 500), `control: the red-pixel check sees unmasked secrets in every screenshot (${control.join(', ')})`);
    ok(leaked.every(n => n === 0), `no secret pixels in any masked screenshot (${leaked.join(', ')})`);
    const vMasked = redPixels(join(out, 'secrets', 'proof.webm'), true);
    const vControl = redPixels(join(out, 'secrets-unmasked', 'proof.webm'), true);
    ok(vControl > 2000, `control: the red-pixel check sees unmasked secrets in the video (${vControl})`);
    ok(vMasked === 0, `no secret pixels in any frame of the masked video, including the key added after a click (${vMasked})`);
  } else console.log('- ffmpeg not installed: pixel checks skipped');
} finally {
  server.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
