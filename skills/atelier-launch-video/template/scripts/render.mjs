#!/usr/bin/env node
// Renders every cut for one or more markets, plus a thumbnail and three stills, then checks
// each video (size, length, audio) and writes a render log.
//
//   node scripts/render.mjs --market en-NG
//   node scripts/render.mjs --markets en-NG,ar-EG --browser /usr/bin/google-chrome
//   node scripts/render.mjs --market en-NG --only hero-16x9,thumbnail
//
// Output: out/<market>/<composition>.mp4, thumbnail.png, still-1..3.png, captions.srt/.vtt,
// render-log.json. Exit codes: 0 rendered and checked, 1 a render or check failed, 2 bad input
// or a script that isn't approved (scripts/gate.mjs).

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scriptGate } from './gate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2);
const arg = k => (a.includes(k) ? a[a.indexOf(k) + 1] : null);
const markets = (arg('--markets') ?? arg('--market') ?? '').split(',').filter(Boolean);
if (!markets.length) { console.log('Usage: render.mjs (--market M | --markets A,B) [--only ID,ID] [--browser PATH]'); process.exit(2); }
const only = arg('--only')?.split(',') ?? null;
const browser = arg('--browser') ?? process.env.ATELIER_BROWSER ?? null;
const SIZES = { '16x9': [1920, 1080], '1x1': [1080, 1080], '9x16': [1080, 1920] };

const remotion = (...args) => execFileSync(join(ROOT, 'node_modules', '.bin', 'remotion'),
  [...args, '--log=error', ...(browser ? ['--browser-executable', browser] : [])], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height:format=duration', '-of', 'json', f], { encoding: 'utf8' }));

// Every market's script must be approved (or the project renders drafts) before anything renders.
const gates = Object.fromEntries(markets.map(m => [m, scriptGate(ROOT, m)]));
const blocked = markets.filter(m => !gates[m].ok);
if (blocked.length) { for (const m of blocked) console.error(gates[m].message); process.exit(2); }
for (const m of markets) if (gates[m].note) console.log(`! ${m}: ${gates[m].note}`);

let failed = 0;
for (const market of markets) {
  console.log(`\n${market}`);
  try { console.log(execFileSync(process.execPath, [join(ROOT, 'scripts', 'prepare.mjs'), '--market', market], { encoding: 'utf8' }).trimEnd()); }
  catch (e) { console.error(String(e.stderr || e.message)); failed++; continue; }
  const data = JSON.parse(readFileSync(join(ROOT, 'src', 'data.json'), 'utf8'));
  const out = join(ROOT, 'out', market);
  mkdirSync(out, { recursive: true });
  const ids = ['hero-16x9', ...Object.keys(data.cuts).filter(c => c !== 'hero').flatMap(c => [`${c}-1x1`, `${c}-9x16`])];
  const files = [];

  for (const id of ids.filter(i => !only || only.includes(i))) {
    const cut = id.replace(/-(16x9|1x1|9x16)$/, '');
    const [w, h] = SIZES[id.match(/(16x9|1x1|9x16)$/)[1]];
    const file = join(out, `${id}.mp4`);
    try {
      remotion('render', 'src/index.ts', id, file, '--codec=h264', '--crf=20');
      const p = probe(file);
      const v = p.streams.find(s => s.codec_type === 'video');
      const hasAudio = p.streams.some(s => s.codec_type === 'audio');
      const secs = Number(p.format.duration);
      const want = data.cuts[cut].durationInFrames / data.fps;
      const problems = [];
      if (v?.width !== w || v?.height !== h) problems.push(`size ${v?.width}x${v?.height}, expected ${w}x${h}`);
      if (v?.codec_name !== 'h264') problems.push(`codec ${v?.codec_name}`);
      if (!hasAudio) problems.push('no audio track');
      if (Math.abs(secs - want) > 0.5) problems.push(`${secs.toFixed(2)} s, expected ${want.toFixed(2)} s`);
      console.log(`  ${problems.length ? '✗' : '✓'} ${id}.mp4  ${w}x${h}, ${secs.toFixed(1)} s${problems.length ? `  (${problems.join('; ')})` : ''}`);
      if (problems.length) failed++;
      files.push({ id, file: `${id}.mp4`, width: w, height: h, seconds: Number(secs.toFixed(2)), audio: hasAudio, problems });
    } catch (e) { console.error(`  ✗ ${id}: ${String(e.stderr || e.message).split('\n').filter(Boolean).slice(-3).join(' ')}`); failed++; }
  }

  if (!only || only.includes('thumbnail')) {
    try {
      remotion('still', 'src/index.ts', 'thumbnail', join(out, 'thumbnail.png'));
      const total = data.cuts.hero.durationInFrames;
      [0.25, 0.5, 0.75].forEach((f, i) => remotion('still', 'src/index.ts', 'hero-16x9', join(out, `still-${i + 1}.png`), `--frame=${Math.floor(total * f)}`));
      console.log('  ✓ thumbnail.png, still-1..3.png');
      files.push({ id: 'thumbnail', file: 'thumbnail.png' }, ...[1, 2, 3].map(i => ({ id: `still-${i}`, file: `still-${i}.png` })));
    } catch (e) { console.error(`  ✗ stills: ${String(e.stderr || e.message).split('\n').filter(Boolean).slice(-3).join(' ')}`); failed++; }
  }

  const voiceDir = join(ROOT, 'public', 'voice', market);
  for (const f of ['captions.srt', 'captions.vtt']) if (existsSync(join(voiceDir, f))) copyFileSync(join(voiceDir, f), join(out, f));
  const voiceLog = existsSync(join(voiceDir, 'render-log.json')) ? JSON.parse(readFileSync(join(voiceDir, 'render-log.json'), 'utf8')) : null;
  const pkg = JSON.parse(readFileSync(join(ROOT, 'node_modules', 'remotion', 'package.json'), 'utf8'));
  writeFileSync(join(out, 'render-log.json'), JSON.stringify({
    renderedAt: new Date().toISOString(), market, direction: data.direction, remotion: pkg.version,
    script: { file: gates[market].file, status: gates[market].status, approvedBy: gates[market].approvedBy, mode: gates[market].mode },
    voice: voiceLog, music: data.music, files,
    review: 'Watch every cut with sound and muted, check captions and pronunciation, then get human approval. Never publish automatically.',
  }, null, 2));
}
console.log(failed ? `\n${failed} problem(s)` : '\nAll renders checked. Now watch them: a person approves before anything is published.');
process.exit(failed ? 1 : 0);
