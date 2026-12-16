#!/usr/bin/env node
// atelier-launch-video script check
//
// Checks a launch script (launch/<group>/script/<market>.md, format in
// reference/script-writer.md) against the product before anything is recorded:
// every claim has a source file that contains the quoted words; numbers and
// superlatives rest on a claim; the spoken lines fit the length; the hook works
// muted; the call to action closes the video.
//
//   node script-check.mjs launch/month-end-close/script/en-NG.md --root .
//   node script-check.mjs launch/*/script/*.md --require-approval
//   node script-check.mjs setting              # print "launchScript" from .atelier/config.json
//   node script-check.mjs setting auto         # approve | auto
//
// Options:
//   --root DIR            where claim sources are resolved from (default: current directory)
//   --require-approval    also fail unless the script is approved, or the setting is "auto"
//   --config FILE         default .atelier/config.json under --root
//   --json                print the results as JSON
//
// Exit codes: 0 every script passes, 1 a script fails, 2 bad input.

import { readFileSync, writeFileSync, existsSync, mkdirSync, realpathSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MODES = ['approve', 'auto'];
const SUPERLATIVE = /\b(best|fastest|first|only|#1|number one|leading|cheapest|most (?:accurate|secure|powerful))\b/i;
const FILLER = /\b(revolutionary|seamless(?:ly)?|game[- ]changing|cutting[- ]edge|powerful|world[- ]class|next[- ]gen(?:eration)?)\b/i;

export function parseScript(text) {
  const header = {};
  for (const m of text.matchAll(/^([A-Z][A-Za-z ]+):[ \t]*(.*)$/gm)) {
    const k = m[1].trim().toLowerCase();
    if (!(k in header)) header[k] = m[2].trim();
  }
  const title = (text.match(/^#\s+Launch script:\s*(.+)$/m) ?? [])[1]?.trim() ?? null;
  return { title, header, scenes: table(text, 'Scenes'), claims: table(text, 'Claims') };
}

function table(text, heading) {
  const sec = text.split(new RegExp(`^##\\s+${heading}\\s*$`, 'mi'))[1];
  if (!sec) return null;
  const lines = sec.split('\n');
  const start = lines.findIndex(l => /^\|/.test(l));
  if (start < 0) return [];
  const cols = cells(lines[start]).map(c => c.toLowerCase());
  const rows = [];
  for (let i = start + 2; i < lines.length && /^\|/.test(lines[i]); i++) {
    const c = cells(lines[i]);
    rows.push(Object.fromEntries(cols.map((k, j) => [k, (c[j] ?? '').trim()])));
  }
  return rows;
}

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(s => s.trim().replace(/\\\|/g, '|'));
}

const seconds = t => { const m = String(t).match(/^(\d+):([0-5]\d)$/); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const words = s => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu) ?? []).length;
// Numbers a viewer would read as a fact: digits, not the scene's own time or a URL.
const factNumbers = s => (String(s).replace(/\b\S+\.(com|app|io|co|ai|dev|org|net)\b\S*/gi, '').match(/\d[\d,.]*\s*(%|x|×|k|m|bn|hours?|hrs?|minutes?|mins?|seconds?|secs?|days?|weeks?)?/gi) ?? []);

export function checkScript(script, { root = '.', read = p => readFileSync(p, 'utf8'), exists = existsSync } = {}) {
  const errors = [], warnings = [];
  const h = script.header;
  if (!script.title) errors.push('missing the "# Launch script: <group>" title');
  const status = (h.status ?? '').toLowerCase();
  if (!['draft', 'approved'].includes(status)) errors.push('"Status:" must be draft or approved');
  if (status === 'approved' && !h['approved by']) errors.push('an approved script needs "Approved by:" with the name of the person who approved it');
  for (const k of ['market', 'product', 'length', 'cta']) if (!h[k]) errors.push(`missing "${k[0].toUpperCase() + k.slice(1)}:" in the header`);
  const length = Number(h.length), wpm = Number(h['words per minute'] || 150);
  if (h.length && !(length > 0)) errors.push('"Length:" is the target in seconds, e.g. 60');
  if (!(wpm >= 60 && wpm <= 260)) errors.push('"Words per minute:" should be between 60 and 260');

  const scenes = script.scenes, claims = script.claims;
  if (scenes === null) errors.push('missing the "## Scenes" table');
  if (claims === null) errors.push('missing the "## Claims" table (write the table even if it has no rows)');
  if (!scenes || !claims) return { errors, warnings, pass: false };
  if (!scenes.length) errors.push('the Scenes table has no rows');

  // Claims: unique, sourced, and the source holds the quoted words.
  const ids = new Set();
  for (const c of claims) {
    if (!/^C\d+$/.test(c.id ?? '')) { errors.push(`claim "${c.id}": IDs are C and a number`); continue; }
    if (ids.has(c.id)) errors.push(`claim ${c.id} is listed twice`);
    ids.add(c.id);
    const m = (c.source ?? '').match(/^`?([^\s"`]+)`?\s*(?:"([^"]+)")?/);
    if (!c.claim) errors.push(`${c.id}: no claim text`);
    if (!m) { errors.push(`${c.id}: no source; give a file and the words from it in quotes`); continue; }
    const path = resolve(root, m[1]);
    if (!exists(path)) { errors.push(`${c.id}: source ${m[1]} does not exist`); continue; }
    if (!m[2]) { errors.push(`${c.id}: quote the words from ${m[1]} that back the claim, in double quotes`); continue; }
    const norm = s => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ');
    if (!norm(read(path)).includes(norm(m[2]))) errors.push(`${c.id}: ${m[1]} doesn't contain "${m[2]}"`);
  }

  // Scenes: in time order from 0:00, claims exist, facts rest on claims.
  let last = -1, spokenWords = 0;
  const used = new Set();
  scenes.forEach((s, i) => {
    const n = s['#'] || String(i + 1);
    const t = seconds(s.time);
    if (t === null) errors.push(`scene ${n}: time "${s.time}" should be m:ss`);
    else {
      if (i === 0 && t !== 0) errors.push('the first scene starts at 0:00');
      if (t <= last) errors.push(`scene ${n}: starts at ${s.time}, not after the scene before`);
      if (length > 0 && t >= length) errors.push(`scene ${n}: starts at ${s.time}, past the ${length} s length`);
      last = t;
    }
    const refs = (s.claims ?? '').split(/[\s,]+/).filter(Boolean);
    for (const r of refs) { if (!ids.has(r)) errors.push(`scene ${n}: claim ${r} is not in the Claims table`); used.add(r); }
    const said = `${s.spoken ?? ''} ${s['on screen'] ?? ''}`;
    if (factNumbers(said).length && !refs.length) errors.push(`scene ${n}: states "${factNumbers(said)[0].trim()}" without a claim; add one with its source, or take the number out`);
    const sup = said.match(SUPERLATIVE);
    if (sup && !refs.length) errors.push(`scene ${n}: says "${sup[0]}" without a claim to back it`);
    const fill = said.match(FILLER);
    if (fill) warnings.push(`scene ${n}: "${fill[0]}" tells instead of shows; cut it or show the thing`);
    if (s.spoken && !s['on screen']) warnings.push(`scene ${n}: spoken with no on-screen text; make sure captions are burned in for muted viewers`);
    spokenWords += words(s.spoken ?? '');
  });
  for (const id of ids) if (!used.has(id)) warnings.push(`${id} is listed but no scene uses it`);

  // The hook works muted; the CTA closes; the narration fits.
  const first = scenes[0];
  if (first && !first['on screen']) errors.push('scene 1 (the hook) has no on-screen text; the first watch is usually muted');
  const lastScene = scenes[scenes.length - 1];
  const cta = (h.cta ?? '').toLowerCase();
  const tail = `${lastScene?.spoken ?? ''} ${lastScene?.['on screen'] ?? ''}`.toLowerCase();
  if (cta && !tail.includes(cta) && !tail.includes(cta.replace(/^\S+\s+/, ''))) errors.push(`the last scene doesn't show the call to action "${h.cta}"`);
  const spokenSec = Math.round((spokenWords / wpm) * 60);
  if (length > 0 && spokenSec > length * 1.1) errors.push(`the spoken lines take about ${spokenSec} s at ${wpm} words a minute; the length is ${length} s. Cut words or raise "Length:"`);
  else if (length > 0 && spokenSec > length * 0.95) warnings.push(`the spoken lines take about ${spokenSec} s of ${length} s, leaving little room for the product to breathe`);
  const product = (h.product ?? '').toLowerCase();
  const by10 = scenes.filter(s => (seconds(s.time) ?? 99) <= 10).map(s => `${s.spoken} ${s['on screen']} ${s.visual}`).join(' ').toLowerCase();
  if (product && !by10.includes(product)) warnings.push(`"${h.product}" isn't named or shown in the first 10 seconds`);

  return { status, spokenSeconds: spokenSec, length, errors, warnings, pass: errors.length === 0 };
}

export function readMode(config) {
  try { const v = JSON.parse(readFileSync(config, 'utf8')).launchScript; return MODES.includes(v) ? v : 'approve'; } catch { return 'approve'; }
}

function main() {
  const argv = process.argv.slice(2);
  const o = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--require-approval', '--json', '--help', '-h'].includes(a)) o[a.replace(/^-+/, '')] = true;
    else if (a === '--root' || a === '--config') o[a.slice(2)] = argv[++i];
    else o.files.push(a);
  }
  const root = resolve(o.root ?? '.');
  const config = resolve(o.config ?? join(root, '.atelier/config.json'));
  if (o.help || o.h || !o.files.length) { console.log('Usage: script-check.mjs SCRIPT.md... [--root DIR] [--require-approval] [--json]\n       script-check.mjs setting [approve|auto]'); process.exit(o.help || o.h ? 0 : 2); }

  if (o.files[0] === 'setting') {
    const v = o.files[1];
    if (!v) { console.log(`${readMode(config)}  ${config}`); process.exit(0); }
    if (!MODES.includes(v)) { console.error('Setting must be approve or auto'); process.exit(2); }
    let cfg = {};
    if (existsSync(config)) { try { cfg = JSON.parse(readFileSync(config, 'utf8')); } catch { console.error(`${config} is not valid JSON; fix it first`); process.exit(2); } }
    cfg.launchScript = v;
    mkdirSync(dirname(config), { recursive: true });
    writeFileSync(config, JSON.stringify(cfg, null, 2) + '\n');
    console.log(`launchScript: ${v}  saved in ${config}${v === 'auto' ? '\nScripts are still written and checked; videos render without waiting for approval.' : ''}`);
    process.exit(0);
  }

  const mode = readMode(config);
  const results = [];
  for (const f of o.files) {
    if (!existsSync(f)) { console.error(`No script at ${f}`); process.exit(2); }
    const r = checkScript(parseScript(readFileSync(f, 'utf8')), { root });
    if (o['require-approval'] && r.status !== 'approved' && mode !== 'auto') { r.errors.push(`not approved yet: show it to the user, then set "Status: approved" (the setting is "approve")`); r.pass = false; }
    results.push({ file: f, mode, ...r });
  }
  if (o.json) console.log(JSON.stringify(results, null, 2));
  else for (const r of results) {
    console.log(`${r.pass ? '✓' : '✗'} ${r.file}  ${r.status || '?'}, about ${r.spokenSeconds ?? '?'} s spoken of ${r.length || '?'} s`);
    for (const e of r.errors) console.log(`    ✗ ${e}`);
    for (const w of r.warnings) console.log(`    ! ${w}`);
  }
  process.exit(results.every(r => r.pass) ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
