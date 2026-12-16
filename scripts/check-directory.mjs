#!/usr/bin/env node
// Checks this repository against the Claude plugin directory's automated rules, so
// a change can't quietly break the listing. The plugin folder is the repository root.
//
//   node scripts/check-directory.mjs                   # the full plugin at the repository root
//   node scripts/check-directory.mjs --edition plugin  # the directory edition, with the portal's
//                                                      # stricter rules for unverified organizations
//
// Rules from Anthropic's plugin pre-submission checklist:
//   https://claude.com/docs/plugins/pre-submission-checklist
// and the icon rule from `claude plugin validate` (ICON_MISSING): a square PNG at
// .claude-plugin/icon.png, 512 to 2048 px, under 2 MB.
//
// "error" = the portal blocks it (or we chose to treat it as blocking, e.g. the icon,
// which becomes permanent at first submission). "warn" = held for a reviewer or a
// portal warning: allowed, but worth knowing.

import { readFileSync, existsSync, statSync, realpathSync } from 'node:fs';
import { join, basename, extname, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KiB = 1024, MiB = 1024 * KiB;
const IMAGE_OR_FONT = /\.(png|jpe?g|gif|webp|svg|woff2?|ttf|otf)$/i;
const RESERVED = ['claude', 'anthropic', 'official', 'plugin', 'mcp', 'test'];
const SYSTEM_FILES = /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|__MACOSX)(\/|$)/;
const DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
// A package launcher followed by flags, then a package name. Pinned means name@1.2.3 (or ==1.2.3 for uvx).
const LAUNCHER = /\b(npx|bunx|uvx|pnpm dlx|yarn dlx|pipx run)\s+((?:--?[a-z-]+(?:=\S+)?\s+)*)(@?[a-z0-9][\w./-]*(?:@[^\s`'")]+|==[^\s`'")]+)?)/gi;
const EXACT = /(@|==)\d+\.\d+\.\d+([-+][\w.]+)?$/;

export function pngSize(buf) {
  if (buf.length < 24 || buf.toString('latin1', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function readmeWords(text) {
  return text.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
}

export function unpinnedLaunchers(text) {
  const out = [];
  for (const m of text.matchAll(LAUNCHER)) {
    const pkg = m[3];
    if (m[1] === 'uvx' ? !/==\d/.test(pkg) : !EXACT.test(pkg)) out.push(`${m[1]} ${pkg}`);
  }
  return out;
}

export function checkDirectory(root, files) {
  const problems = [];
  const add = (level, rule, detail) => problems.push({ level, rule, detail });
  const read = (f) => readFileSync(join(root, f));

  // Manifest and name
  const manifestPath = '.claude-plugin/plugin.json';
  let manifest = {};
  if (!files.includes(manifestPath)) add('error', 'manifest', `${manifestPath} is missing`);
  else {
    try { manifest = JSON.parse(read(manifestPath)); } catch (e) { add('error', 'manifest', `${manifestPath} is not valid JSON: ${e.message}`); }
    const name = manifest.name ?? '';
    if (/[^\x00-\x7f]/.test(name)) add('error', 'name', `name "${name}" has non-ASCII characters`);
    else if (!/^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/.test(name)) add('warn', 'name', `name "${name}" should be lowercase letters, digits and hyphens, up to 64 characters`);
    if (RESERVED.includes(name)) add('error', 'name', `name "${name}" is reserved`);
    for (const k of ['description', 'author', 'version']) if (!manifest[k]) add('warn', 'manifest', `plugin.json has no ${k}`);
  }

  // README and licence
  const readme = files.find(f => /^readme(\.md)?$/i.test(f));
  if (!readme) add('error', 'readme', 'no README in the plugin folder');
  else if (readmeWords(read(readme).toString('utf8')) < 40) add('error', 'readme', `${readme} has fewer than 40 words outside code blocks`);
  if (!files.includes('LICENSE') && !manifest.license) add('error', 'license', 'no LICENSE file and no license in plugin.json');

  // Icon (permanent once submitted, so missing or wrong is an error here)
  const icon = manifest.icon ?? '.claude-plugin/icon.png';
  if (!files.includes(icon)) add('error', 'icon', `no icon at ${icon}`);
  else {
    const buf = read(icon), size = pngSize(buf);
    if (!size) add('error', 'icon', `${icon} is not a PNG`);
    else {
      if (size.width !== size.height) add('error', 'icon', `${icon} is ${size.width}×${size.height}, not square`);
      if (size.width < 512 || size.width > 2048) add('error', 'icon', `${icon} is ${size.width} px; it must be 512 to 2048`);
    }
    if (buf.length >= 2 * MiB) add('error', 'icon', `${icon} is ${(buf.length / MiB).toFixed(1)} MB; it must be under 2 MB`);
  }

  // Files in the plugin folder
  if (files.length > 512) add('warn', 'files', `${files.length} files; over 512 is held for a reviewer`);
  const seen = new Map();
  for (const f of files) {
    if (SYSTEM_FILES.test(f)) add('error', 'files', `${f} is a macOS or Windows system file`);
    for (const part of f.split('/')) {
      if (/[:]/.test(part) || /[. ]$/.test(part) || DEVICE.test(part)) add('error', 'names', `${f}: "${part}" isn't a valid name on Windows`);
    }
    const lower = f.toLowerCase();
    if (seen.has(lower) && seen.get(lower) !== f) add('error', 'names', `${f} and ${seen.get(lower)} differ only by capitalization`);
    seen.set(lower, f);
    const full = join(root, f);
    if (!existsSync(full)) continue;
    const st = statSync(full);
    if (st.size >= 5 * MiB) add('error', 'files', `${f} is over 5 MiB`);
    if (!IMAGE_OR_FONT.test(f)) {
      if (st.size > 256 * KiB) add('warn', 'files', `${f} is ${Math.round(st.size / KiB)} KiB; files other than images and fonts over 256 KiB are held for a reviewer`);
      const head = readFileSync(full).subarray(0, 8000);
      if (head.includes(0)) add('warn', 'files', `${f} is a binary file the validator can't inspect; it is held for a reviewer`);
    }
  }

  // .gitattributes
  for (const f of files.filter(f => basename(f) === '.gitattributes')) {
    const t = read(f).toString('utf8');
    if (/\bexport-(ignore|subst)\b/.test(t)) add('error', 'gitattributes', `${f} uses export-ignore or export-subst`);
    if (/\bfilter=/.test(t)) add('error', 'gitattributes', `${f} sets a filter (Git LFS or similar)`);
    // A line-ending rule (text, eol, crlf) must pin eol=lf on its own line, so installed
    // files match what was validated. "-text" (binary) is fine.
    for (const line of t.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))) {
      const attrs = line.split(/\s+/).slice(1);
      const setsEndings = attrs.some(a => /^(text(=.*)?|eol=.*|crlf(=.*)?)$/.test(a));
      if (setsEndings && !attrs.includes('eol=lf')) add('error', 'gitattributes', `${f}: "${line}" sets line endings without eol=lf`);
    }
  }

  // Lockfile at the plugin root: Claude Code installs it, and a reviewer always checks that
  if (files.includes('package.json') && files.some(f => ['package-lock.json', 'npm-shrinkwrap.json', 'bun.lock', 'bun.lockb'].includes(f))) {
    add('warn', 'lockfile', 'package.json with a lockfile at the plugin root is held for a reviewer');
  }

  // Package launchers must name an exact version
  for (const f of files) {
    if (IMAGE_OR_FONT.test(f) || /package-lock\.json$/.test(f)) continue;
    const full = join(root, f);
    if (!existsSync(full) || statSync(full).size > 512 * KiB) continue;
    const text = readFileSync(full, 'utf8');
    for (const l of unpinnedLaunchers(text)) add('error', 'launcher', `${f}: "${l}" isn't pinned to an exact version`);
  }

  // Hooks
  if (files.includes('hooks/hooks.json')) {
    let h;
    try { h = JSON.parse(read('hooks/hooks.json')); } catch (e) { add('error', 'hooks', `hooks/hooks.json is invalid: ${e.message}`); }
    if (h && typeof h.hooks !== 'object' && !Array.isArray(h.modules)) add('error', 'hooks', 'hooks/hooks.json needs a top-level "hooks" object');
    if (manifest.hooks === './hooks/hooks.json' || manifest.hooks === 'hooks/hooks.json') add('warn', 'hooks', 'plugin.json lists hooks/hooks.json, which Claude Code loads on its own');
  }
  return problems;
}

// The rules the developer portal's Validate step applies to a plugin from an organization
// it hasn't marked Verified (as its report words them, December 2026; the listing links
// privacyPolicyUrl, supportUrl, documentationUrl and termsOfServiceUrl are fields its Listing step asks for): only Markdown,
// text, JSON, YAML and images; no hooks, scripts, AGENTS.md/CLAUDE.md or package files;
// no text that names a bundled image, downloads and runs code, or reads a credential.
const EDITION_TYPES = /\.(md|txt|json|ya?ml|png|jpe?g|gif|webp|ico)$/i;
const EDITION_IMAGE = /\.(png|jpe?g|gif|webp|ico)$/i;
const EDITION_BANNED_NAMES = /^(claude\.md|claude\.local\.md|agents\.md|package\.json|package-lock\.json|npm-shrinkwrap\.json|pnpm-workspace\.yaml|requirements\.txt|cmakelists\.txt|taskfile\.ya?ml|compose\.ya?ml|docker-compose\.ya?ml|hooks\.json|\.mcp\.json|\.lsp\.json|monitors\.json)$/i;
const EDITION_MANIFEST_KEYS = new Set(['name', 'displayName', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'icon', 'skills', 'categories', 'tags', 'contributors', '_comment', '$comment', 'privacyPolicyUrl', 'supportUrl', 'documentationUrl', 'termsOfServiceUrl']);
const DOWNLOAD_AND_RUN = /\b(curl|wget)\b[^\n|]*\|\s*(ba|z)?sh\b|\b(npx|bunx|uvx|pipx run|pnpm dlx|yarn dlx)\s+\S|\bnpm (i|install|ci)\b|\bpip install\b/;
const CREDENTIAL = /\$\{?[A-Z][A-Z0-9_]*(KEY|TOKEN|SECRET|PASSWORD)\b|\bprocess\.env\b|\bsecrets\.[A-Z_]/;

export function checkEdition(root, files) {
  const problems = checkDirectory(root, files);
  const add = (level, rule, detail) => problems.push({ level, rule, detail });
  const images = files.filter(f => EDITION_IMAGE.test(f));
  let nonImageBytes = 0;
  for (const f of files) {
    const name = basename(f);
    if (EDITION_BANNED_NAMES.test(name)) add('error', 'edition', `${f}: the directory refuses ${name} from unverified organizations`);
    else if (!EDITION_TYPES.test(f) && name !== 'LICENSE') add('error', 'edition', `${f}: only Markdown, text, JSON, YAML and images are accepted`);
    if (/(^|\/)(hooks|bin|node_modules|\.claude|commands|agents)\//.test(f)) add('error', 'edition', `${f}: hooks, bin, commands, agents and .claude folders aren't accepted`);
    if (f.startsWith('.claude-plugin/') && !['.claude-plugin/plugin.json'].includes(f) && !EDITION_IMAGE.test(f)) add('error', 'edition', `${f}: only plugin.json and images may sit in .claude-plugin`);
    if (EDITION_IMAGE.test(f)) continue;
    const buf = readFileSync(join(root, f));
    nonImageBytes += buf.length;
    const text = buf.toString('utf8');
    if (!Buffer.from(text, 'utf8').equals(buf) || buf.includes(0)) add('error', 'edition', `${f} isn't clean UTF-8 text`);
    if (text.startsWith('#!')) add('error', 'edition', `${f} starts with #!`);
    if (DOWNLOAD_AND_RUN.test(text)) add('error', 'edition', `${f}: "${text.match(DOWNLOAD_AND_RUN)[0]}" reads as a download-and-run or install command; link to the tool's own instructions instead`);
    if (CREDENTIAL.test(text)) add('error', 'edition', `${f}: "${text.match(CREDENTIAL)[0]}" reads as a credential from the user's machine`);
    for (const img of images) if (f !== '.claude-plugin/plugin.json' && (text.includes(img) || text.includes(basename(img)))) add('error', 'edition', `${f} names the bundled image ${img}; the directory refuses text that points at unread images`);
  }
  if (nonImageBytes > 500 * KiB) add('error', 'edition', `files other than images total ${Math.round(nonImageBytes / KiB)} KiB; the limit is 500 KiB`);
  if (files.includes('.claude-plugin/plugin.json')) {
    const m = JSON.parse(readFileSync(join(root, '.claude-plugin/plugin.json'), 'utf8'));
    for (const k of Object.keys(m)) if (!EDITION_MANIFEST_KEYS.has(k)) add('error', 'edition', `plugin.json field "${k}" isn't accepted from unverified organizations`);
  }
  return problems;
}

function main() {
  const base = process.env.ATELIER_DIRECTORY_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..');
  const ei = process.argv.indexOf('--edition');
  const edition = ei > 0 ? process.argv[ei + 1] : null;
  const root = edition ? join(base, edition) : base;
  const files = edition
    ? execFileSync('git', ['ls-files', '--others', '--cached', '--exclude-standard', '--', '.'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean)
    : execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  const problems = edition ? checkEdition(root, files) : checkDirectory(root, files);
  for (const p of problems) console.log(`${p.level === 'error' ? '✗' : '⚠'} [${p.rule}] ${p.detail}`);
  const errors = problems.filter(p => p.level === 'error').length;
  console.log(`${files.length} files checked: ${errors} error(s), ${problems.length - errors} warning(s)`);
  process.exit(errors ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
