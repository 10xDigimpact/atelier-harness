#!/usr/bin/env node
// atelier-voice: profile loader and validator
//
// Profiles are small YAML files (format: profiles/README.md). This reads the subset of YAML
// they use, with no dependencies, and checks every profile.
//
//   node profiles.mjs                 # validate every profile in ../profiles
//   node profiles.mjs --list          # table of profiles, markets and status
//   node profiles.mjs --market NG     # profiles for a market, approved first
//
// Exit codes: 0 all valid, 1 a profile is invalid, 2 bad input.

import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PROFILES_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'profiles');
export const PROVIDERS = ['azure', 'elevenlabs'];

function scalar(v) {
  v = v.replace(/\s+#.*$/, '').trim();
  if (v === '' || v === 'null' || v === '~') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^\[.*\]$/.test(v)) return v.slice(1, -1).split(',').map(x => scalar(x)).filter(x => x !== null);
  if (/^(['"]).*\1$/.test(v)) return v.slice(1, -1);
  return v;
}

// Parses top-level "key: value", inline lists, and one level of "- key: value" maps under a key.
export function parseYaml(text) {
  const out = {};
  let listKey = null, item = null;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const top = raw.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (top) {
      listKey = null; item = null;
      if (top[2].replace(/\s+#.*$/, '').trim() === '') { out[top[1]] = []; listKey = top[1]; }
      else out[top[1]] = scalar(top[2]);
      continue;
    }
    const start = raw.match(/^\s+-\s+([A-Za-z_][\w-]*):\s*(.*)$/);
    if (start && listKey) { item = { [start[1]]: scalar(start[2]) }; out[listKey].push(item); continue; }
    const cont = raw.match(/^\s+([A-Za-z_][\w-]*):\s*(.*)$/);
    if (cont && item) { item[cont[1]] = scalar(cont[2]); continue; }
    const bare = raw.match(/^\s+-\s+(.*)$/);
    if (bare && listKey) { out[listKey].push(scalar(bare[1])); continue; }
    throw new Error(`cannot read line: ${raw.trim()}`);
  }
  return out;
}

export function validateProfile(p, file = '') {
  const e = [];
  const name = file ? basename(file, '.yaml') : p?.id;
  if (!p.id || !/^[a-z]{2}-[A-Za-z]{2,3}-[a-z0-9-]+$/.test(p.id)) e.push('"id" must look like language-REGION-style-gender, e.g. en-NG-warm-female');
  if (file && p.id !== name) e.push(`"id" (${p.id}) must match the file name (${name})`);
  if (!['en', 'ar', 'fr', 'sw', 'ha', 'yo', 'ig', 'am', 'pt'].includes(p.language)) e.push('"language" must be an ISO 639-1 code this repo supports (en, ar, fr, sw, ha, yo, ig, am, pt)');
  if (!p.accent) e.push('"accent" is required');
  if (!Array.isArray(p.markets) || !p.markets.length || !p.markets.every(m => /^[A-Z]{2}$/.test(m))) e.push('"markets" must be a list of ISO country codes, e.g. [NG, GH]');
  if (!Array.isArray(p.providers) || !p.providers.length) e.push('"providers" must list at least one provider');
  for (const [i, pr] of (p.providers ?? []).entries()) {
    if (!PROVIDERS.includes(pr?.provider)) e.push(`provider ${i + 1}: "provider" must be one of ${PROVIDERS.join(', ')}`);
    if (pr?.voice == null && p.status !== 'needs-voice') e.push(`provider ${i + 1}: "voice" is empty; set it, or mark the profile "status: needs-voice"`);
    if (pr?.provider === 'azure' && pr.voice && !pr.voice.startsWith(p.language + '-')) e.push(`provider ${i + 1}: Azure voice ${pr.voice} is not a ${p.language} voice`);
  }
  if (p.approved_by && !/^\d{4}-\d{2}-\d{2}$/.test(String(p.approved_on ?? ''))) e.push('"approved_on" must be a date (YYYY-MM-DD) when "approved_by" is set');
  if (!p.licence) e.push('"licence" is required: say how commercial use is cleared');
  return e;
}

export function status(p) {
  if (p.status === 'needs-voice') return 'needs voice';
  return p.approved_by ? 'approved' : 'experimental';
}

export function loadProfiles(dir = PROFILES_DIR) {
  return readdirSync(dir).filter(f => f.endsWith('.yaml')).sort().map(f => {
    const file = join(dir, f);
    try { const p = parseYaml(readFileSync(file, 'utf8')); return { file, profile: p, errors: validateProfile(p, file) }; }
    catch (err) { return { file, profile: null, errors: [err.message] }; }
  });
}

export function loadProfile(id, dir = PROFILES_DIR) {
  const hit = loadProfiles(dir).find(x => x.profile?.id === id);
  if (!hit) throw new Error(`no profile "${id}" in ${dir}`);
  if (hit.errors.length) throw new Error(`profile ${id} is invalid: ${hit.errors.join('; ')}`);
  return hit.profile;
}

function main() {
  const a = process.argv.slice(2);
  const dir = a.includes('--dir') ? a[a.indexOf('--dir') + 1] : PROFILES_DIR;
  const all = loadProfiles(dir);
  const bad = all.filter(x => x.errors.length);
  const market = a.includes('--market') ? a[a.indexOf('--market') + 1]?.toUpperCase() : null;
  if (a.includes('--list') || market) {
    const rows = all.filter(x => x.profile && (!market || x.profile.markets?.includes(market)))
      .sort((x, y) => (status(x.profile) === 'approved' ? 0 : 1) - (status(y.profile) === 'approved' ? 0 : 1));
    console.log('| Profile | Accent | Markets | Voice | Status |\n| --- | --- | --- | --- | --- |');
    for (const { profile: p } of rows) console.log(`| ${p.id} | ${p.accent} | ${p.markets.join(', ')} | ${p.providers.map(v => `${v.provider}: ${v.voice ?? '–'}`).join('; ')} | ${status(p)} |`);
    if (market && !rows.length) console.log(`(no profile for ${market} yet: add one, see profiles/README.md)`);
  }
  for (const x of bad) console.error(`✗ ${basename(x.file)}: ${x.errors.join('; ')}`);
  if (!a.includes('--list') && !market) console.log(bad.length ? `\n${bad.length} invalid profile(s)` : `✓ ${all.length} profiles valid`);
  process.exit(bad.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
