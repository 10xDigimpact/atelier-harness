#!/usr/bin/env node
// Builds src/data.json for one market from launch.json and that market's voice cues
// (public/voice/<market>/cues.json, written by atelier-voice's synth.mjs).
//
//   node scripts/prepare.mjs --market en-NG
//
// Exit codes: 0 written, 2 bad input.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SCENE_TYPES = ['title', 'footage', 'feature', 'cta'];
export const GAP_MS = 250;
export const LOCALISED = ['text', 'title', 'body', 'callout', 'url'];

// On-screen words can be one string (in the launch's main language) or { "en": "...", "ar": "..." }.
// For another language with no entry, the title text falls back to the spoken line and other labels are dropped.
export function localise(scene, language, main = 'en') {
  const out = { ...scene };
  const warnings = [];
  for (const k of LOCALISED) {
    const v = scene[k];
    if (v == null) continue;
    // A URL reads the same in every language, so a plain string applies everywhere.
    const val = typeof v === 'string' ? (language === main || k === 'url' ? v : null) : v[language] ?? null;
    if (val == null) { delete out[k]; warnings.push(`scene "${scene.line}": no ${language} "${k}"${k === 'text' ? ', using the spoken line' : ', left out'}`); }
    else out[k] = val;
  }
  return { scene: out, warnings };
}

export function validateLaunch(l) {
  const e = [];
  if (!l?.name || !/^[a-z0-9-]+$/.test(l.name)) e.push('"name" must be kebab-case');
  for (const k of ['bg', 'fg', 'accent']) if (!/^#[0-9a-fA-F]{6}$/.test(l?.brand?.colors?.[k] ?? '')) e.push(`"brand.colors.${k}" must be a hex colour like #1f5eff (use the tokens in docs/DESIGN.md)`);
  if (!l?.brand?.name) e.push('"brand.name" is required');
  for (const [i, sc] of (l?.scenes ?? []).entries()) for (const k of LOCALISED) {
    const v = sc?.[k];
    if (v != null && typeof v !== 'string' && (typeof v !== 'object' || !Object.keys(v).every(x => /^[a-z]{2}$/.test(x)))) e.push(`scene ${i + 1}: "${k}" must be text or { "en": "...", "ar": "..." }`);
  }
  if (!Array.isArray(l?.scenes) || !l.scenes.length) e.push('"scenes" must be a non-empty array');
  (l?.scenes ?? []).forEach((s, i) => {
    if (!SCENE_TYPES.includes(s?.type)) e.push(`scene ${i + 1}: "type" must be one of ${SCENE_TYPES.join(', ')}`);
    if (!s?.line) e.push(`scene ${i + 1}: "line" must name a line id from the voice script`);
    if (s?.type === 'footage' && !s.footage) e.push(`scene ${i + 1}: footage scenes need "footage" (a file in public/)`);
  });
  for (const [cut, lines] of Object.entries(l?.cuts ?? {})) {
    if (!/^\d+$/.test(cut)) e.push(`cut "${cut}": name cuts by their target length in seconds, e.g. "30"`);
    for (const id of lines ?? []) if (!(l.scenes ?? []).some(s => s.line === id)) e.push(`cut "${cut}": no scene uses line "${id}"`);
  }
  return e;
}

// One timeline per cut: each scene lasts as long as its voice line plus a short gap.
export function timeline(launch, cues, fps) {
  const byId = Object.fromEntries(cues.lines.map(c => [c.id, c]));
  const missing = launch.scenes.filter(s => !byId[s.line]).map(s => s.line);
  if (missing.length) throw new Error(`voice cues have no line(s): ${missing.join(', ')}. Re-run synth.mjs with a script that has them.`);
  const build = ids => {
    let at = 0;
    const scenes = launch.scenes.filter(s => ids.includes(s.line)).sort((a, b) => ids.indexOf(a.line) - ids.indexOf(b.line)).map(s => {
      const cue = byId[s.line];
      const frames = Math.max(1, Math.round((cue.endMs - cue.startMs + GAP_MS) / 1000 * fps));
      const out = { ...s, from: at, durationInFrames: frames, audio: cue.file, voiceText: cue.text, voiceMs: cue.endMs - cue.startMs };
      at += frames;
      return out;
    });
    return { scenes, durationInFrames: Math.max(at, 1) };
  };
  const all = launch.scenes.map(s => s.line);
  const cuts = { hero: build(all) };
  for (const [secs, ids] of Object.entries(launch.cuts ?? {})) {
    cuts[`cut${secs}`] = build(ids);
    const actual = cuts[`cut${secs}`].durationInFrames / fps;
    cuts[`cut${secs}`].warning = actual > Number(secs) * 1.15 ? `the ${secs} s cut runs ${actual.toFixed(1)} s; shorten its lines or drop a scene` : null;
  }
  return cuts;
}

function main() {
  const a = process.argv.slice(2);
  const market = a[a.indexOf('--market') + 1];
  if (!a.includes('--market') || !market) { console.log('Usage: prepare.mjs --market <voice folder, e.g. en-NG>'); process.exit(2); }
  const root = a.includes('--root') ? a[a.indexOf('--root') + 1] : ROOT;
  let launch, cues;
  try { launch = JSON.parse(readFileSync(join(root, 'launch.json'), 'utf8')); } catch (e) { console.error(`Could not read launch.json: ${e.message}`); process.exit(2); }
  const problems = validateLaunch(launch);
  if (problems.length) { console.error('launch.json problems:\n' + problems.map(p => '  - ' + p).join('\n')); process.exit(2); }
  const cueFile = join(root, 'public', 'voice', market, 'cues.json');
  if (!existsSync(cueFile)) { console.error(`No ${cueFile}. Generate the voice first: synth.mjs --out public/voice/${market}`); process.exit(2); }
  cues = JSON.parse(readFileSync(cueFile, 'utf8'));
  for (const s of launch.scenes) if (s.footage && !existsSync(join(root, 'public', s.footage))) { console.error(`Footage not found: public/${s.footage}`); process.exit(2); }
  const fps = launch.fps ?? 30;
  const language = cues.language ?? 'en';
  const warnings = [];
  const local = { ...launch, scenes: launch.scenes.map(s => { const r = localise(s, language, launch.language ?? 'en'); warnings.push(...r.warnings); return r.scene; }) };
  for (const w of warnings) console.log(`  ! ${w}`);
  let cuts;
  try { cuts = timeline(local, cues, fps); } catch (e) { console.error(e.message); process.exit(2); }
  const data = { market, fps, brand: launch.brand, music: launch.music ?? null, direction: cues.direction ?? 'ltr', language, voiceDir: `voice/${market}`, cuts };
  writeFileSync(join(root, 'src', 'data.json'), JSON.stringify(data, null, 2));
  for (const [id, c] of Object.entries(cuts)) {
    console.log(`  ${id}: ${(c.durationInFrames / fps).toFixed(1)} s, ${c.scenes.length} scene(s)${c.warning ? `  ! ${c.warning}` : ''}`);
  }
  console.log(`Wrote src/data.json for ${market} (${data.direction})`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
