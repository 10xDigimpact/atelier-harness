#!/usr/bin/env node
// atelier-voice: voiceover generator
//
// Turns a voice script (one JSON file per market) into narration for a launch video:
// one MP3 per line, the joined voice.mp3, cue timings for the video, captions (VTT and SRT),
// and a render log with the voice, provider and licence. Pronunciations come from one shared
// dictionary so every voice says product and brand names the same way.
//
//   node synth.mjs --script launch/q3-billing/voice/en-NG.json --out launch/q3-billing/voice/out/en-NG
//   node synth.mjs --script ... --dry-run          # print the requests; call nothing
//
// Options:
//   --script FILE           voice script (format: reference/voice-script.md)
//   --out DIR               output folder
//   --pronunciations FILE   default: launch/pronunciations.json if it exists
//   --provider NAME         force azure or elevenlabs (default: first in the profile with credentials)
//   --allow-experimental    use a profile no native speaker has approved yet (drafts only)
//   --dry-run               print what would be sent; no network, no files
//
// Credentials come from the environment only: AZURE_SPEECH_KEY and AZURE_SPEECH_REGION,
// or ELEVENLABS_API_KEY. Needs ffmpeg and ffprobe to measure and join the audio.
//
// Exit codes: 0 done, 1 a provider call failed, 2 bad input or missing credentials.

import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { loadProfile, status } from './profiles.mjs';

export const AZURE_FORMAT = 'audio-48khz-192kbitrate-mono-mp3';
export const ELEVEN_FORMAT = 'mp3_44100_128';
export const ELEVEN_MODEL = 'eleven_multilingual_v2';
export const CAPTION_CHARS = 42;

const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const re = w => new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');

// Longest terms first so "Atelier Harness" wins over "Atelier".
const terms = dict => Object.entries(dict ?? {}).sort((a, b) => b[0].length - a[0].length);

export function azureSsml(text, voice, dict) {
  const locale = voice.split('-').slice(0, 2).join('-');
  let body = xml(text);
  for (const [term, p] of terms(dict)) {
    const t = xml(term);
    const tag = p.ipa ? `<phoneme alphabet="ipa" ph="${xml(p.ipa)}">${t}</phoneme>` : p.alias ? `<sub alias="${xml(p.alias)}">${t}</sub>` : null;
    // Placeholders keep an earlier replacement from being matched again.
    if (tag) body = body.replace(re(t), `\u0000${Buffer.from(tag).toString('base64')}\u0000`);
  }
  body = body.replace(/\u0000([^\u0000]+)\u0000/g, (_, b) => Buffer.from(b, 'base64').toString());
  return `<speak version="1.0" xml:lang="${locale}"><voice name="${xml(voice)}">${body}</voice></speak>`;
}

export function aliasText(text, dict) {
  let out = text;
  for (const [term, p] of terms(dict)) if (p.alias) out = out.replace(re(term), p.alias);
  return out;
}

export function captionChunks(text, startMs, endMs, max = CAPTION_CHARS) {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks = [];
  let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max) { chunks.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) chunks.push(cur);
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
  let t = startMs;
  return chunks.map((c, i) => {
    const end = i === chunks.length - 1 ? endMs : Math.round(t + (endMs - startMs) * c.length / total);
    const out = { text: c, startMs: Math.round(t), endMs: end };
    t = end;
    return out;
  });
}

const stamp = (ms, sep) => {
  const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = Math.round(ms % 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(f).padStart(3, '0')}`;
};

export function toVtt(cues) {
  return 'WEBVTT\n\n' + cues.flatMap(c => captionChunks(c.text, c.startMs, c.endMs)).map((k, i) => `${i + 1}\n${stamp(k.startMs, '.')} --> ${stamp(k.endMs, '.')}\n${k.text}\n`).join('\n');
}
export function toSrt(cues) {
  return cues.flatMap(c => captionChunks(c.text, c.startMs, c.endMs)).map((k, i) => `${i + 1}\n${stamp(k.startMs, ',')} --> ${stamp(k.endMs, ',')}\n${k.text}\n`).join('\n');
}

export function validateScript(s) {
  const e = [];
  if (!s?.profile) e.push('"profile" is required (an id from profiles/)');
  if (!Array.isArray(s?.lines) || !s.lines.length) e.push('"lines" must be a non-empty array');
  const ids = new Set();
  (s?.lines ?? []).forEach((l, i) => {
    if (!l?.id || !/^[a-z0-9-]+$/.test(l.id)) e.push(`line ${i + 1}: "id" must be kebab-case`);
    if (ids.has(l?.id)) e.push(`line ${i + 1}: duplicate id "${l.id}"`); ids.add(l?.id);
    if (!l?.text || typeof l.text !== 'string') e.push(`line ${i + 1}: "text" is required`);
    else if (l.text.length > 600) e.push(`line ${i + 1}: keep each line under 600 characters`);
  });
  return e;
}

export function chooseProvider(profile, env, forced) {
  const ok = {
    azure: () => (env.AZURE_SPEECH_KEY && (env.AZURE_SPEECH_REGION || env.ATELIER_AZURE_TTS_URL)),
    elevenlabs: () => env.ELEVENLABS_API_KEY,
  };
  for (const p of profile.providers) {
    if (forced && p.provider !== forced) continue;
    if (p.voice && ok[p.provider]?.()) return p;
  }
  return null;
}

export function buildRequest(provider, text, dict, env) {
  if (provider.provider === 'azure') {
    const url = env.ATELIER_AZURE_TTS_URL ?? `https://${env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`;
    return { url, method: 'POST', headers: {
      'Ocp-Apim-Subscription-Key': env.AZURE_SPEECH_KEY ?? '<AZURE_SPEECH_KEY>',
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': AZURE_FORMAT,
      'User-Agent': 'atelier-voice',
    }, body: azureSsml(text, provider.voice, dict) };
  }
  const base = env.ATELIER_ELEVENLABS_URL ?? 'https://api.elevenlabs.io';
  return { url: `${base}/v1/text-to-speech/${encodeURIComponent(provider.voice)}?output_format=${ELEVEN_FORMAT}`, method: 'POST', headers: {
    'xi-api-key': env.ELEVENLABS_API_KEY ?? '<ELEVENLABS_API_KEY>',
    'Content-Type': 'application/json',
    'Accept': 'audio/mpeg',
  }, body: JSON.stringify({ text: aliasText(text, dict), model_id: provider.model ?? ELEVEN_MODEL }) };
}

const durationMs = f => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim()) * 1000);

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || !a.script || (!a.out && !a['dry-run'])) {
    console.log('Usage: synth.mjs --script FILE --out DIR [--pronunciations FILE] [--provider azure|elevenlabs] [--allow-experimental] [--dry-run]');
    process.exit(a.help ? 0 : 2);
  }
  let script, profile, dict = {};
  try { script = JSON.parse(readFileSync(a.script, 'utf8')); } catch (e) { console.error(`Could not read ${a.script}: ${e.message}`); process.exit(2); }
  const problems = validateScript(script);
  if (problems.length) { console.error('Voice script problems:\n' + problems.map(p => '  - ' + p).join('\n')); process.exit(2); }
  try { profile = loadProfile(script.profile, a['profiles-dir']); } catch (e) { console.error(e.message); process.exit(2); }
  const dictFile = a.pronunciations ?? (existsSync('launch/pronunciations.json') ? 'launch/pronunciations.json' : null);
  if (dictFile) { try { dict = JSON.parse(readFileSync(dictFile, 'utf8')); } catch (e) { console.error(`Could not read ${dictFile}: ${e.message}`); process.exit(2); } }

  const st = status(profile);
  if (st === 'needs voice') { console.error(`Profile ${profile.id} has no voice yet. Pick one and fill in "voice" (see profiles/README.md).`); process.exit(2); }
  if (st === 'experimental' && !a['allow-experimental']) {
    console.error(`Profile ${profile.id} is experimental: no native speaker has approved it. Get approval, or pass --allow-experimental for a draft.`);
    process.exit(2);
  }

  const env = process.env;
  const provider = a['dry-run'] ? (profile.providers.find(p => p.voice && (!a.provider || p.provider === a.provider))) : chooseProvider(profile, env, a.provider);
  if (!provider) {
    console.error(`No usable provider for ${profile.id}. Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION, or ELEVENLABS_API_KEY, for one of: ${profile.providers.map(p => `${p.provider}${p.voice ? '' : ' (no voice set)'}`).join(', ')}.`);
    process.exit(2);
  }

  if (a['dry-run']) {
    for (const l of script.lines) {
      const r = buildRequest(provider, l.text, dict, {});
      console.log(`# ${l.id}\n${r.method} ${r.url}\n${Object.entries(r.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${r.body}\n`);
    }
    process.exit(0);
  }

  const out = resolve(a.out);
  mkdirSync(out, { recursive: true });
  const pause = Math.max(0, Number(script.pauseMs ?? 350));
  const cues = [];
  let t = 0;
  for (const [i, l] of script.lines.entries()) {
    const r = buildRequest(provider, l.text, dict, env);
    let res;
    try { res = await fetch(r.url, { method: r.method, headers: r.headers, body: r.body }); }
    catch (e) { console.error(`${l.id}: request failed: ${e.message}`); process.exit(1); }
    if (!res.ok) { console.error(`${l.id}: ${provider.provider} returned ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(1); }
    const file = join(out, `line-${String(i + 1).padStart(2, '0')}-${l.id}.mp3`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    const d = durationMs(file);
    cues.push({ id: l.id, text: l.text, file, startMs: t, endMs: t + d });
    t += d + (l.pauseAfterMs ?? pause);
    console.log(`  ✓ ${l.id} (${(d / 1000).toFixed(1)} s)`);
  }

  // Join the lines with silence between them, at one sample rate.
  const inputs = [], filters = [];
  cues.forEach((c, i) => {
    inputs.push('-i', c.file);
    const gap = i < cues.length - 1 ? (script.lines[i].pauseAfterMs ?? pause) / 1000 : 0;
    filters.push(`[${i}:a]aresample=48000,apad=pad_dur=${gap}[a${i}]`);
  });
  const concat = `${filters.join(';')};${cues.map((_, i) => `[a${i}]`).join('')}concat=n=${cues.length}:v=0:a=1[out]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', concat, '-map', '[out]', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', join(out, 'voice.mp3')]);

  const total = durationMs(join(out, 'voice.mp3'));
  const cueDoc = { profile: profile.id, language: profile.language, direction: profile.language === 'ar' ? 'rtl' : 'ltr', durationMs: total,
    lines: cues.map(({ file, ...c }) => ({ ...c, file: file.split('/').pop() })) };
  writeFileSync(join(out, 'cues.json'), JSON.stringify(cueDoc, null, 2));
  writeFileSync(join(out, 'captions.vtt'), toVtt(cues));
  writeFileSync(join(out, 'captions.srt'), toSrt(cues));
  const log = { renderedAt: new Date().toISOString(), profile: profile.id, status: st, approvedBy: profile.approved_by ?? null,
    provider: provider.provider, voice: provider.voice, model: provider.provider === 'elevenlabs' ? (provider.model ?? ELEVEN_MODEL) : null,
    format: provider.provider === 'azure' ? AZURE_FORMAT : ELEVEN_FORMAT, licence: profile.licence, pronunciations: dictFile, script: a.script };
  writeFileSync(join(out, 'render-log.json'), JSON.stringify(log, null, 2));
  console.log(`\nVoice: ${profile.id} via ${provider.provider} (${provider.voice}), ${(total / 1000).toFixed(1)} s → ${out}`);
  if (st === 'experimental') console.log('! Experimental profile: draft only. A native speaker must approve it before a launch.');
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--dry-run', '--allow-experimental'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch(e => { console.error(e.stack || e.message); process.exit(2); });
