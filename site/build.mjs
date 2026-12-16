#!/usr/bin/env node
// Builds the Atelier Harness docs site into site/_dist from the repository's own Markdown,
// so the docs can't drift from the code. Every link is relative, so the same build works at
// 10xdigimpact.github.io/atelier-harness/ and at a custom domain.
//
//   cd site && npm ci && node build.mjs

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname, relative, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Marked } from 'marked';

const SITE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SITE, '..');
const OUT = join(SITE, '_dist');
const REPO = 'https://github.com/10xDigimpact/atelier-harness';

// ---------------------------------------------------------------------------
// What gets a page: repository file -> site path, grouped for the sidebar
// ---------------------------------------------------------------------------

const skills = readdirSync(join(ROOT, 'skills')).filter(n => existsSync(join(ROOT, 'skills', n, 'SKILL.md'))).sort();
export const PAGES = [
  { group: 'Start', src: 'site/content/getting-started.md', out: 'docs/getting-started.html', title: 'Getting started' },
  { group: 'Start', src: 'site/content/how-it-works.md', out: 'docs/how-it-works.html', title: 'How it works' },
  { group: 'Start', src: 'site/content/claude-chat.md', out: 'docs/claude-chat.html', title: 'Use in Claude' },
  ...skills.map(n => ({ group: 'Skills', src: `skills/${n}/SKILL.md`, out: `skills/${n}.html`, title: n })),
  { group: 'Guides', src: 'docs/agents.md', out: 'docs/agents.html', title: 'Supported agents' },
  { group: 'Guides', src: 'adapters/README.md', out: 'docs/adapters.html', title: 'Adapters and CI' },
  { group: 'Guides', src: 'docs/architecture.md', out: 'docs/architecture.html', title: 'Architecture' },
  { group: 'Guides', src: 'evals/README.md', out: 'docs/evals.html', title: 'Evals and cost' },
  { group: 'Guides', src: 'docs/claude-directory.md', out: 'docs/claude-plugin.html', title: 'Claude plugin' },
  { group: 'Project', src: 'ROADMAP.md', out: 'project/roadmap.html', title: 'Roadmap' },
  { group: 'Project', src: 'CHANGELOG.md', out: 'project/changelog.html', title: 'Changelog' },
  { group: 'Project', src: 'CONTRIBUTING.md', out: 'project/contributing.html', title: 'Contributing' },
  { group: 'Project', src: 'GOVERNANCE.md', out: 'project/governance.html', title: 'Governance' },
  { group: 'Project', src: 'AI_POLICY.md', out: 'project/ai-policy.html', title: 'AI policy' },
  { group: 'Project', src: 'SECURITY.md', out: 'project/security.html', title: 'Security' },
  { group: 'Project', src: 'site/content/privacy.md', out: 'project/privacy.html', title: 'Privacy' },
  { group: 'Project', src: 'CODE_OF_CONDUCT.md', out: 'project/code-of-conduct.html', title: 'Code of conduct' },
].filter(p => existsSync(join(ROOT, p.src)));
const BY_SRC = Object.fromEntries(PAGES.map(p => [p.src, p]));
export const AGENTS_PAGE = BY_SRC['docs/agents.md']?.out ?? 'docs/adapters.html';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slug = s => String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
const rel = (from, to) => { const r = posix.relative(posix.dirname(from), to); return r || posix.basename(to); };

function frontmatter(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return { meta: {}, body: md };
  const meta = {};
  for (const line of m[1].split('\n')) { const kv = line.match(/^([\w-]+):\s*(.*)$/); if (kv) meta[kv[1]] = kv[2]; }
  return { meta, body: md.slice(m[0].length) };
}

// Map a link in a Markdown file to the site page, or to GitHub for files without a page.
export function resolveLink(href, srcFile, outFile) {
  // "site:agents" in hand-written pages: the agents page, or the adapters page until it exists.
  if (href === 'site:agents') return rel(outFile, AGENTS_PAGE);
  if (/^([a-z]+:|#|\/\/)/i.test(href)) return href;
  const [path, hash] = href.split('#');
  if (!path) return href;
  const target = posix.normalize(posix.join(posix.dirname(srcFile), path)).replace(/\/$/, '');
  if (target.startsWith('..')) return href;
  const page = BY_SRC[target] ?? BY_SRC[`${target}/SKILL.md`] ?? (target === 'README.md' ? { out: 'index.html' } : null);
  if (page) return rel(outFile, page.out) + (hash ? `#${hash}` : '');
  const isDir = existsSync(join(ROOT, target)) && !/\.[a-z0-9]+$/i.test(target);
  return `${REPO}/${isDir ? 'tree' : 'blob'}/main/${target}${hash ? `#${hash}` : ''}`;
}

function markdown(md, srcFile, outFile) {
  const toc = [];
  const used = new Map();
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        let id = slug(text) || 'section';
        const n = used.get(id) ?? 0; used.set(id, n + 1); if (n) id = `${id}-${n}`;
        if (depth === 2 || depth === 3) toc.push({ depth, id, text: text.replace(/<[^>]+>/g, '') });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${text}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        const to = resolveLink(href, srcFile, outFile);
        const ext = /^https?:/.test(to) && !to.startsWith(REPO) ? ' rel="noopener"' : '';
        return `<a href="${esc(to)}"${title ? ` title="${esc(title)}"` : ''}${ext}>${text}</a>`;
      },
    },
  });
  // Wide tables scroll on their own instead of pushing the page sideways.
  const html = marked.parse(md).replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
  return { html, toc };
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

// The logo comes from brand/ (copied into assets/ at build time): colour on light, reversed on dark.
const LOGO = (r) => `<img class="logo-light" src="${r('assets/logo.svg')}" alt="Atelier Harness" width="133" height="28"><img class="logo-dark" src="${r('assets/logo-reversed.svg')}" alt="Atelier Harness" width="133" height="28">`;
// Absolute URL for link previews (og:image must be absolute). Override for a custom domain.
const SITE_URL = (process.env.ATELIER_SITE_URL ?? 'https://10xdigimpact.github.io/atelier-harness/').replace(/\/?$/, '/');

function layout({ out, title, description, body, toc = [], nav = true, wide = false }) {
  const r = p => rel(out, p);
  const groups = [...new Set(PAGES.map(p => p.group))];
  const sidebar = nav ? `
    <nav class="sidebar" aria-label="Documentation">
      ${groups.map(g => `<div class="nav-group"><p class="nav-title">${g}</p><ul>${PAGES.filter(p => p.group === g).map(p => `<li><a href="${r(p.out)}"${p.out === out ? ' aria-current="page"' : ''}>${esc(p.title)}</a></li>`).join('')}</ul></div>`).join('')}
    </nav>` : '';
  const onThisPage = toc.length > 2 ? `<aside class="toc" aria-label="On this page"><p class="nav-title">On this page</p><ul>${toc.map(t => `<li class="d${t.depth}"><a href="#${t.id}">${t.text}</a></li>`).join('')}</ul></aside>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}${out === 'index.html' ? '' : ' · Atelier Harness'}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE_URL}${out}">
<meta property="og:image" content="${SITE_URL}assets/social.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta property="og:image:alt" content="Atelier Harness: from first commit to launch day. Any agent. Beautiful by default.">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f4ecdd" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161a20" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${r('assets/icon.svg')}" type="image/svg+xml">
<link rel="icon" href="${r('assets/icon-32.png')}" type="image/png" sizes="32x32">
<link rel="icon" href="${r('assets/icon-48.png')}" type="image/png" sizes="48x48">
<link rel="apple-touch-icon" href="${r('assets/apple-touch-icon.png')}">
<link rel="stylesheet" href="${r('assets/site.css')}">
</head>
<body class="${nav ? 'has-nav' : 'home'}">
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <a class="brand" href="${r('index.html')}">${LOGO(r)}</a>
  <nav class="top-links" aria-label="Site">
    <a href="${r('docs/getting-started.html')}">Docs</a>
    <a href="${r('index.html')}#skills">Skills</a>
    <a href="${r(AGENTS_PAGE)}">Agents</a>
    <a href="${REPO}">GitHub</a>
  </nav>
  ${nav ? `<details class="mobile-nav"><summary>Menu</summary>${sidebar}</details>` : ''}
</header>
<div class="${nav ? 'docs-shell' : ''}">
${nav ? sidebar : ''}
<main id="main" class="${nav ? 'doc' : ''}${wide ? ' wide' : ''}">
${body}
</main>
${onThisPage}
</div>
<footer class="footer">
  <p>Atelier Harness is open source under the <a href="${REPO}/blob/main/LICENSE">MIT licence</a>. Built by <a href="https://digimpact.tech" rel="noopener">Digimpact Technologies</a>.</p>
  <p><a href="${REPO}">GitHub</a> · <a href="${r('project/changelog.html')}">Changelog</a> · <a href="${r('project/security.html')}">Security</a> · <a href="${r('project/privacy.html')}">Privacy</a></p>
</footer>
</body>
</html>
`;
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

function firstParagraph(html) {
  const m = html.match(/<p>([\s\S]*?)<\/p>/);
  return m ? decode(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().slice(0, 200) : '';
}

// Rendered Markdown is already escaped; plain text taken from it is decoded
// here so the layout's own escaping doesn't escape it twice.
function decode(s) {
  return s.replace(/&(quot|#39|lt|gt|amp);/g, (_, e) => ({ quot: '"', '#39': "'", lt: '<', gt: '>', amp: '&' })[e]);
}

function status(md) {
  const m = md.match(/^Status:\s*(.+)$/m);
  if (!m) return null;
  const s = m[1].toLowerCase();
  return s.includes('draft') ? 'draft' : s.includes('stable') ? 'stable' : 'beta';
}

function docPage(p) {
  const raw = readFileSync(join(ROOT, p.src), 'utf8');
  const { meta, body } = frontmatter(raw);
  let md = body.replace(/^Status:.*\n+/m, '');
  const { html, toc } = markdown(md, p.src, p.out);
  const isSkill = p.src.startsWith('skills/');
  const st = isSkill ? status(body) : null;
  const header = isSkill
    ? `<p class="eyebrow">Skill${st ? ` · <span class="badge badge-${st}">${st}</span>` : ''}</p>`
    : `<p class="eyebrow">${p.group}</p>`;
  const lede = isSkill && meta.description ? `<p class="lede">${esc(meta.description)}</p>` : '';
  // What a beta skill still needs, from its status line (e.g. "beta (v1.0). Pending … (#19)").
  const note = isSkill ? (body.match(/^Status:\s*\w+ \([^)]*\)\.\s+(.+)$/m)?.[1] ?? '') : '';
  const statusNote = note ? `<p class="status-note">${new Marked().parseInline(note)}</p>` : '';
  const source = `<p class="source"><a href="${REPO}/blob/main/${p.src}">Edit this page on GitHub</a></p>`;
  // A skill's H1 is its name; show it as written.
  const content = header + html.replace(/(<\/h1>)/, `$1${lede}${statusNote}`) + source;
  return layout({ out: p.out, title: isSkill ? p.title : (html.match(/<h1[^>]*>(?:<a[^>]*>#<\/a>)?([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]+>/g, '') ?? p.title), description: meta.description ?? firstParagraph(html), body: content, toc });
}

export async function build(home) {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, 'assets', 'fonts'), { recursive: true });
  for (const p of PAGES) {
    mkdirSync(dirname(join(OUT, p.out)), { recursive: true });
    writeFileSync(join(OUT, p.out), docPage(p));
  }
  writeFileSync(join(OUT, 'index.html'), await home({ layout, skills, ROOT, REPO, esc, frontmatter, status, agentsPage: AGENTS_PAGE }));
  writeFileSync(join(OUT, '404.html'), layout({ out: '404.html', title: 'Page not found', description: 'This page does not exist.', nav: false, body: `<section class="notfound"><p class="eyebrow">404</p><h1>This page isn't here.</h1><p>It may have moved when the docs were reorganised.</p><p><a class="button" href="index.html">Go to the start</a> <a class="button ghost" href="docs/getting-started.html">Getting started</a></p></section>` }));
  copyFileSync(join(SITE, 'src', 'site.css'), join(OUT, 'assets', 'site.css'));
  // Brand files, straight from brand/ so the site and the repo never drift.
  const brand = {
    'logo.svg': 'svg/logo/logo-horizontal-color.svg',
    'logo-reversed.svg': 'svg/logo/logo-horizontal-reversed.svg',
    // The tab icon is the brand icon itself. New file names, so browsers drop the old cached one.
    'icon.svg': 'svg/icon/icon-cream.svg',
    'icon-32.png': 'png/favicon/icon-32.png',
    'icon-48.png': 'png/favicon/icon-48.png',
    'apple-touch-icon.png': 'png/icon/icon-cream-square-1024.png',
    'social.png': 'png/social/github-social-preview.png',
  };
  for (const [to, from] of Object.entries(brand)) copyFileSync(join(ROOT, 'brand', from), join(OUT, 'assets', to));
  const fonts = {
    'instrument-sans.woff2': '@fontsource-variable/instrument-sans/files/instrument-sans-latin-wdth-normal.woff2',
    'jetbrains-mono.woff2': '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
  };
  for (const [to, from] of Object.entries(fonts)) copyFileSync(join(SITE, 'node_modules', from), join(OUT, 'assets', 'fonts', to));
  writeFileSync(join(OUT, '.nojekyll'), '');
  return PAGES.length + 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { home } = await import('./src/home.mjs');
  const n = await build(home);
  console.log(`Built ${n} pages into ${relative(process.cwd(), OUT) || OUT}`);
}
