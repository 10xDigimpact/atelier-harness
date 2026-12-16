#!/usr/bin/env node
// Builds plugin/, the edition of Atelier submitted to the Claude plugin directory.
//
// The directory accepts only Markdown, text, JSON, YAML and images from organizations
// it hasn't marked Verified: no scripts, no command hooks, no AGENTS.md or CLAUDE.md,
// no package files. So the directory edition carries each skill's instructions,
// references and voice profiles, and points to the full install (repository root,
// with scripts and the Claude Code hook) for everything else.
//
//   node scripts/build-directory-edition.mjs          # write plugin/
//   node scripts/build-directory-edition.mjs --check  # exit 1 if plugin/ is out of date (CI)
//
// plugin/ is generated: change skills/, README text here, or the root plugin.json, then rebuild.

import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync, statSync, copyFileSync, realpathSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = 'https://10xdigimpact.github.io/atelier-harness/';
const REPO = 'https://github.com/10xDigimpact/atelier-harness';

// Which files of a skill go into the edition. Everything else (scripts, the design
// detector, templates, the launch-video project) stays in the full install.
const INCLUDE = /\.(md|ya?ml)$/;
const EXCLUDE = /\/(scripts|detector|templates|template|node_modules|out)\//;

const NOTICE = (skill) => `> **Directory edition.** This copy of \`${skill}\` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](${DOCS}docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.\n`;

// Install commands in skill text become links to the tool's own instructions, as the
// directory asks ("point the user to the tool's own install instructions").
const REWRITES = [
  [/If Playwright isn't installed, install it \(`[^`]+`\) or pass `--browser` with the path to an installed Chrome\./,
    `If Playwright isn't installed, follow [Playwright's installation guide](https://playwright.dev/docs/intro), or pass \`--browser\` with the path to an installed Chrome.`],
  [/Copy `template\/` \(next to this file\) to `launch\/<feature-group>\/` and run `npm ci` there\./,
    `Copy \`template/\` from the full install (it isn't in this edition) to \`launch/<feature-group>/\` and install its dependencies there.`],
];

function readme(version) {
  return `# Atelier Harness

From first commit to launch day. Any agent. Beautiful by default.

Atelier Harness turns Claude into a product team for software work. It decides how much process each change needs from its risk (tiers T0 to T3), holds every screen to a senior designer's bar, puts a video of the change in the pull request, reviews with reviewers scaled to the tier, and turns finished features into launch videos voiced for each market.

This is the directory edition: ${SKILLS.length} skills, as instructions and references. It works fully in Claude chat and Cowork. In Claude Code, the skills also run Atelier's scripts and a post-edit check when the full plugin is installed; see [Getting started](${DOCS}docs/getting-started.html).

## Skills

| Skill | What it does |
| --- | --- |
${SKILLS.map(s => `| \`${s.name}\` | ${firstSentence(s.description).replace(/\|/g, '\\|')} |`).join('\n')}

## What it runs, sends and fetches

This edition contains only text: skill instructions, references and voice profiles. It runs nothing by itself and sends nothing anywhere. There is no Atelier server and no telemetry.

When you ask for it, a skill may ask Claude to read or change files in your project, or to run your project's own commands, with your usual permissions. The voice skill describes voices from Azure Speech and ElevenLabs; it only produces audio if you set up a provider and its key yourself in the full install.

## Links

- Documentation: ${DOCS}
- Source, full install and issues: ${REPO}
- Privacy: ${DOCS}project/privacy.html
- Licence: MIT (see LICENSE)
`;
}

let SKILLS = [];
const firstSentence = (t) => (t.match(/^.*?\.(?=\s|$)/) ?? [t])[0];

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  const out = {};
  if (m) for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return out;
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

export function build(out) {
  rmSync(out, { recursive: true, force: true });
  const files = {};
  const rootManifest = JSON.parse(readFileSync(join(ROOT, '.claude-plugin/plugin.json'), 'utf8'));

  SKILLS = [];
  const used = new Set();
  for (const name of readdirSync(join(ROOT, 'skills')).sort()) {
    const dir = join(ROOT, 'skills', name);
    if (!existsSync(join(dir, 'SKILL.md'))) continue;
    const fm = frontmatter(readFileSync(join(dir, 'SKILL.md'), 'utf8'));
    SKILLS.push({ name, description: fm.description ?? '' });
    for (const file of walk(dir)) {
      const rel = relative(ROOT, file);
      if (!INCLUDE.test(rel) || EXCLUDE.test(`/${rel}`)) continue;
      let text = readFileSync(file, 'utf8');
      if (rel.endsWith('/SKILL.md')) {
        text = text.replace(/^(---\n[\s\S]*?\n---\n)/, (fmBlock) => `${fmBlock}\n${NOTICE(name)}`);
        for (const [from, to] of REWRITES) if (from.test(text)) { text = text.replace(from, to); used.add(from); }
      }
      files[rel] = text;
    }
  }

  const unused = REWRITES.filter(([from]) => !used.has(from));
  if (unused.length) throw new Error(`A rewrite no longer matches its skill text; update REWRITES in this script: ${unused.map(([f]) => f.source.slice(0, 60)).join(' | ')}`);

  const manifest = {
    name: rootManifest.name,
    displayName: rootManifest.displayName,
    description: rootManifest.description,
    version: rootManifest.version,
    author: rootManifest.author,
    license: rootManifest.license,
    homepage: DOCS,
    repository: rootManifest.repository,
    // Listing links the developer portal reads (its Listing step asks for these).
    documentationUrl: `${DOCS}docs/getting-started.html`,
    privacyPolicyUrl: `${DOCS}project/privacy.html`,
    supportUrl: `${REPO}/issues`,
    keywords: rootManifest.keywords,
  };
  files['.claude-plugin/plugin.json'] = JSON.stringify(manifest, null, 2) + '\n';
  files['README.md'] = readme(rootManifest.version);
  files['LICENSE'] = readFileSync(join(ROOT, 'LICENSE'), 'utf8');

  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(out, rel)), { recursive: true });
    writeFileSync(join(out, rel), text);
  }
  copyFileSync(join(ROOT, '.claude-plugin/icon.png'), join(out, '.claude-plugin/icon.png'));
  return Object.keys(files).length + 1;
}

function sameTree(a, b) {
  const list = (d) => existsSync(d) ? walk(d).map(f => relative(d, f)).sort() : [];
  const la = list(a), lb = list(b);
  const diffs = [...la.filter(f => !lb.includes(f)).map(f => `only in plugin/: ${f}`), ...lb.filter(f => !la.includes(f)).map(f => `missing from plugin/: ${f}`)];
  for (const f of la.filter(f => lb.includes(f))) if (!readFileSync(join(a, f)).equals(readFileSync(join(b, f)))) diffs.push(`out of date: ${f}`);
  return diffs;
}

function main() {
  const target = join(ROOT, 'plugin');
  if (process.argv.includes('--check')) {
    const tmp = mkdtempSync(join(tmpdir(), 'atelier-edition-'));
    build(tmp);
    const diffs = sameTree(target, tmp);
    rmSync(tmp, { recursive: true, force: true });
    if (diffs.length) {
      console.error(diffs.map(d => `✗ ${d}`).join('\n'));
      console.error('plugin/ is out of date. Run: node scripts/build-directory-edition.mjs');
      process.exit(1);
    }
    console.log('✓ plugin/ matches skills/ and the root manifest');
    return;
  }
  const n = build(target);
  console.log(`Wrote plugin/: ${n} files`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
