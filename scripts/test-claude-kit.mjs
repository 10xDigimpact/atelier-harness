#!/usr/bin/env node
// Tests for scripts/build-claude-kit.mjs: every skill packs into a .skill file Claude can
// read (skill folder at the top, a short YAML-safe description, text only), the project kit
// ships every file its instructions name, and the build gives the same bytes every time.

import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { zip, buildSkills, buildProject, buildStarter, withDescription, DESCRIPTION_LIMIT, PROJECT_FILES, STARTER } from './build-claude-kit.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}${!c && d ? `\n    ${d}` : ''}`); };
const unzipList = (f) => execFileSync('unzip', ['-Z1', f], { encoding: 'utf8' }).split('\n').filter(Boolean);
const unzipRead = (f, entry) => execFileSync('unzip', ['-p', f, entry], { encoding: 'utf8' });

// ---- The zip writer makes archives standard tools read --------------------------------
{
  const tmp = mkdtempSync(join(tmpdir(), 'kit-zip-'));
  const f = join(tmp, 't.zip');
  const big = 'Atelier '.repeat(5000);
  writeFileSync(f, zip([{ name: 'a/one.md', data: Buffer.from('# One\n') }, { name: 'a/b/two.md', data: Buffer.from(big) }]));
  ok(spawnSync('unzip', ['-t', '-q', f]).status === 0, 'unzip -t accepts the archive (CRCs and sizes right)');
  ok(JSON.stringify(unzipList(f)) === JSON.stringify(['a/one.md', 'a/b/two.md']), 'entries keep their names and order');
  ok(unzipRead(f, 'a/b/two.md') === big, 'content round-trips through deflate');
  ok(zip([{ name: 'x', data: Buffer.from('y') }]).equals(zip([{ name: 'x', data: Buffer.from('y') }])), 'the same input gives the same bytes');
  rmSync(tmp, { recursive: true, force: true });
}

// ---- The real build -----------------------------------------------------------------
const out = mkdtempSync(join(tmpdir(), 'kit-out-'));
const build = (dir) => spawnSync(process.execPath, [join(ROOT, 'scripts/build-claude-kit.mjs'), '--out', dir], { encoding: 'utf8' });
const b = build(out);
ok(b.status === 0, 'the kit builds', b.stderr);

const skillNames = readdirSync(join(ROOT, 'skills')).filter(n => { try { readFileSync(join(ROOT, 'skills', n, 'SKILL.md')); return true; } catch { return false; } }).sort();
const files = readdirSync(join(out, 'skills')).sort();
ok(JSON.stringify(files) === JSON.stringify(skillNames.map(n => `${n}.skill`)), `one .skill file per skill (${files.length})`);

for (const n of skillNames) {
  const f = join(out, 'skills', `${n}.skill`);
  const entries = unzipList(f);
  ok(entries.every(e => e.startsWith(`${n}/`)) && entries.includes(`${n}/SKILL.md`), `${n}: the skill folder is the archive's top level, with SKILL.md in it`);
  ok(entries.every(e => /\.(md|ya?ml)$/.test(e)), `${n}: text only (no scripts)`);
  const md = unzipRead(f, `${n}/SKILL.md`);
  const fm = md.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '';
  const name = fm.match(/^name: (.*)$/m)?.[1];
  const desc = fm.match(/^description: (.*)$/m)?.[1] ?? '';
  ok(name === n, `${n}: frontmatter name matches the folder`);
  ok(desc.length > 40 && desc.length <= DESCRIPTION_LIMIT, `${n}: description is ${desc.length} characters (claude.ai allows ${DESCRIPTION_LIMIT})`);
  ok(!/: | #/.test(desc), `${n}: description is a plain YAML value`);
  ok(/\bUse (for|when|before|after|on|with)\b/.test(desc), `${n}: description says when to use it`);
  ok(md.replace(/^---\n[\s\S]*?\n---\n/, '') === readFileSync(join(ROOT, 'plugin/skills', n, 'SKILL.md'), 'utf8').replace(/^---\n[\s\S]*?\n---\n/, ''), `${n}: body is the directory edition's, unchanged`);
}

// ---- The project kit ------------------------------------------------------------------
{
  const f = join(out, 'atelier-design-project.zip');
  const entries = unzipList(f);
  ok(entries.includes('atelier-design-project/instructions.md') && entries.includes('atelier-design-project/README.md'), 'project kit has the instructions and a README');
  for (const [, as] of PROJECT_FILES) ok(entries.includes(`atelier-design-project/knowledge/${as}`), `project kit ships knowledge/${as}`);
  const instructions = unzipRead(f, 'atelier-design-project/instructions.md');
  ok(instructions.length < 8000, `instructions are ${instructions.length} characters, short enough to paste`);
  const all = entries.filter(e => e.endsWith('.md')).map(e => unzipRead(f, e)).join('\n');
  ok(!/lorem ipsum/i.test(all.replace(/"Lorem ipsum"|lorem ipsum or/gi, '')), 'no placeholder copy in the kit');
  const readme = unzipRead(f, 'atelier-design-project/README.md');
  ok(readme.includes(JSON.parse(readFileSync(join(ROOT, '.claude-plugin/plugin.json'), 'utf8')).version), 'README names the version');
}

// ---- Same bytes on a second build -----------------------------------------------------
{
  const again = mkdtempSync(join(tmpdir(), 'kit-again-'));
  build(again);
  const same = [...files.map(f => `skills/${f}`), 'atelier-design-project.zip'].every(f => readFileSync(join(out, f)).equals(readFileSync(join(again, f))));
  ok(same, 'a second build gives identical files');
  rmSync(again, { recursive: true, force: true });
}

// ---- Guards ---------------------------------------------------------------------------
ok(/description: Short one\.\n/.test(withDescription('---\nname: x\ndescription: Long one.\n---\nBody', 'Short one.')), 'withDescription replaces only the description');
{
  // A copy of the repo's kit inputs with one bad description: the build must refuse it.
  const fake = mkdtempSync(join(tmpdir(), 'kit-guard-'));
  cpSync(join(ROOT, 'plugin'), join(fake, 'plugin'), { recursive: true });
  mkdirSync(join(fake, 'claude'), { recursive: true });
  const d = JSON.parse(readFileSync(join(ROOT, 'claude/skill-descriptions.json'), 'utf8'));
  const tooLong = structuredClone(d); tooLong.skills['atelier-design'] = 'x'.repeat(DESCRIPTION_LIMIT + 1) + ' Use for UI.';
  writeFileSync(join(fake, 'claude/skill-descriptions.json'), JSON.stringify(tooLong));
  let msg = ''; try { buildSkills(fake); } catch (e) { msg = e.message; }
  ok(msg.includes('characters'), 'a description over 200 characters fails the build');
  const colon = structuredClone(d); colon.skills['atelier-design'] = 'Design UI: well. Use for pages.';
  writeFileSync(join(fake, 'claude/skill-descriptions.json'), JSON.stringify(colon));
  msg = ''; try { buildSkills(fake); } catch (e) { msg = e.message; }
  ok(msg.includes('plain text'), 'a description with ": " fails the build');
  const missing = structuredClone(d); delete missing.skills['atelier-voice'];
  writeFileSync(join(fake, 'claude/skill-descriptions.json'), JSON.stringify(missing));
  msg = ''; try { buildSkills(fake); } catch (e) { msg = e.message; }
  ok(msg.includes('no short description'), 'a skill without a short description fails the build');
  rmSync(fake, { recursive: true, force: true });
}
ok(typeof buildProject === 'function', 'buildProject is exported for the release workflow');

// The no-code bundle: every skill, the project kit and the START HERE guide.
{
  const skills = buildSkills(), project = buildProject();
  const st = buildStarter(skills, project);
  const f = join(out, 'starter-test.zip');
  writeFileSync(f, zip(st.entries));
  const list = unzipList(f);
  ok(st.file === STARTER && STARTER === 'atelier-for-claude.zip', 'the bundle is atelier-for-claude.zip');
  ok(spawnSync('unzip', ['-t', '-q', f]).status === 0, 'the bundle opens with standard tools');
  ok(skills.every(s => list.includes(`atelier-for-claude/skills/${s.file}`)) && list.includes('atelier-for-claude/atelier-design-project.zip'), `the bundle holds all ${skills.length} skills and the project kit`);
  const inner = st.entries.find(e => e.name.endsWith('/atelier-design.skill')).data;
  ok(Buffer.compare(inner, zip(skills.find(s => s.name === 'atelier-design').entries)) === 0, 'each skill in the bundle is the same file as the separate download');
  const guide = unzipRead(f, 'atelier-for-claude/START HERE.md');
  ok(skills.every(s => guide.includes(`**${s.file}**`)), 'START HERE lists every skill by file name');
  ok(guide.includes('Customize > Skills') && guide.includes('Code execution and file creation') && guide.includes('support.claude.com'), 'START HERE says where to upload, what to turn on, and links Anthropic\'s guide');
  ok(!/\b(npm|npx|git clone|terminal)\b/i.test(guide), 'START HERE asks for no terminal or code tools');
  ok(Buffer.compare(zip(st.entries), zip(buildStarter(buildSkills(), buildProject()).entries)) === 0, 'a second build gives identical bytes');
  const release = readFileSync(join(ROOT, '.github/workflows/release.yml'), 'utf8');
  ok(release.includes('dist/claude/atelier-for-claude.zip'), 'the release workflow attaches the bundle');
}

rmSync(out, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
