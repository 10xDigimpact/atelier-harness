#!/usr/bin/env node
// Builds the site and checks it: every relative link and #anchor resolves, every link into
// this repository on GitHub points at a file that exists, every page has a title and a
// description, and the design detector finds no errors. The render check runs in CI.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, posix } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build } from './build.mjs';
import { home } from './src/home.mjs';

const SITE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SITE, '..');
const OUT = join(SITE, '_dist');
const REPO = 'https://github.com/10xDigimpact/atelier-harness/';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c || process.env.VERBOSE) console.log(`${c ? '✓' : '✗'} ${m}`); };

const n = await build(home);
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const pages = walk(OUT).filter(f => f.endsWith('.html'));
console.log(`Built ${n} pages; checking ${pages.length} HTML files`);

const ids = Object.fromEntries(pages.map(f => [f, new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))]));
let links = 0, repoLinks = 0;
for (const f of pages) {
  const html = readFileSync(f, 'utf8');
  const page = relative(OUT, f);
  ok(/<title>[^<]{3,}<\/title>/.test(html), `${page}: has a title`);
  ok(/<meta name="description" content="[^"]{20,}">/.test(html), `${page}: has a description`);
  ok((html.match(/<h1[\s>]/g) ?? []).length === 1, `${page}: exactly one h1`);
  for (const [, attr, url] of html.matchAll(/\s(href|src)="([^"]+)"/g)) {
    if (/^https:\/\/github\.com\/10xDigimpact\/atelier-harness\/(blob|tree)\/main\//.test(url)) {
      repoLinks++;
      const path = url.slice(REPO.length).replace(/^(blob|tree)\/main\//, '').split('#')[0];
      ok(existsSync(join(ROOT, path)), `${page}: GitHub link to ${path} exists in the repository`);
      continue;
    }
    if (/^([a-z]+:|\/\/)/i.test(url)) continue;
    links++;
    const [p, hash] = url.split('#');
    const target = p ? join(dirname(f), p) : f;
    ok(existsSync(target), `${page}: ${attr} ${url} resolves`);
    if (hash && existsSync(target) && target.endsWith('.html')) ok(ids[target]?.has(decodeURIComponent(hash)), `${page}: anchor #${hash} exists in ${relative(OUT, target)}`);
  }
}
console.log(`Checked ${links} relative links and ${repoLinks} links into the repository`);

// Real output on the home page, not placeholders.
const index = readFileSync(join(OUT, 'index.html'), 'utf8');
ok(index.includes('Total ignores the discount when quantity is 0') && index.includes('Open the landing page'), 'home page shows real review-gate and proof output');
ok((index.match(/class="skill"/g) ?? []).length === readdirSync(join(ROOT, 'skills')).filter(d => existsSync(join(ROOT, 'skills', d, 'SKILL.md'))).length, 'home page lists every skill');
ok(!/lorem ipsum|TODO|placeholder/i.test(index), 'no placeholder copy on the home page');
const agentCount = Number(index.match(/Works with (\d+) coding agents/)?.[1] ?? 0);
ok(agentCount >= 6 && !/\b0 agents\b/.test(index), `home page agent count comes from the installer (${agentCount})`);

// A beta skill's page says what it still needs; its status line is the source.
for (const n of readdirSync(join(ROOT, 'skills')).filter(d => existsSync(join(ROOT, 'skills', d, 'SKILL.md')))) {
  const st = readFileSync(join(ROOT, 'skills', n, 'SKILL.md'), 'utf8').match(/^Status:\s*(\w+)/m)?.[1];
  const page = readFileSync(join(OUT, 'skills', `${n}.html`), 'utf8');
  if (st === 'beta') ok(/class="status-note">[^<]*\S/.test(page), `${n}: beta page says what is outstanding`);
  ok(st === 'stable' || st === 'beta', `${n}: status is stable or beta (${st})`);
}

// The directory edition's listing links (plugin.json) point at pages this site builds.
{
  const edition = JSON.parse(readFileSync(join(ROOT, 'plugin/.claude-plugin/plugin.json'), 'utf8'));
  for (const key of ['privacyPolicyUrl', 'documentationUrl', 'homepage']) {
    const url = edition[key] ?? '';
    const path = url.replace(/^https:\/\/10xdigimpact\.github\.io\/atelier-harness\//, '') || 'index.html';
    ok(url.startsWith('https://10xdigimpact.github.io/atelier-harness/') && existsSync(join(OUT, path)), `plugin.json ${key} is a page on this site (${path})`);
  }
}

// Nothing is escaped twice (e.g. &amp;quot; shows as &quot; on the page).
const doubled = pages.filter(f => /&amp;(quot|#39|lt|gt|amp);/.test(readFileSync(f, 'utf8')));
ok(doubled.length === 0, `no double-escaped text${doubled.length ? ': ' + doubled.map(f => f.slice(OUT.length + 1)).join(', ') : ''}`);

// Fonts and assets are self-hosted.
for (const font of ['instrument-sans', 'jetbrains-mono']) ok(statSync(join(OUT, 'assets/fonts', `${font}.woff2`)).size > 10000, `${font} font is self-hosted`);

// Brand: the site's logo, icons and social card are the files in brand/, unchanged,
// and the palette is the brand's.
for (const [asset, src] of Object.entries({ 'logo.svg': 'svg/logo/logo-horizontal-color.svg', 'logo-reversed.svg': 'svg/logo/logo-horizontal-reversed.svg', 'icon.svg': 'svg/icon/icon-cream.svg', 'icon-32.png': 'png/favicon/icon-32.png', 'icon-48.png': 'png/favicon/icon-48.png', 'apple-touch-icon.png': 'png/icon/icon-cream-square-1024.png', 'social.png': 'png/social/github-social-preview.png' })) {
  ok(readFileSync(join(OUT, 'assets', asset)).equals(readFileSync(join(ROOT, 'brand', src))), `assets/${asset} is brand/${src}`);
}
const css = readFileSync(join(OUT, 'assets/site.css'), 'utf8').toLowerCase();
for (const [name, hex] of [['cream', '#f4ecdd'], ['ink', '#161a20'], ['rust', '#a8431f'], ['coral', '#f0765a']]) ok(css.includes(hex), `the CSS uses the brand ${name} (${hex})`);
ok(!css.includes('fraunces'), 'the CSS no longer loads Fraunces');
for (const f of pages) {
  const html = readFileSync(f, 'utf8'), rel = f.slice(OUT.length + 1);
  ok(/<a class="brand"[^>]*><img class="logo-light"[^>]*alt="Atelier Harness"[^>]*><img class="logo-dark"/.test(html), `${rel}: header shows the brand logo, light and dark`);
  ok(/<meta property="og:image" content="https:\/\/[^"]+\/assets\/social\.png">/.test(html), `${rel}: link previews use the brand social card (absolute URL)`);
}
ok(!/fonts\.googleapis|fonts\.gstatic/.test(readFileSync(join(OUT, 'assets/site.css'), 'utf8')), 'no third-party font requests');

// Atelier's own design detector on the built site.
const det = (() => { try { return { code: 0, out: execFileSync(process.execPath, [join(ROOT, 'skills/atelier-design/detector/detect.mjs'), '--json', OUT], { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, out: e.stdout }; } })();
const findings = JSON.parse(det.out || '{"findings":[]}').findings ?? [];
const errors = findings.filter(x => x.severity === 'error');
ok(errors.length === 0, `design detector: ${errors.length} errors${errors.length ? ': ' + errors.slice(0, 3).map(e => `${e.rule} ${e.file}:${e.line}`).join(', ') : ''} (${findings.length - errors.length} warnings)`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
