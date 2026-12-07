#!/usr/bin/env node
// Validates every skills/<name>/SKILL.md against the Agent Skills format
// and Atelier's own rules. Exits non-zero on any error.

import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const skillsDir = join(root, 'skills');
const MAX_LINES = 300;
let errors = 0;

const fail = (skill, msg) => { console.error(`✗ ${skill}: ${msg}`); errors++; };

for (const name of readdirSync(skillsDir)) {
  const dir = join(skillsDir, name);
  if (!statSync(dir).isDirectory()) continue;
  const file = join(dir, 'SKILL.md');
  if (!existsSync(file)) { fail(name, 'missing SKILL.md'); continue; }

  const text = readFileSync(file, 'utf8');
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!fm) { fail(name, 'missing frontmatter block'); continue; }

  const fields = Object.fromEntries(
    fm[1].split('\n')
      .map(l => l.match(/^([a-zA-Z_-]+):\s*(.*)$/))
      .filter(Boolean)
      .map(m => [m[1], m[2].trim()])
  );

  if (!fields.name) fail(name, 'frontmatter needs "name"');
  else {
    if (fields.name !== name) fail(name, `name "${fields.name}" must match folder "${name}"`);
    if (fields.name.length > 64) fail(name, 'name longer than 64 characters');
    if (!/^[a-z0-9-]+$/.test(fields.name)) fail(name, 'name must be lowercase letters, digits and hyphens');
  }
  if (!fields.description) fail(name, 'frontmatter needs "description"');
  else if (fields.description.length > 1024) fail(name, 'description longer than 1024 characters');

  const lines = text.split('\n').length;
  if (lines > MAX_LINES) fail(name, `${lines} lines; keep SKILL.md under ${MAX_LINES} and move detail to reference/`);

  for (const ref of text.matchAll(/`(reference\/[^`]+\.md)`/g)) {
    if (!existsSync(join(dir, ref[1]))) fail(name, `references missing file ${ref[1]}`);
  }
}

if (errors) { console.error(`\n${errors} problem(s) found.`); process.exit(1); }
console.log('✓ All skills valid.');
