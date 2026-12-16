#!/usr/bin/env node
// Release helper for Atelier Harness.
//
//   node scripts/release.mjs bump 1.0.0      # set the version and close the changelog's Unreleased section
//   node scripts/release.mjs notes 1.0.0     # print that version's changelog section (the GitHub release notes)
//   node scripts/release.mjs check v1.0.0    # used by the release workflow: tag, plugin version and changelog agree
//   node scripts/release.mjs current         # print the version in the plugin manifest
//
// Versions follow Semantic Versioning. Projects pin to the major tag (v1), which the release
// workflow moves to each new v1.x.y release, so they get fixes and features but never a
// breaking change without choosing to.
//
// Exit codes: 0 ok, 1 check failed, 2 bad input.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = join(new URL('.', import.meta.url).pathname, '..');
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const files = root => ({ plugin: join(root, '.claude-plugin/plugin.json'), edition: join(root, 'plugin/.claude-plugin/plugin.json'), changelog: join(root, 'CHANGELOG.md') });

export const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

export function section(changelog, version) {
  const lines = changelog.split('\n');
  const start = lines.findIndex(l => l.startsWith(`## [${version}]`));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^## \[/.test(l));
  if (end < 0) end = lines.length;
  // Stop before link reference definitions at the bottom, if any.
  const body = lines.slice(start + 1, end).filter(l => !/^\[[^\]]+\]:\s/.test(l));
  return body.join('\n').trim();
}

export function bumpChangelog(changelog, version, date) {
  if (!/^## \[Unreleased\][ \t]*$/m.test(changelog)) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  if (changelog.includes(`## [${version}]`)) throw new Error(`CHANGELOG.md already has a ${version} section`);
  const unreleased = section(changelog.replace('## [Unreleased]', '## [__u__]'), '__u__');
  if (!unreleased || !/^- /m.test(unreleased)) throw new Error('the Unreleased section is empty; nothing to release');
  return changelog.replace(/^## \[Unreleased\][ \t]*$/m, `## [Unreleased]\n\n## [${version}] - ${date}`);
}

export function check(tag, { plugin, changelog, edition }) {
  const problems = [];
  const m = /^v(.+)$/.exec(tag ?? '');
  if (!m || !SEMVER.test(m[1])) problems.push(`tag "${tag}" is not vMAJOR.MINOR.PATCH`);
  const v = m?.[1];
  if (v && plugin.version !== v) problems.push(`.claude-plugin/plugin.json says ${plugin.version}, the tag says ${v}. Run: node scripts/release.mjs bump ${v}`);
  if (v && !section(changelog, v)) problems.push(`CHANGELOG.md has no "## [${v}]" section`);
  if (v && edition && edition.version !== v) problems.push(`plugin/.claude-plugin/plugin.json (the directory edition) says ${edition.version}, the tag says ${v}. Run: node scripts/build-directory-edition.mjs`);
  return problems;
}

function main() {
  const [cmd, arg] = process.argv.slice(2);
  const f = files(process.env.ATELIER_RELEASE_ROOT ?? ROOT);
  const plugin = JSON.parse(readFileSync(f.plugin, 'utf8'));
  const changelog = readFileSync(f.changelog, 'utf8');

  if (cmd === 'current') { console.log(plugin.version); return; }
  if (cmd === 'notes') {
    const s = section(changelog, arg);
    if (!s) { console.error(`No "## [${arg}]" section in CHANGELOG.md`); process.exit(2); }
    console.log(s); return;
  }
  if (cmd === 'check') {
    const edition = existsSync(f.edition) ? JSON.parse(readFileSync(f.edition, 'utf8')) : undefined;
    const p = check(arg, { plugin, changelog, edition });
    if (p.length) { console.error(p.map(x => '✗ ' + x).join('\n')); process.exit(1); }
    console.log(`✓ ${arg}: plugin version and changelog agree`); return;
  }
  if (cmd === 'bump') {
    if (!SEMVER.test(arg ?? '')) { console.error('Give a version like 1.0.0'); process.exit(2); }
    if (cmp(arg, plugin.version) <= 0) { console.error(`${arg} is not newer than ${plugin.version}`); process.exit(2); }
    let next;
    try { next = bumpChangelog(changelog, arg, process.env.ATELIER_RELEASE_DATE ?? new Date().toISOString().slice(0, 10)); }
    catch (e) { console.error(e.message); process.exit(2); }
    writeFileSync(f.changelog, next);
    // Change only the version, so the manifest keeps its formatting.
    const raw = readFileSync(f.plugin, 'utf8');
    const updated = raw.replace(/("version"\s*:\s*)"[^"]*"/, `$1"${arg}"`);
    if (JSON.parse(updated).version !== arg) { console.error('Could not find "version" in .claude-plugin/plugin.json'); process.exit(2); }
    writeFileSync(f.plugin, updated);
    // The directory edition (plugin/, built by scripts/build-directory-edition.mjs) carries the same version.
    if (existsSync(f.edition)) writeFileSync(f.edition, readFileSync(f.edition, 'utf8').replace(/("version"\s*:\s*)"[^"]*"/, `$1"${arg}"`));
    console.log(`Version ${arg}: plugin.json and CHANGELOG.md updated. After merging, publish a GitHub release with tag v${arg}.`);
    return;
  }
  console.error('Commands: bump VERSION, notes VERSION, check vVERSION, current'); process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
