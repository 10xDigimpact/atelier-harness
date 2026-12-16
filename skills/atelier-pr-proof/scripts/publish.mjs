#!/usr/bin/env node
// atelier-pr-proof publisher
//
// Posts recorder output to a pull request as one comment: the summary table, the
// video as an inline player, and the screenshots. Uses `gh pr comment --attach`
// (GitHub CLI 2.99+), which uploads the media to GitHub. If the CLI is older, or GitHub
// refuses the upload (it refuses the built-in GitHub Actions token), it posts the summary
// and a link to where the files are (for example the CI run's artifact).
// Replaces its own earlier proof comment so each PR keeps one, up to date.
//
// Nothing is posted without --yes. Without it, the comment is written to draft.md in
// the first proof folder, with the list of files it would attach, so the user can look
// at both first. A CI workflow that a team set up to post proof passes --yes itself.
//
//   node publish.mjs --pr 42 .atelier/recordings/checkout          # writes draft.md, posts nothing
//   node publish.mjs --pr 42 --yes .atelier/recordings/checkout    # posts it
//   node publish.mjs --pr 42 --artifact-url "$URL" .atelier/recordings/*
//   node publish.mjs --dry-run .atelier/recordings/checkout     # print the comment, post nothing
//
// A proof folder holds proof.json (from record.mjs), or before/ and after/ folders that do.
//
// Options:
//   --pr N             pull request number (default: from GITHUB_EVENT_PATH in Actions)
//   --repo OWNER/NAME  default: GITHUB_REPOSITORY, or the current repository
//   --artifact-url URL link shown for the full files (CI artifact, preview storage)
//   --no-media         post the summary only
//   --yes              post the comment (otherwise only draft.md is written)
//   --dry-run          print the body and the gh command; write and post nothing
//   --strict           exit 1 unless the comment was posted with its media (default: warn and exit 0;
//                      the recorder is the check, publishing is reporting)
//
// Exit codes: 0 posted, drafted or dry run, 1 with --strict when the media or the comment could not be posted, 2 bad input.

import { readFileSync, existsSync, statSync, writeFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { toMarkdown } from './record.mjs';

export const MARKER = '<!-- atelier-proof -->';
// GitHub's attachment limits: 10 MB for images and GIFs, 10 MB for videos on free plans (100 MB on paid).
// https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files
export const LIMITS = { image: 10 * 1024 * 1024, video: 10 * 1024 * 1024 };

export function loadProofs(dirs) {
  const proofs = [];
  for (const d of dirs) {
    const dir = resolve(d);
    if (existsSync(join(dir, 'proof.json'))) { proofs.push({ dir, ...read(dir) }); continue; }
    const labelled = existsSync(dir) ? readdirSync(dir).filter(n => existsSync(join(dir, n, 'proof.json'))) : [];
    if (!labelled.length) throw new Error(`no proof.json in ${d} or its label folders`);
    const order = n => (n === 'before' ? 0 : n === 'after' ? 2 : 1);
    labelled.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    for (const n of labelled) proofs.push({ dir: join(dir, n), ...read(join(dir, n)) });
  }
  return proofs;
}

function read(dir) { return { proof: JSON.parse(readFileSync(join(dir, 'proof.json'), 'utf8')) }; }

// Returns { body, attach: [paths], skipped: [notes] }. Media references use the same path
// strings as --attach, so the CLI swaps each one for its uploaded URL.
export function buildBody(proofs, { media = true, artifactUrl = null, limits = LIMITS } = {}) {
  const attach = [], skipped = [];
  const use = (dir, file, kind) => {
    if (!media || !file) return null;
    const p = join(dir, file);
    if (!existsSync(p)) return null;
    const size = statSync(p).size;
    if (size > limits[kind]) { skipped.push(`${file} (${(size / 1048576).toFixed(1)} MB) is over GitHub's ${limits[kind] / 1048576} MB limit`); return null; }
    attach.push(p);
    return p;
  };

  const allPass = proofs.every(x => x.proof.pass);
  const out = [MARKER, `## ${allPass ? '✅' : '❌'} Atelier proof`, ''];
  const groups = groupByName(proofs);

  for (const [name, items] of groups) {
    const ba = items.length === 2 && items[0].proof.label === 'before' && items[1].proof.label === 'after';
    if (ba) {
      out.push(`### ${name}: before and after`, '');
      const compare = (items[1].proof.compare ?? []).map(c => ({ w: c.width, ref: use(items[1].dir, c.file, 'image') })).filter(c => c.ref);
      if (compare.length) {
        // Stitched pairs from record.mjs: one image per width, before on the left.
        for (const c of compare) out.push(`**${c.w} px**`, '', `![Before and after at ${c.w} px](${c.ref})`, '');
      } else {
        out.push('| Before | After |', '| --- | --- |');
        const cell = x => { const g = use(x.dir, x.proof.gif, 'image'); return g ? `![${x.proof.label}](${g})` : status(x.proof); };
        out.push(`| ${cell(items[0])} | ${cell(items[1])} |`, '');
      }
      for (const x of items) out.push(summary(x.proof), '');
      const v = use(items[1].dir, items[1].proof.short ?? items[1].proof.mp4 ?? items[1].proof.video, 'video');
      if (v) out.push('Video of the change (after):', '', `![](${v})`, '');
      if (!compare.length) out.push(...shots(items[1], use));
      continue;
    }
    for (const x of items) {
      out.push(summary(x.proof), '');
      const v = use(x.dir, x.proof.short ?? x.proof.mp4 ?? x.proof.video, 'video');
      if (v) out.push(`![](${v})`, '');
      out.push(...shots(x, use));
    }
  }

  if (skipped.length) out.push('Not attached: ' + skipped.join('; ') + '.', '');
  if (artifactUrl) out.push(`Full recordings and screenshots: [download](${artifactUrl}).`, '');
  out.push('<sub>Recorded by `atelier-pr-proof`. Each push replaces this comment.</sub>');
  return { body: out.join('\n') + '\n', attach, skipped };
}

function summary(p) {
  // The recorder's own summary, minus its file list, with the heading one level down.
  return toMarkdown(p).replace(/^### /, '#### ').replace(/\nFiles: .*\n?$/, '').trim();
}

function shots(x, use) {
  const cells = x.proof.screenshots.map(s => ({ w: s.width, ref: use(x.dir, s.file, 'image') })).filter(c => c.ref);
  if (!cells.length) return [];
  return [`| ${cells.map(c => `${c.w} px`).join(' | ')} |`, `| ${cells.map(() => '---').join(' | ')} |`, `| ${cells.map(c => `![${c.w} px](${c.ref})`).join(' | ')} |`, ''];
}

function status(p) { return p.pass ? '✅' : '❌'; }

function groupByName(proofs) {
  const m = new Map();
  for (const x of proofs) { if (!m.has(x.proof.name)) m.set(x.proof.name, []); m.get(x.proof.name).push(x); }
  return m;
}

// The draft shown to the user before anything leaves the machine: the comment as it will
// read, then every file that would be uploaded with its size.
export function buildDraft({ body, attach, skipped }, { pr = null, repo = null } = {}) {
  const where = pr ? `PR #${pr}${repo ? ` in ${repo}` : ''}` : 'the pull request';
  const lines = [
    `<!-- Draft of the proof comment for ${where}. Nothing has been posted. -->`,
    '',
    body.trimEnd(),
    '',
    '---',
    '',
    `**Files that would be uploaded to GitHub (${attach.length}):**`,
    '',
    ...(attach.length ? attach.map(a => `- \`${a}\` (${(statSync(a).size / 1048576).toFixed(1)} MB)`) : ['- none']),
    ...(skipped.length ? ['', `Left out: ${skipped.join('; ')}.`] : []),
    '',
    'Watch the video and open each screenshot. Check that nothing private shows. Then post with `--yes`.',
  ];
  return lines.join('\n') + '\n';
}

export function ghSupportsAttach(run = execFileSync) {
  try { return /--attach\b/.test(run('gh', ['pr', 'comment', '--help'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })); }
  catch { return false; }
}

function prFromEvent() {
  const p = process.env.GITHUB_EVENT_PATH;
  if (!p || !existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')).pull_request?.number ?? null; } catch { return null; }
}

function removeOldProofComments(repo, pr, keepId) {
  let removed = 0;
  try {
    const raw = execFileSync('gh', ['api', '--paginate', `repos/${repo}/issues/${pr}/comments`, '--jq', `.[] | select(.body | contains("${MARKER}")) | .id`], { encoding: 'utf8' });
    for (const id of raw.split('\n').filter(Boolean).filter(id => id !== keepId)) {
      try { execFileSync('gh', ['api', '-X', 'DELETE', `repos/${repo}/issues/comments/${id}`], { stdio: 'ignore' }); removed++; } catch { /* not ours to delete */ }
    }
  } catch { /* listing failed; post anyway */ }
  return removed;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args._.length) {
    console.log('Usage: publish.mjs [--pr N] [--repo OWNER/NAME] [--artifact-url URL] [--no-media] [--yes] [--dry-run] [--strict] PROOF_DIR...');
    process.exit(args.help ? 0 : 2);
  }
  let proofs;
  try { proofs = loadProofs(args._); } catch (e) { console.error(e.message); process.exit(2); }

  const canAttach = !args['no-media'] && (args['dry-run'] || ghSupportsAttach());
  const { body, attach, skipped } = buildBody(proofs, { media: canAttach, artifactUrl: args['artifact-url'] ?? null });
  const note = !args['no-media'] && !canAttach ? 'GitHub CLI 2.99 or later is needed to attach media; posting the summary only.' : null;
  const finalBody = note ? body.replace('<sub>', `${note}\n\n<sub>`) : body;

  const pr = args.pr ?? prFromEvent();
  const repo = args.repo ?? process.env.GITHUB_REPOSITORY ?? null;
  const ghArgs = ['pr', 'comment', String(pr ?? '<PR>'), ...(repo ? ['--repo', repo] : []), '--body-file', '<body.md>', ...attach.flatMap(a => ['--attach', a])];

  if (args['dry-run']) {
    console.log(finalBody);
    console.log(`---\ngh ${ghArgs.join(' ')}`);
    if (skipped.length) console.log(`skipped: ${skipped.join('; ')}`);
    process.exit(0);
  }
  if (!args.yes) {
    const draftFile = join(resolve(args._[0]), 'draft.md');
    writeFileSync(draftFile, buildDraft({ body: finalBody, attach, skipped }, { pr, repo }));
    console.log(`Draft written: ${draftFile}`);
    console.log(`  would attach: ${attach.length ? attach.map(a => basename(a)).join(', ') : 'none'}`);
    console.log('Nothing posted. Show the user the draft and the files; once they agree, run again with --yes.');
    if (process.env.GITHUB_ACTIONS) console.log('::notice::Proof comment drafted, not posted. Add --yes to the publish step to post from CI.');
    process.exit(0);
  }
  if (!pr) { console.error('Give --pr N (or run on a pull_request event in GitHub Actions)'); process.exit(2); }
  if (note) console.log(`::warning::${note}`);

  const bodyFile = join(mkdtempSync(join(tmpdir(), 'atelier-proof-')), 'body.md');
  writeFileSync(bodyFile, finalBody);
  ghArgs[ghArgs.indexOf('<body.md>')] = bodyFile;

  const target = repo ?? (() => { try { return execFileSync('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], { encoding: 'utf8' }).trim(); } catch { return null; } })();
  const post = (argv, body) => {
    writeFileSync(bodyFile, body);
    const url = execFileSync('gh', argv, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const newId = (url.match(/issuecomment-(\d+)/) ?? [])[1];
    // Remove earlier proof comments only once the new one is up.
    const removed = target && newId ? removeOldProofComments(target, pr, newId) : 0;
    return { url, removed };
  };

  let mediaError = null;
  try {
    const { url, removed } = post(ghArgs, finalBody);
    console.log(`Posted proof to PR #${pr}${removed ? ` (replaced ${removed} earlier comment(s))` : ''}: ${url}`);
    console.log(`  attached: ${attach.length ? attach.map(a => basename(a)).join(', ') : 'none'}`);
    process.exit(note && args.strict ? 1 : 0);
  } catch (e) {
    mediaError = firstLines(e);
    if (!attach.length) return fail(`Could not post the proof comment: ${mediaError}`, args.strict);
  }

  // Uploading was refused (GitHub refuses the built-in Actions token, for example). Post the summary
  // without media so the PR still shows the result, and say where the files are.
  console.log(`::warning::Media not attached: ${mediaError}`);
  const { body: plain } = buildBody(proofs, { media: false, artifactUrl: args['artifact-url'] ?? null });
  const reason = mediaError.replace(/\s*no comment was posted\.?/i, '').replace(/\/\S*\/([^/\s]+)/g, '$1').replace(/\s+/g, ' ').trim().slice(0, 160);
  const why = `Media could not be attached here (${reason}). ${args['artifact-url'] ? 'Use the download link above.' : 'See the CI run for the files.'} To attach media from CI, see "Media from CI" in atelier-pr-proof.`;
  const summaryArgs = ghArgs.filter((a, i) => a !== '--attach' && ghArgs[i - 1] !== '--attach');
  try {
    const { url, removed } = post(summaryArgs, plain.replace('<sub>', `${why}\n\n<sub>`));
    console.log(`Posted proof summary (no media) to PR #${pr}${removed ? ` (replaced ${removed} earlier comment(s))` : ''}: ${url}`);
    process.exit(args.strict ? 1 : 0);
  } catch (e) {
    return fail(`Could not post the proof comment: ${firstLines(e)}`, args.strict);
  }
}

function fail(msg, strict) {
  console.log(`::warning::${msg}`);
  process.exit(strict ? 1 : 0);
}

function firstLines(e) { return String(e.stderr || e.message).split('\n').filter(Boolean).slice(0, 3).join(' '); }

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') o.help = true;
    else if (['--no-media', '--dry-run', '--strict', '--yes'].includes(a)) o[a.slice(2)] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i];
    else o._.push(a);
  }
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
