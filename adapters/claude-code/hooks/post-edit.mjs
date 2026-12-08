#!/usr/bin/env node
// Claude Code PostToolUse hook for Atelier Harness.
//
// After Claude writes or edits a file:
//   1. UI files (CSS, HTML, JSX/TSX, Vue, Svelte, Astro) go through the atelier-design detector.
//   2. If the project has .atelier/plan.md, the file is checked against its "Planned files".
//
// Success is silent (exit 0, no output). Detector errors or an unplanned file exit 2,
// which shows the message to Claude so it can fix the problem. Warnings never block.
// If a skill's script isn't installed, that check is skipped.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, relative, extname, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');                       // plugin root
const UI = new Set(['.css', '.scss', '.sass', '.less', '.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.astro']);

let input;
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { process.exit(0); }

const cwd = input.cwd || process.cwd();
const raw = input.tool_input?.file_path || input.tool_input?.path;
if (!raw) process.exit(0);
const file = isAbsolute(raw) ? raw : resolve(cwd, raw);
if (!existsSync(file)) process.exit(0);
const rel = relative(cwd, file).split('\\').join('/');

const problems = [];

// 1. Design detector on UI files
const detector = resolve(root, 'skills/atelier-design/detector/detect.mjs');
if (UI.has(extname(file).toLowerCase()) && existsSync(detector)) {
  const { scan } = await import(pathToFileURL(detector).href);
  const r = scan([file]);
  const errors = r.findings.filter(f => f.severity === 'error');
  if (errors.length) {
    problems.push(`Atelier design detector found ${errors.length} error(s) in ${rel}:\n` +
      errors.map(f => `  line ${f.line} [${f.id}] ${f.message}${f.text ? `: ${f.text}` : ''}`).join('\n') +
      '\nFix these before continuing.');
  }
}

// 2. Scope guard against .atelier/plan.md
const guard = resolve(root, 'skills/atelier-scope-guard/scripts/scope-guard.mjs');
const planFile = resolve(cwd, '.atelier/plan.md');
if (existsSync(guard) && existsSync(planFile) && !rel.startsWith('..')) {
  const { parsePlan, check } = await import(pathToFileURL(guard).href);
  const plan = parsePlan(readFileSync(planFile, 'utf8'));
  if (plan.found) {
    const r = check([rel], plan);
    if (r.unexplained.length) {
      problems.push(`Atelier scope guard: ${rel} is not in "Planned files" in .atelier/plan.md.\n` +
        'If this change is needed, add the file to "Planned files" or explain it under "Unplanned files" (and raise the tier to T3 if it is on RISK.md). Otherwise, revert the edit.');
    }
  }
}

if (problems.length) {
  process.stderr.write(problems.join('\n\n') + '\n');
  process.exit(2);
}
process.exit(0);
