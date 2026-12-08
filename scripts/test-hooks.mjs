#!/usr/bin/env node
// Tests the Claude Code post-edit hook by feeding it the JSON Claude Code sends on stdin.
// Checks that need a skill script not present in this checkout are reported as skipped.
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const root = new URL('..', import.meta.url).pathname;
const hook = join(root, 'adapters/claude-code/hooks/post-edit.mjs');
const hasDetector = existsSync(join(root, 'skills/atelier-design/detector/detect.mjs'));
const hasGuard = existsSync(join(root, 'skills/atelier-scope-guard/scripts/scope-guard.mjs'));

const project = mkdtempSync(join(tmpdir(), 'hook-'));
mkdirSync(join(project, 'src/reports'), { recursive: true });
mkdirSync(join(project, 'src/auth'), { recursive: true });
writeFileSync(join(project, 'src/util.ts'), 'export const x = 1;\n');
writeFileSync(join(project, 'src/reports/Good.tsx'), 'export const G = () => <img src="/a.png" alt="Chart of revenue" />;\n');
writeFileSync(join(project, 'src/reports/Bad.tsx'), 'export const B = () => <p>Lorem ipsum dolor</p>;\n');
writeFileSync(join(project, 'src/auth/login.ts'), 'export const login = () => {};\n');

const run = (filePath, toolName = 'Edit') => spawnSync('node', [hook], {
  input: JSON.stringify({ hook_event_name: 'PostToolUse', tool_name: toolName, cwd: project, tool_input: { file_path: filePath } }),
  encoding: 'utf8',
});

let pass = 0, fail = 0, skip = 0;
const t = (name, cond, needs) => {
  if (needs === false) { skip++; console.log(`- ${name} (skipped: needed skill script not in this checkout)`); return; }
  cond() ? (pass++, console.log(`✓ ${name}`)) : (fail++, console.log(`✗ ${name}`));
};

t('non-UI file with no plan: silent, exit 0', () => { const r = run(join(project, 'src/util.ts')); return r.status === 0 && !r.stdout && !r.stderr; });
t('missing file path: exit 0', () => spawnSync('node', [hook], { input: '{}', encoding: 'utf8' }).status === 0);
t('malformed input: exit 0', () => spawnSync('node', [hook], { input: 'not json', encoding: 'utf8' }).status === 0);
t('clean UI file: silent, exit 0', () => { const r = run(join(project, 'src/reports/Good.tsx'), 'Write'); return r.status === 0 && !r.stderr; }, hasDetector);
t('UI file with placeholder copy: exit 2, message names the rule', () => { const r = run(join(project, 'src/reports/Bad.tsx')); return r.status === 2 && /placeholder-copy/.test(r.stderr); }, hasDetector);

mkdirSync(join(project, '.atelier'), { recursive: true });
writeFileSync(join(project, '.atelier/plan.md'), '## Planned files\n- `src/reports/**`\n- `src/util.ts`\n');
t('planned file: exit 0', () => run(join(project, 'src/util.ts')).status === 0, hasGuard);
t('relative file path resolved against cwd: exit 0', () => run('src/util.ts').status === 0, hasGuard);
t('unplanned file: exit 2, message names the file', () => { const r = run(join(project, 'src/auth/login.ts')); return r.status === 2 && /src\/auth\/login\.ts/.test(r.stderr) && /Planned files/.test(r.stderr); }, hasGuard);

console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped`);
process.exit(fail ? 1 : 0);
