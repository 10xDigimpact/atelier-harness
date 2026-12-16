#!/usr/bin/env node
// Self-test for the atelier-pr-proof recorder.
// Serves tests/pr-proof/site on a local port, plays each storyboard in tests/pr-proof/storyboards,
// and checks exit codes and outputs. Needs Playwright (and optionally ffmpeg).
//   node scripts/test-pr-proof.mjs [--browser /path/to/chrome]

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { validateStoryboard, fmtTime, KEY_PATTERNS, planCut, toScreenplay } from '../skills/atelier-pr-proof/scripts/record.mjs';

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

// Short cut planner
const vp = { width: 1280, height: 800 };
const box = { x: 600, y: 380, width: 120, height: 40 };
const quick = [
  { kind: 'goto', startMs: 300, endMs: 1200 },
  { kind: 'click', startMs: 2000, endMs: 2600, box },
  { kind: 'fill', startMs: 3300, endMs: 4400, box },
  { kind: 'expect', startMs: 5000, endMs: 5600 },
];
const pq = planCut(quick, 9000, { viewport: vp });
const ordered = plan => plan.segments.every((p, i, a) => p.end > p.start && (i === 0 || p.start >= a[i - 1].end));
ok(ordered(pq) && pq.segments[0].start === 0 && pq.segments.at(-1).end === 9000, 'cut covers the recording in order with no overlap');
ok(pq.segments.filter(p => p.speed === 1).length >= 3 && pq.segments.some(p => p.speed >= 4), 'actions play at normal speed, the rest is sped up');
ok(pq.totalMs >= 6000 && pq.totalMs <= 20000, `short story is padded to at least 6 s (${pq.totalMs} ms, pad ${pq.padMs})`);
const crops = pq.segments.filter(p => p.crop);
ok(crops.length >= 1 && crops.every(p => p.crop.x >= 0 && p.crop.y >= 0 && p.crop.x + p.crop.w <= 1280 && p.crop.y + p.crop.h <= 800 && p.crop.w % 2 === 0), 'close-ups stay inside the frame, at even sizes');
const wide = planCut([{ kind: 'click', startMs: 1000, endMs: 1500, box: { x: 0, y: 0, width: 1200, height: 700 } }], 4000, { viewport: vp });
ok(!wide.segments.some(p => p.crop), 'no close-up when the element would not fit it');
const two = planCut([{ kind: 'click', startMs: 1000, endMs: 1300, box: { x: 400, y: 200, width: 100, height: 40 } }, { kind: 'fill', startMs: 1400, endMs: 1900, box: { x: 400, y: 300, width: 300, height: 40 } }], 5000, { viewport: vp });
const c2 = two.segments.find(p => p.crop)?.crop;
ok(c2 && c2.x <= 400 && c2.x + c2.w >= 700 && c2.y <= 200 && c2.y + c2.h >= 340, 'two quick actions share one close-up that holds both');
const corner = planCut([{ kind: 'click', startMs: 1000, endMs: 1300, box: { x: 0, y: 0, width: 60, height: 30 } }], 5000, { viewport: vp }).segments.find(p => p.crop)?.crop;
ok(corner?.x === 0 && corner?.y === 0, 'a close-up at the edge starts at 0, not 2');
const long = [];
for (let i = 0; i < 50; i++) long.push({ kind: i % 3 ? 'click' : 'wait', startMs: 1000 + i * 2400, endMs: 1000 + i * 2400 + (i % 3 ? 700 : 2000), box });
const pl = planCut(long, 125000, { viewport: vp });
ok(ordered(pl) && pl.totalMs <= 20000 && pl.totalMs >= 6000, `a 125 s story is cut to ${(pl.totalMs / 1000).toFixed(1)} s (6 to 20)`);
ok(pl.segments.every(p => p.speed >= 1 && p.speed <= 60) && pl.segments.at(-1).speed === 1, 'speeds stay between 1x and 60x and the final hold plays at 1x');

// Screenplay v1, checked against the rules in open-capture's screenplay contract
function screenplayProblems(sp) {
  const P = [], dims = sp.recording?.dimensions ?? {};
  const isInt = n => Number.isSafeInteger(n);
  if (sp.version !== 1) P.push('version');
  const clips = sp.edit?.clips ?? [];
  if (!clips.length) P.push('no clips');
  clips.forEach((c, i) => {
    if (!isInt(c.start_ms) || !isInt(c.end_ms) || !(c.start_ms < c.end_ms)) P.push(`clip ${i} times`);
    if (!(c.speed >= 0.1 && c.speed <= 100)) P.push(`clip ${i} speed`);
    if (i && c.start_ms < clips[i - 1].end_ms) P.push(`clip ${i} overlaps`);
  });
  const storyMs = clips.reduce((t, c) => t + (c.end_ms - c.start_ms) / c.speed, 0);
  (sp.recording?.events ?? []).forEach((e, i, a) => {
    if (!isInt(e.source_ms) || (i && e.source_ms < a[i - 1].source_ms)) P.push(`event ${i} order`);
    const pt = e.position; if (pt && !(pt.x >= 0 && pt.x <= dims.width && pt.y >= 0 && pt.y <= dims.height)) P.push(`event ${i} position`);
    if (!['move', 'click', 'double_click', 'scroll', 'drag', 'shortcut', 'typing'].includes(e.type)) P.push(`event ${i} type`);
  });
  const cam = sp.edit?.camera ?? [];
  if (cam.length && cam[0].at_ms !== 0) P.push('camera must start at 0');
  cam.forEach((k, i) => { if (!isInt(k.at_ms) || (i && k.at_ms <= cam[i - 1].at_ms) || k.at_ms > storyMs) P.push(`camera ${i} time`); if (!(k.zoom >= 1 && k.zoom <= 1000)) P.push(`camera ${i} zoom`); });
  if (!isInt(sp.edit?.cover?.at_ms) || !(sp.edit.cover.at_ms >= 0 && sp.edit.cover.at_ms < storyMs)) P.push('cover');
  if (!(isInt(sp.render?.width) && sp.render.width % 2 === 0 && isInt(sp.render.fps))) P.push('render');
  return P;
}
const fakeProofForSp = { video: 'proof.webm', viewport: vp, chapters: [] };
const sp = toScreenplay(fakeProofForSp, [...quick.slice(0, 2), { ...quick[2], text: 'ada@example.com', secret: false }, { kind: 'fill', startMs: 4500, endMs: 4800, box, secret: true, text: null }], planCut(quick, 9000, { viewport: vp }));
ok(screenplayProblems(sp).length === 0, `screenplay follows the v1 rules (${screenplayProblems(sp).join(', ') || 'no problems'})`);
ok(sp.recording.events.some(e => e.type === 'typing' && e.display.mode === 'protected') && sp.recording.events.some(e => e.display?.text === 'ada@example.com'), 'secret typing exported as protected, sample text as text');
ok(sp.edit.camera.some(k => k.zoom > 1), 'close-ups exported as camera keyframes');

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
    const dur = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(dir, f)], { encoding: 'utf8' }));
    ok(proof?.short === 'short.mp4' && existsSync(join(dir, 'short.mp4')), 'short cut made');
    const sd = existsSync(join(dir, 'short.mp4')) ? dur('short.mp4') : 0;
    ok(sd >= 6 && sd <= 21, `short cut lasts 6 to 20 s, plus the 0.6 s cover (${sd.toFixed(1)} s; full ${dur('proof.mp4').toFixed(1)} s)`);
    ok(existsSync(join(dir, 'cover.png')) && md.includes('`short.mp4`'), 'cover frame saved and short.mp4 listed in proof.md');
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

  // 3b. Screenplay export from a real recording
  const e = await record('good.json', ['--export-screenplay', '--label', 'sp']);
  const spFile = join(out, 'trial-signup', 'sp', 'screenplay.json');
  const spReal = existsSync(spFile) ? JSON.parse(readFileSync(spFile, 'utf8')) : {};
  ok(e.code === 0 && screenplayProblems(spReal).length === 0, `--export-screenplay writes a valid Screenplay v1 (${screenplayProblems(spReal).join(', ') || 'no problems'})`);
  ok((spReal.recording?.events ?? []).filter(x => x.type === 'click').length >= 3, 'the recorded clicks are in the screenplay');

  // 4. Labels keep before/after apart
  const l = await record('good.json', ['--label', 'before', '--no-video-convert']);
  ok(l.code === 0 && existsSync(join(out, 'trial-signup', 'before', 'proof.json')), 'label writes to <name>/before');

  // 4b. Stills: screenshots only, and a stitched before/after per width
  const stillOut = join(out, 'stills');
  const st1 = await record('good.json', ['--stills', '--label', 'before', '--out', stillOut]);
  const st2 = await record('good.json', ['--stills', '--label', 'after', '--out', stillOut]);
  const sdir = join(stillOut, 'trial-signup');
  ok(st1.code === 0 && st2.code === 0, `--stills records before and after (exit ${st1.code}, ${st2.code})`);
  ok(!existsSync(join(sdir, 'after', 'proof.webm')) && !existsSync(join(sdir, 'after', '.video')) && existsSync(join(sdir, 'after', 'final-w375.png')), 'no video in stills mode, screenshots still made');
  const ap = JSON.parse(readFileSync(join(sdir, 'after', 'proof.json'), 'utf8'));
  ok(ap.stills === true && ap.compare?.length === 3, `proof.json marks stills and lists 3 comparisons (${ap.compare?.length})`);
  if (ffmpeg) {
    const size = f => execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim().split(',').map(Number);
    const [cw] = size(join(sdir, 'compare-w768.png'));
    ok(cw === 2 * 768 + 72, `compare-w768.png holds both shots side by side (${cw} px wide)`);
  }
  const st3 = await record('good.json', ['--stills', '--label', 'before', '--out', stillOut]);
  ok(st3.code === 0 && !existsSync(join(sdir, 'compare-w768.png')), 'recording a new before removes the stale comparison');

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
