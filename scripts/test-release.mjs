#!/usr/bin/env node
// Tests for scripts/release.mjs and the major-tag move the release workflow does.
import { mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { section, bumpChangelog, check, cmp } from './release.mjs';

const root = new URL('..', import.meta.url).pathname;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };

const log = `# Changelog

Intro.

## [Unreleased]

### Added
- Thing one. (#1)

### Fixed
- Bug. (#2)

## [0.1.0] - 2026-11-01

### Added
- First.

[0.1.0]: https://example.com/v0.1.0
`;

ok(cmp('1.0.0', '0.9.9') > 0 && cmp('1.2.0', '1.10.0') < 0 && cmp('1.0.0', '1.0.0') === 0, 'versions compare numerically');
ok(section(log, '0.1.0') === '### Added\n- First.', 'section stops before link references');
ok(section(log, '9.9.9') === null, 'missing section is null');
const bumped = bumpChangelog(log, '1.0.0', '2026-12-09');
ok(bumped.includes('## [Unreleased]\n\n## [1.0.0] - 2026-12-09\n\n### Added\n- Thing one. (#1)'), 'Unreleased becomes a dated version with a fresh Unreleased above');
ok(section(bumped, '1.0.0').includes('- Bug. (#2)') && !section(bumped, '1.0.0').includes('First.'), 'the new section holds only the unreleased entries');
let e1 = ''; try { bumpChangelog(bumped, '1.0.0', 'x'); } catch (e) { e1 = e.message; }
ok(e1.includes('already has'), 'same version twice is refused');
let e2 = ''; try { bumpChangelog(bumped, '1.0.1', 'x'); } catch (e) { e2 = e.message; }
ok(e2.includes('empty'), 'an empty Unreleased section is refused');

ok(check('v1.0.0', { plugin: { version: '1.0.0' }, changelog: bumped }).length === 0, 'check passes when tag, plugin and changelog agree');
const c1 = check('v1.0.1', { plugin: { version: '1.0.0' }, changelog: bumped });
ok(c1.some(p => p.includes('plugin.json says 1.0.0')) && c1.some(p => p.includes('no "## [1.0.1]"')), 'mismatched version and missing section reported');
ok(check('1.0.0', { plugin: { version: '1.0.0' }, changelog: bumped }).some(p => p.includes('not vMAJOR')), 'tag without v rejected');

// CLI on a copy of this repository's own files
const tmp = '/tmp/atelier-release-test'; rmSync(tmp, { recursive: true, force: true });
mkdirSync(join(tmp, '.claude-plugin'), { recursive: true });
cpSync(join(root, '.claude-plugin/plugin.json'), join(tmp, '.claude-plugin/plugin.json'));
cpSync(join(root, 'CHANGELOG.md'), join(tmp, 'CHANGELOG.md'));
mkdirSync(join(tmp, 'plugin/.claude-plugin'), { recursive: true });
cpSync(join(root, 'plugin/.claude-plugin/plugin.json'), join(tmp, 'plugin/.claude-plugin/plugin.json'));
const env = { ...process.env, ATELIER_RELEASE_ROOT: tmp, ATELIER_RELEASE_DATE: '2026-12-09' };
const run = (...a) => spawnSync(process.execPath, [join(root, 'scripts/release.mjs'), ...a], { encoding: 'utf8', env });
const cur = run('current').stdout.trim();
ok(/^\d+\.\d+\.\d+$/.test(cur), `current version read from plugin.json (${cur})`);
ok(run('bump', '0.0.1').status === 2, 'bump to an older version refused');
ok(run('bump', 'v2').status === 2, 'bump needs MAJOR.MINOR.PATCH');
// Release the next patch version on the copy. Its Unreleased section gets an
// entry first, so the test works whether or not the real one is empty.
const nv = cur.split('.').map((x, i) => (i === 2 ? Number(x) + 1 : x)).join('.');
const after1 = cur.split('.').map((x, i) => (i === 2 ? Number(x) + 2 : x)).join('.');
writeFileSync(join(tmp, 'CHANGELOG.md'), readFileSync(join(tmp, 'CHANGELOG.md'), 'utf8').replace('## [Unreleased]\n', '## [Unreleased]\n\n### Added\n- Test entry from the release self-test.\n'));
const b = run('bump', nv);
ok(b.status === 0 && JSON.parse(readFileSync(join(tmp, '.claude-plugin/plugin.json'), 'utf8')).version === nv, `bump updates plugin.json (${cur} → ${nv})`);
{
  const before = readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8');
  const after = readFileSync(join(tmp, '.claude-plugin/plugin.json'), 'utf8');
  ok(after === before.replace(/("version"\s*:\s*)"[^"]*"/, `$1"${nv}"`), 'bump changes only the version line, keeping the manifest\'s formatting');
}
ok(readFileSync(join(tmp, 'CHANGELOG.md'), 'utf8').includes(`## [${nv}] - 2026-12-09`), 'bump closes the real changelog\'s Unreleased section');
const n = run('notes', nv);
ok(n.status === 0 && n.stdout.includes('Test entry from the release self-test'), 'notes print the release section');
ok(run('check', `v${nv}`).status === 0 && run('check', `v${after1}`).status === 1, `check passes for v${nv}, fails for v${after1}`);
ok(run('bump', nv).status === 2, 'bumping to the same version again is refused');
ok(JSON.parse(readFileSync(join(tmp, 'plugin/.claude-plugin/plugin.json'), 'utf8')).version === nv, 'bump also sets the directory edition\'s version');
ok(check(`v${nv}`, { plugin: { version: nv }, changelog: readFileSync(join(tmp, 'CHANGELOG.md'), 'utf8'), edition: { version: '0.0.1' } }).some(p => p.includes('directory edition')), 'check fails when the directory edition\'s version differs');

// The real changelog's released sections are readable as release notes.
const real = spawnSync(process.execPath, [join(root, 'scripts/release.mjs'), 'notes', cur], { encoding: 'utf8', env: { ...process.env, ATELIER_RELEASE_ROOT: root } });
ok(cur === '0.1.0' || (real.status === 0 && /^### (Added|Changed|Fixed|Removed|Security|Deprecated)/m.test(real.stdout)), `notes for the current release (${cur}) come from the real changelog`);

// The workflow's major-tag move, in a scratch repository with a bare "origin"
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();
const repo = join(tmp, 'repo'), origin = join(tmp, 'origin.git');
mkdirSync(repo); g(tmp, 'init', '-q', '--bare', origin); g(repo, 'init', '-q', '-b', 'main'); g(repo, 'remote', 'add', 'origin', origin);
const move = tag => execFileSync('bash', ['-c', 'major="${TAG%%.*}"; git tag -f "$major" "$TAG^{commit}" >/dev/null; git push -q -f origin "refs/tags/$major"'], { cwd: repo, env: { ...process.env, TAG: tag } });
writeFileSync(join(repo, 'a'), '1'); g(repo, 'add', '.'); g(repo, 'commit', '-qm', 'one'); g(repo, 'tag', '-a', 'v1.0.0', '-m', 'v1.0.0'); g(repo, 'push', '-q', 'origin', 'main', '--tags');
move('v1.0.0');
const c100 = g(repo, 'rev-parse', 'v1.0.0^{commit}');
ok(g(repo, 'ls-remote', 'origin', 'refs/tags/v1').startsWith(c100), 'v1 points at v1.0.0 (an annotated tag resolves to its commit)');
writeFileSync(join(repo, 'a'), '2'); g(repo, 'commit', '-qam', 'two'); g(repo, 'tag', 'v1.1.0'); g(repo, 'push', '-q', 'origin', 'main', '--tags');
move('v1.1.0');
ok(g(repo, 'ls-remote', 'origin', 'refs/tags/v1').startsWith(g(repo, 'rev-parse', 'v1.1.0')), 'v1 moves to v1.1.0');
ok(g(repo, 'ls-remote', 'origin', 'refs/tags/v1.0.0').length > 0, 'v1.0.0 itself is untouched');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
