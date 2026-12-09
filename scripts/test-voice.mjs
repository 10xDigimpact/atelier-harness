#!/usr/bin/env node
// Tests for atelier-voice: profiles, SSML and pronunciations, captions, and synth.mjs end to end
// against a local mock of the Azure and ElevenLabs APIs. Needs ffmpeg; no network, no keys.
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { loadProfiles, parseYaml, validateProfile, status } from '../skills/atelier-voice/scripts/profiles.mjs';
import { azureSsml, aliasText, captionChunks, toVtt, validateScript, chooseProvider, buildRequest, AZURE_FORMAT } from '../skills/atelier-voice/scripts/synth.mjs';

const root = new URL('..', import.meta.url).pathname;
const fx = join(root, 'tests/voice');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };
const dict = JSON.parse(readFileSync(join(fx, 'pronunciations.json'), 'utf8'));

// --- Profiles ---
const shipped = loadProfiles();
ok(shipped.length >= 12 && shipped.every(x => x.errors.length === 0), `all ${shipped.length} shipped profiles are valid`);
const markets = new Set(shipped.flatMap(x => x.profile.markets));
ok(['NG', 'KE', 'TZ', 'ZA', 'GH', 'MA', 'SA', 'AE', 'QA', 'EG'].every(m => markets.has(m)), 'profiles cover NG, KE, TZ, ZA, GH, North Africa, Gulf and Egypt');
ok(shipped.filter(x => status(x.profile) === 'needs voice').map(x => x.profile.id).sort().join() === 'en-GH-warm-female,en-MA-north-africa-female', 'markets without a provider voice are marked "needs voice", not guessed');
ok(shipped.every(x => status(x.profile) !== 'approved'), 'no shipped profile claims native approval yet');
const y = parseYaml('id: x\nmarkets: [NG, GH]   # comment\nproviders:\n  - provider: azure\n    voice: en-NG-AbeoNeural\napproved_by: null\n');
ok(y.markets.join() === 'NG,GH' && y.providers[0].voice === 'en-NG-AbeoNeural' && y.approved_by === null, 'YAML subset: inline list, comment, list of maps, null');
const bad = validateProfile({ id: 'Nigerian', language: 'english', markets: ['Nigeria'], providers: [{ provider: 'polly', voice: null }] });
ok(bad.length >= 5, `invalid profile reports id, language, accent, markets, provider, voice, licence (${bad.length} problems)`);
ok(validateProfile({ id: 'ar-EG-x-female', language: 'ar', accent: 'a', markets: ['EG'], providers: [{ provider: 'azure', voice: 'en-US-JennyNeural' }], licence: 'l' }).some(e => e.includes('not a ar voice')), 'Azure voice in the wrong language is caught');

// --- SSML and pronunciations ---
const ssml = azureSsml('Atelier Harness & Atelier <beta>', 'en-NG-EzinneNeural', dict);
ok(ssml.startsWith('<speak version="1.0" xml:lang="en-NG"><voice name="en-NG-EzinneNeural">'), 'SSML locale and voice');
ok(ssml.includes('<sub alias="at-uh-lyay harness">Atelier Harness</sub> &amp; <sub alias="at-uh-lyay">Atelier</sub> &lt;beta&gt;'), 'longest term first, no double replacement, XML escaped');
ok(azureSsml('Ledgerly', 'en-NG-EzinneNeural', dict).includes('<phoneme alphabet="ipa" ph="ˈlɛdʒərli">Ledgerly</phoneme>'), 'IPA used for Azure when given');
ok(aliasText('Try Ledgerly and Paystack, not Paystacks.', dict) === 'Try ledger lee and Pay stack, not Paystacks.', 'aliases for ElevenLabs respect word boundaries');
ok(azureSsml('جرّب Ledgerly النهارده', 'ar-EG-SalmaNeural', dict).includes('جرّب <phoneme'), 'Arabic text keeps its letters and gets the brand pronunciation');

// --- Captions ---
const ch = captionChunks('Ledgerly closes your books in a day, with Paystack payments matched for you.', 1000, 5000);
ok(ch.length === 2 && ch.every(c => c.text.length <= 42) && ch[0].startMs === 1000 && ch[1].endMs === 5000 && ch[0].endMs === ch[1].startMs, 'captions split under 42 characters and fill the line time');
ok(toVtt([{ text: 'Hello there', startMs: 0, endMs: 1500 }]).includes('00:00:00.000 --> 00:00:01.500\nHello there'), 'VTT timestamps');

// --- Script and provider selection ---
ok(validateScript({ profile: 'x', lines: [{ id: 'a', text: 't' }, { id: 'a', text: '' }] }).length === 2, 'duplicate ids and empty text rejected');
const prof = parseYaml(readFileSync(join(fx, 'profiles/en-NG-test-female.yaml'), 'utf8'));
ok(chooseProvider(prof, {})?.provider === undefined, 'no credentials, no provider');
ok(chooseProvider(prof, { ELEVENLABS_API_KEY: 'k' }).provider === 'elevenlabs', 'falls back to the next provider that has credentials');
ok(chooseProvider(prof, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope', ELEVENLABS_API_KEY: 'k' }).provider === 'azure', 'first provider in the profile wins');
const az = buildRequest(prof.providers[0], 'Hi', dict, { AZURE_SPEECH_KEY: 'k', AZURE_SPEECH_REGION: 'westeurope' });
ok(az.url === 'https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1' && az.headers['X-Microsoft-OutputFormat'] === AZURE_FORMAT && az.headers['User-Agent'], 'Azure endpoint, output format and User-Agent');
const el = buildRequest(prof.providers[1], 'Hi Atelier', dict, { ELEVENLABS_API_KEY: 'k' });
ok(el.url === 'https://api.elevenlabs.io/v1/text-to-speech/test-voice-id?output_format=mp3_44100_128' && JSON.parse(el.body).text === 'Hi at-uh-lyay', 'ElevenLabs endpoint, format and aliased text');

// --- End to end against a mock API ---
const requests = [];
const server = createServer((req, res) => {
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    requests.push({ url: req.url, headers: req.headers, body });
    const text = req.headers['content-type'] === 'application/ssml+xml' ? body.replace(/<[^>]+>/g, '') : JSON.parse(body).text;
    if (text.includes('FAIL')) { res.writeHead(401); res.end('bad key'); return; }
    const secs = Math.max(0.3, text.length * 0.04).toFixed(2);
    const mp3 = execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${secs}`, '-ac', '1', '-c:a', 'libmp3lame', '-f', 'mp3', 'pipe:1']);
    res.writeHead(200, { 'content-type': 'audio/mpeg' }); res.end(mp3);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const out = '/tmp/atelier-voice-test'; rmSync(out, { recursive: true, force: true });
const synth = join(root, 'skills/atelier-voice/scripts/synth.mjs');
const run = (args, env) => new Promise(resolve => {
  const p = spawn(process.execPath, [synth, '--profiles-dir', join(fx, 'profiles'), '--pronunciations', join(fx, 'pronunciations.json'), ...args], { env: { PATH: process.env.PATH, ...env } });
  let text = ''; p.stdout.on('data', d => text += d); p.stderr.on('data', d => text += d); p.on('close', code => resolve({ code, text }));
});
const azureEnv = { AZURE_SPEECH_KEY: 'test-key', AZURE_SPEECH_REGION: 'x', ATELIER_AZURE_TTS_URL: `${base}/cognitiveservices/v1` };

try {
  const r1 = await run(['--script', join(fx, 'en.json'), '--out', join(out, 'en')], azureEnv);
  ok(r1.code === 0, `Azure end to end (exit ${r1.code})`);
  if (r1.code) console.log(r1.text);
  const azReq = requests.filter(r => r.url === '/cognitiveservices/v1');
  ok(azReq.length === 3 && azReq.every(r => r.headers['ocp-apim-subscription-key'] === 'test-key' && r.headers['x-microsoft-outputformat'] === AZURE_FORMAT && r.headers['user-agent'] === 'atelier-voice'), 'three requests with key, format and User-Agent headers');
  ok(azReq[0].body.includes('week &amp; a weekend') && azReq[2].body.includes('<sub alias="at-uh-lyay harness">Atelier Harness</sub>'), 'requests carry escaped SSML with pronunciations');
  const cues = JSON.parse(readFileSync(join(out, 'en', 'cues.json'), 'utf8'));
  const [a, b, c] = cues.lines;
  ok(cues.lines.length === 3 && a.startMs === 0 && b.startMs >= a.endMs + 290 && c.startMs >= b.endMs + 590, 'cue times follow each line with its pause (300 ms, then 600 ms)');
  const total = Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(out, 'en', 'voice.mp3')], { encoding: 'utf8' })) * 1000);
  ok(Math.abs(total - c.endMs) < 150 && cues.direction === 'ltr', `voice.mp3 length matches the last cue (${total} vs ${c.endMs} ms)`);
  ok(readFileSync(join(out, 'en', 'captions.vtt'), 'utf8').startsWith('WEBVTT') && existsSync(join(out, 'en', 'captions.srt')), 'VTT and SRT captions written');
  const log = JSON.parse(readFileSync(join(out, 'en', 'render-log.json'), 'utf8'));
  ok(log.voice === 'en-NG-EzinneNeural' && log.provider === 'azure' && log.licence === 'test fixture' && log.approvedBy === 'test-listener', 'render log records voice, provider, licence and approval');

  const r2 = await run(['--script', join(fx, 'en.json'), '--out', join(out, 'en-11'), '--provider', 'elevenlabs'], { ELEVENLABS_API_KEY: 'el-key', ATELIER_ELEVENLABS_URL: base });
  const elReq = requests.filter(r => r.url.startsWith('/v1/text-to-speech/'));
  ok(r2.code === 0 && elReq.length === 3 && elReq[0].headers['xi-api-key'] === 'el-key' && JSON.parse(elReq[1].body).text.includes('ledger lee'), `ElevenLabs end to end with aliases (exit ${r2.code})`);

  const r3 = await run(['--script', join(fx, 'ar.json'), '--out', join(out, 'ar')], azureEnv);
  const arCues = JSON.parse(readFileSync(join(out, 'ar', 'cues.json'), 'utf8'));
  ok(r3.code === 0 && arCues.direction === 'rtl' && readFileSync(join(out, 'ar', 'captions.vtt'), 'utf8').includes('إقفال'), `Arabic: right-to-left cues and Arabic captions (exit ${r3.code})`);

  mkdirSync('/tmp/atelier-voice-fx', { recursive: true });
  writeFileSync('/tmp/atelier-voice-fx/draft.json', JSON.stringify({ profile: 'en-KE-draft-female', lines: [{ id: 'a', text: 'Hello' }] }));
  const r4 = await run(['--script', '/tmp/atelier-voice-fx/draft.json', '--out', join(out, 'draft')], azureEnv);
  ok(r4.code === 2 && r4.text.includes('experimental'), 'unapproved profile refused without --allow-experimental');
  const r5 = await run(['--script', '/tmp/atelier-voice-fx/draft.json', '--out', join(out, 'draft'), '--allow-experimental'], azureEnv);
  ok(r5.code === 0 && r5.text.includes('draft only'), 'allowed as a draft with a warning');
  const r6 = await run(['--script', join(fx, 'en.json'), '--out', join(out, 'nokey')], {});
  ok(r6.code === 2 && r6.text.includes('AZURE_SPEECH_KEY'), 'missing credentials explained, exit 2');
  writeFileSync('/tmp/atelier-voice-fx/fail.json', JSON.stringify({ profile: 'en-NG-test-female', lines: [{ id: 'a', text: 'FAIL please' }] }));
  const r7 = await run(['--script', '/tmp/atelier-voice-fx/fail.json', '--out', join(out, 'fail')], azureEnv);
  ok(r7.code === 1 && r7.text.includes('401'), 'provider error reported with status, exit 1');
  const r8 = await run(['--script', join(fx, 'en.json'), '--dry-run'], {});
  ok(r8.code === 0 && r8.text.includes('Ocp-Apim-Subscription-Key: <AZURE_SPEECH_KEY>') && !r8.text.includes('test-key'), 'dry run prints requests without keys');
} finally { server.close(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
