#!/usr/bin/env node
// Every Atelier script must run when it is reached through a symlink, as it is when a
// skill is installed with symlinks (the default of `npx skills add`). Node resolves
// symlinks for the running module but not for process.argv[1], so an entry check that
// compares the two without resolving silently does nothing, and a gate "passes".
//
// Copies the repository to a temp folder (some scripts write files), links to the copy,
// and runs each script through the link with --help: each must print something.

import { readFileSync, readdirSync, statSync, mkdtempSync, cpSync, symlinkSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '✓' : '✗'} ${m}`); };

const GUARD = 'process.argv[1]';
const walk = d => readdirSync(d).flatMap(n => {
  const p = join(d, n);
  if (['node_modules', '.git', 'plugin', 'dist', '_dist', 'out'].includes(n)) return [];
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mjs') ? [p] : [];
});
const scripts = ['skills', 'scripts', 'adapters'].flatMap(d => walk(join(root, d)))
  .filter(f => readFileSync(f, 'utf8').includes(GUARD) && !f.endsWith('test-entry-points.mjs'));

ok(scripts.length >= 20, `found ${scripts.length} scripts with an entry check`);
for (const f of scripts) {
  const text = readFileSync(f, 'utf8');
  ok(text.includes('realpathSync(process.argv[1])'), `${relative(root, f)}: entry check resolves symlinks`);
}

const work = mkdtempSync(join(tmpdir(), 'atelier-entry-'));
const copy = join(work, 'copy'), link = join(work, 'link');
cpSync(root, copy, { recursive: true, filter: s => !/\/(node_modules|\.git|dist|_dist|out)(\/|$)/.test(s.slice(root.length - 1)) });
symlinkSync(copy, link);
try {
  for (const f of scripts) {
    const rel = relative(root, f);
    const r = spawnSync(process.execPath, [join(link, rel), '--help'], { cwd: work, encoding: 'utf8', timeout: 60000, env: { ...process.env, GITHUB_ACTIONS: '' } });
    const said = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
    ok(said.length > 0, `${rel} runs through a symlink (${said.split('\n')[0].slice(0, 60) || 'no output'})`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
