#!/usr/bin/env node
// Builds the Claude kit: Atelier for Claude chat, Cowork and Projects, without a repository.
//
//   node scripts/build-claude-kit.mjs            # write dist/claude/
//   node scripts/build-claude-kit.mjs --out DIR  # write somewhere else
//
// It makes:
//   skills/<name>.skill        one per skill, to upload in Claude (Customize > Skills).
//                              The skill's text from the directory edition (plugin/): Markdown and
//                              YAML only, with a short description, because claude.ai limits
//                              descriptions to 200 characters (claude/skill-descriptions.json).
//   atelier-design-project.zip a Claude Project kit for UI design and review: the instructions to
//                              paste (claude/project-design/instructions.md), the knowledge files to
//                              upload, and a README with the steps.
//
// The zips are built here, with fixed timestamps, so the same input gives the same bytes.

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { deflateRawSync, crc32 } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = 'https://10xdigimpact.github.io/atelier-harness/';
export const DESCRIPTION_LIMIT = 200;

// The Claude Project kit for UI design and review: source file -> name in the project.
// Names are flat because a project's files have no folders.
export const PROJECT_FILES = [
  ['plugin/skills/atelier-design/SKILL.md', 'atelier-design.md'],
  ['plugin/skills/atelier-design/reference/anti-patterns.md', 'design-anti-patterns.md'],
  ['plugin/skills/atelier-design/reference/palettes-and-type.md', 'design-palettes-and-type.md'],
  ['plugin/skills/atelier-design/reference/marketing.md', 'design-marketing.md'],
  ['plugin/skills/atelier-design/reference/motion.md', 'design-motion.md'],
  ['plugin/skills/atelier-review/SKILL.md', 'atelier-review.md'],
  ['plugin/skills/atelier-review/reference/lenses/design.md', 'review-lens-design.md'],
  ['plugin/skills/atelier-review/reference/lenses/standards.md', 'review-lens-standards.md'],
  ['plugin/skills/atelier-review/reference/lenses/general.md', 'review-lens-general.md'],
  ['plugin/skills/atelier-review/reference/findings.md', 'review-findings-format.md'],
  ['skills/atelier-init/templates/PRODUCT.md', 'template-PRODUCT.md'],
  ['skills/atelier-init/templates/DESIGN.md', 'template-DESIGN.md'],
];

// ---- A small, deterministic zip writer (deflate, fixed 1980-01-01 timestamps) ----
export function zip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const body = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0x0021, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(0x031e, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(body.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE((0o100644 << 16) >>> 0, 38); central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, body);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]).sort();

export function withDescription(skillMd, description) {
  if (!/^---\n[\s\S]*?\ndescription:/.test(skillMd)) throw new Error('SKILL.md has no description in its frontmatter');
  return skillMd.replace(/^(---\n[\s\S]*?\n)description:.*\n/, (_, head) => `${head}description: ${description}\n`);
}

export function buildSkills(root = ROOT) {
  const { skills: short } = JSON.parse(readFileSync(join(root, 'claude/skill-descriptions.json'), 'utf8'));
  const names = readdirSync(join(root, 'plugin/skills')).filter(n => existsSync(join(root, 'plugin/skills', n, 'SKILL.md'))).sort();
  const problems = [];
  for (const n of names) {
    if (!short[n]) problems.push(`${n}: no short description in claude/skill-descriptions.json`);
    else if (short[n].length > DESCRIPTION_LIMIT) problems.push(`${n}: description is ${short[n].length} characters; claude.ai allows ${DESCRIPTION_LIMIT}`);
    // Written as a plain YAML value, so it must not contain ": " or " #", or start with a YAML symbol.
    else if (/: | #|^[-?:,\[\]{}#&*!|>'"%@`]/.test(short[n])) problems.push(`${n}: description must be plain text without ": " or " #" (it's a plain YAML value)`);
  }
  for (const n of Object.keys(short)) if (!names.includes(n)) problems.push(`claude/skill-descriptions.json lists ${n}, which isn't a skill`);
  if (problems.length) throw new Error(problems.join('\n'));
  return names.map(n => {
    const dir = join(root, 'plugin/skills', n);
    const entries = walk(dir).map(f => {
      const rel = relative(dir, f);
      let data = readFileSync(f);
      if (rel === 'SKILL.md') data = Buffer.from(withDescription(data.toString('utf8'), short[n]));
      return { name: `${n}/${rel}`, data };
    });
    return { name: n, file: `${n}.skill`, entries };
  });
}

export function projectReadme(version) {
  return `# Atelier design and review: Claude Project kit

Atelier Harness ${version}. A Claude Project that designs user interfaces to an award-winning bar and reviews them like a demanding design lead, following Atelier's method.

## Set it up (about two minutes)

1. In Claude, create a project, for example "Atelier design".
2. Open the project's instructions, and paste in the whole of \`instructions.md\`.
3. Add every file from the \`knowledge\` folder to the project's files.
4. Start a chat in the project. Try: "Design a pricing page for <product>" or "Review this screen" with a screenshot.

## What's here

- \`instructions.md\`: what Claude does in this project, and when to use each file.
- \`knowledge/\`: the \`atelier-design\` and \`atelier-review\` skills, their references and lenses, and the templates for a product brief (\`PRODUCT.md\`) and a design system (\`DESIGN.md\`).

## More

- Every Atelier skill can also be added to your Claude account on its own, so it works in any chat: see ${DOCS}docs/claude-chat.html
- In a code repository, the full install adds scripts that render and check every screen: ${DOCS}docs/getting-started.html
`;
}

export function buildProject(root = ROOT) {
  const version = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8')).version;
  const entries = [
    { name: 'atelier-design-project/README.md', data: Buffer.from(projectReadme(version)) },
    { name: 'atelier-design-project/instructions.md', data: readFileSync(join(root, 'claude/project-design/instructions.md')) },
    ...PROJECT_FILES.map(([src, as]) => ({ name: `atelier-design-project/knowledge/${as}`, data: readFileSync(join(root, src)) })),
  ];
  // Every file the instructions name must be in the kit, and the other way round.
  const named = [...readFileSync(join(root, 'claude/project-design/instructions.md'), 'utf8').matchAll(/`([a-z-]+(?:-[A-Z]+)?\.md|template-[A-Z]+\.md)`/g)].map(m => m[1]);
  const shipped = PROJECT_FILES.map(([, as]) => as);
  const missing = named.filter(n => !shipped.includes(n) && !['PRODUCT.md', 'DESIGN.md', 'AGENTS.md'].includes(n));
  const unnamed = shipped.filter(n => !named.includes(n));
  if (missing.length || unnamed.length) throw new Error(`Project kit and instructions disagree. Named but not shipped: ${missing.join(', ') || 'none'}. Shipped but not named: ${unnamed.join(', ') || 'none'}.`);
  return { file: 'atelier-design-project.zip', entries };
}

function main() {
  const oi = process.argv.indexOf('--out');
  const out = oi > 0 ? process.argv[oi + 1] : join(ROOT, 'dist/claude');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'skills'), { recursive: true });
  for (const s of buildSkills()) writeFileSync(join(out, 'skills', s.file), zip(s.entries));
  const p = buildProject();
  writeFileSync(join(out, p.file), zip(p.entries));
  console.log(`Wrote ${relative(process.cwd(), out) || out}: ${readdirSync(join(out, 'skills')).length} skills and ${p.file}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
}
