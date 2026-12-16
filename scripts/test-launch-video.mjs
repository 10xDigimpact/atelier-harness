#!/usr/bin/env node
// Self-test for the atelier-launch-video template. Copies the template to a temp folder,
// generates footage and voice with ffmpeg (no keys, no network), prepares English and Arabic
// timelines, renders the hero, a 9:16 cut and the stills, and checks them with ffprobe.
//   node scripts/test-launch-video.mjs [--browser /path/to/chrome] [--install]
// --install runs `npm ci` in the copy (CI); otherwise it reuses the template's node_modules.

import { cpSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const tpl = join(root, 'skills/atelier-launch-video/template');
const dir = '/tmp/atelier-launch-test';
const args = process.argv.slice(2);
const browser = args.includes('--browser') ? args[args.indexOf('--browser') + 1] : null;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const secs = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }));

rmSync(dir, { recursive: true, force: true });
cpSync(tpl, dir, { recursive: true, filter: s => !s.includes('/node_modules') && !s.includes('/out/') });
if (args.includes('--install')) execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' });
else symlinkSync(join(tpl, 'node_modules'), join(dir, 'node_modules'));

// Footage: two synthetic screen recordings.
mkdirSync(join(dir, 'public/footage'), { recursive: true });
ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x800:rate=30:duration=8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', join(dir, 'public/footage/close.mp4'));
ff('-f', 'lavfi', '-i', 'smptebars=size=1280x800:rate=30:duration=8', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'veryfast', join(dir, 'public/footage/feeds.mp4'));

// Voice in the shape synth.mjs writes: one MP3 per line and cues.json.
function voice(market, language, direction, lines) {
  const out = join(dir, 'public/voice', market); mkdirSync(out, { recursive: true });
  let t = 0; const cues = [];
  lines.forEach(([id, text, s], i) => {
    const file = `line-${String(i + 1).padStart(2, '0')}-${id}.mp3`;
    ff('-f', 'lavfi', '-i', `sine=frequency=${300 + i * 80}:duration=${s}`, '-ac', '1', '-c:a', 'libmp3lame', join(out, file));
    const d = Math.round(secs(join(out, file)) * 1000);
    cues.push({ id, text, file, startMs: t, endMs: t + d }); t += d + 300;
  });
  writeFileSync(join(out, 'cues.json'), JSON.stringify({ profile: `${market}-test`, language, direction, durationMs: t - 300, lines: cues }));
  writeFileSync(join(out, 'captions.srt'), '1\n00:00:00,000 --> 00:00:01,000\ntest\n');
  writeFileSync(join(out, 'render-log.json'), JSON.stringify({ profile: `${market}-test`, provider: 'test', voice: 'sine', licence: 'test fixture' }));
}
voice('en-NG', 'en', 'ltr', [['hook', "Month-end shouldn't take a week and a weekend.", 1.6], ['answer', 'Ledgerly closes your books in a day.', 2.0], ['feature-feeds', 'Paystack and bank transactions reconcile themselves, every morning.', 2.2], ['cta', 'Start free at ledgerly dot com.', 1.4]]);
voice('ar-EG', 'ar', 'rtl', [['hook', 'إقفال الحسابات مش لازم ياخد أسبوع.', 1.6], ['answer', 'ليدجرلي بيقفل حساباتك في يوم واحد.', 1.8], ['feature-feeds', 'مدفوعاتك والبنك بيتطابقوا لوحدهم.', 1.8], ['cta', 'جرّب ليدجرلي النهارده.', 1.2]]);

// --- prepare.mjs ---
const { validateLaunch, timeline, localise, GAP_MS } = await import(join(dir, 'scripts/prepare.mjs'));
const launch = JSON.parse(readFileSync(join(dir, 'launch.json'), 'utf8'));
// Give the Arabic market its own hook title; leave the rest English-only to test the fallback.
launch.scenes[0].text = { en: launch.scenes[0].text, ar: 'الإقفال الشهري في يوم واحد.' };
writeFileSync(join(dir, 'launch.json'), JSON.stringify(launch, null, 2));
const l1 = localise(launch.scenes[0], 'ar');
ok(l1.scene.text === 'الإقفال الشهري في يوم واحد.' && !l1.warnings.length, 'on-screen text picked by language');
const l2 = localise(launch.scenes[1], 'ar');
ok(l2.scene.callout === undefined && l2.warnings.some(w => w.includes('callout')), 'English-only label left out of the Arabic cut, with a warning');
const l3 = localise({ line: 'cta', type: 'cta', text: 'Close your books in a day.' }, 'ar');
ok(l3.scene.text === undefined && l3.warnings[0].includes('using the spoken line'), 'English-only title falls back to the spoken Arabic line');
ok(validateLaunch({ ...launch, scenes: [{ line: 'hook', type: 'title', text: { english: 'x' } }] }).some(e => e.includes('"text" must be text or')), 'bad language key rejected');
ok(validateLaunch(launch).length === 0, 'example launch.json is valid');
const bad = validateLaunch({ name: 'Bad Name', brand: { colors: { bg: 'black' } }, scenes: [{ type: 'slide' }], cuts: { short: ['nope'] } });
ok(bad.some(e => e.includes('kebab')) && bad.some(e => e.includes('brand.colors.bg')) && bad.some(e => e.includes('"type"')) && bad.some(e => e.includes('no scene uses line "nope"')), 'invalid launch.json: name, colours, scene type and cut lines reported');
const cues = JSON.parse(readFileSync(join(dir, 'public/voice/en-NG/cues.json'), 'utf8'));
const tl = timeline(launch, cues, 30);
const hook = cues.lines[0];
ok(tl.hero.scenes[0].durationInFrames === Math.round((hook.endMs - hook.startMs + GAP_MS) / 1000 * 30), 'each scene lasts its voice line plus a short gap');
ok(tl.hero.scenes.every((s, i, a) => i === 0 || s.from === a[i - 1].from + a[i - 1].durationInFrames), 'scenes play back to back');
ok(Object.keys(tl).sort().join() === 'cut15,cut30,hero' && tl.cut15.scenes.map(s => s.line).join() === 'hook,answer,cta', 'hero plus a timeline per cut, in the cut\'s order');
let threw = ''; try { timeline(launch, { lines: cues.lines.slice(0, 2) }, 30); } catch (e) { threw = e.message; }
ok(threw.includes('feature-feeds'), 'missing voice line named');
const p = spawnSync(process.execPath, [join(dir, 'scripts/prepare.mjs'), '--market', 'fr-FR'], { encoding: 'utf8' });
ok(p.status === 2 && p.stderr.includes('Generate the voice first'), 'market without voice exits 2 with the next step');

// --- script gate: no script, a draft, an approved script, and "auto" mode ---
const { scriptGate } = await import(join(dir, 'scripts/gate.mjs'));
const scriptMd = (market, status, by = '') => `# Launch script: month-end-close\n\nStatus: ${status}\nMarket: ${market}\nApproved by: ${by}\n`;
ok(!scriptGate(dir, 'en-NG').ok && scriptGate(dir, 'en-NG').message.includes('no script'), 'no script: the gate refuses and says to write one');
mkdirSync(join(dir, 'script'), { recursive: true });
writeFileSync(join(dir, 'script/en-NG.md'), scriptMd('en-NG', 'draft'));
ok(!scriptGate(dir, 'en-NG').ok && scriptGate(dir, 'en-NG').message.includes('not approved'), 'draft script: the gate refuses by default');
const blockedRun = spawnSync(process.execPath, [join(dir, 'scripts/render.mjs'), '--market', 'en-NG', '--only', 'thumbnail'], { cwd: dir, encoding: 'utf8' });
ok(blockedRun.status === 2 && blockedRun.stderr.includes('not approved') && !existsSync(join(dir, 'out/en-NG')), `render.mjs refuses a draft and renders nothing (exit ${blockedRun.status})`);
writeFileSync(join(dir, 'script/en-NG.md'), scriptMd('en-NG', 'approved'));
ok(!scriptGate(dir, 'en-NG').ok, '"approved" without "Approved by:" still refuses');
mkdirSync(join(dir, '.atelier'), { recursive: true });
writeFileSync(join(dir, '.atelier/config.json'), JSON.stringify({ launchScript: 'auto' }));
writeFileSync(join(dir, 'script/en-NG.md'), scriptMd('en-NG', 'draft'));
const auto = scriptGate(dir, 'en-NG');
ok(auto.ok && auto.status === 'draft' && auto.mode === 'auto' && auto.note.includes('unapproved'), '"launchScript": "auto" lets a draft through and says so');
rmSync(join(dir, '.atelier'), { recursive: true, force: true });
writeFileSync(join(dir, 'script/en-NG.md'), scriptMd('en-NG', 'approved', 'Ada Obi'));
writeFileSync(join(dir, 'script/ar-EG.md'), scriptMd('ar-EG', 'approved', 'Ada Obi'));
ok(scriptGate(dir, 'en-NG').ok && scriptGate(dir, 'en-NG').approvedBy === 'Ada Obi', 'approved with a name: the gate opens');

// --- render.mjs: English hero + 9:16 cut + stills; Arabic hero + thumbnail ---
const render = (market, only) => spawnSync(process.execPath, [join(dir, 'scripts/render.mjs'), '--market', market, '--only', only, ...(browser ? ['--browser', browser] : [])], { cwd: dir, encoding: 'utf8', timeout: 900000 });
const en = render('en-NG', 'hero-16x9,cut15-9x16,thumbnail');
if (en.status !== 0) console.log(en.stdout, en.stderr);
ok(en.status === 0, `English renders pass their checks (exit ${en.status})`);
const log = existsSync(join(dir, 'out/en-NG/render-log.json')) ? JSON.parse(readFileSync(join(dir, 'out/en-NG/render-log.json'), 'utf8')) : { files: [] };
const hero = log.files.find(f => f.id === 'hero-16x9');
const vert = log.files.find(f => f.id === 'cut15-9x16');
ok(hero?.width === 1920 && hero?.height === 1080 && hero?.audio && Math.abs(hero.seconds - tl.hero.durationInFrames / 30) < 0.5, `hero 1920x1080 with audio, ${hero?.seconds} s`);
ok(vert?.width === 1080 && vert?.height === 1920 && vert?.audio && vert.seconds < hero.seconds, `15 s cut at 9:16 with audio, ${vert?.seconds} s`);
ok(['thumbnail.png', 'still-1.png', 'still-2.png', 'still-3.png', 'captions.srt'].every(f => existsSync(join(dir, 'out/en-NG', f))), 'thumbnail, three stills and captions in out/en-NG');
ok(log.voice?.licence === 'test fixture' && log.remotion === '4.0.549' && log.review.includes('human approval'), 'render log carries the voice licence, Remotion version and review rule');
ok(log.script?.status === 'approved' && log.script?.approvedBy === 'Ada Obi' && log.script?.mode === 'approve', 'render log records the approved script and who approved it');
const ar = render('ar-EG', 'hero-16x9,thumbnail');
if (ar.status !== 0) console.log(ar.stdout, ar.stderr);
const arData = JSON.parse(readFileSync(join(dir, 'src/data.json'), 'utf8'));
ok(ar.status === 0 && arData.direction === 'rtl' && existsSync(join(dir, 'out/ar-EG/hero-16x9.mp4')), `Arabic renders right-to-left (exit ${ar.status})`);
const arScenes = arData.cuts.hero.scenes;
ok(arScenes[0].text === 'الإقفال الشهري في يوم واحد.' && arScenes[3].text === undefined && arScenes[3].url === 'ledgerly.com' && !JSON.stringify(arScenes).includes('One-click close'), 'Arabic timeline carries no English on-screen text');

console.log(`\nOutputs to look at: ${dir}/out`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
