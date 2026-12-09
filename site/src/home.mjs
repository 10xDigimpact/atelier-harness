// The landing page. Everything on it comes from the repository: the router's tiers, each
// skill's own description and status, the installer's agent list, the voice profiles, and
// real output from the review gate and the proof recorder.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Marked } from 'marked';

const TIERS = [
  { id: 'T0', name: 'Prototype', runs: ['Build with the design skill', 'Screenshots at three widths'] },
  { id: 'T1', name: 'Low risk', runs: ['Tests and checks', 'One fast AI review', 'Video proof if the UI changed'] },
  { id: 'T2', name: 'Everyday change', runs: ['Plan with planned files and acceptance criteria', 'Scope guard', 'Evaluator in a real browser', 'Full review: correctness, tests, standards'] },
  { id: 'T3', name: 'High risk', runs: ['Impact analysis and milestones', 'Deep review by two model families', 'Security review', 'Feature flag, rollback, human sign-off'] },
];

function agents(ROOT) {
  const src = readFileSync(join(ROOT, 'install.sh'), 'utf8');
  const start = src.indexOf('AGENTS="');
  if (start >= 0) {
    const block = src.slice(start + 8, src.indexOf('"\n', start + 8));
    const names = block.split('\n').filter(l => l.split('|').length === 4).map(l => l.split('|')[1]);
    if (names.length) return names;
  }
  // Older installer: read the names from its usage line.
  const usage = src.match(/Agents: ([a-z, -]+)/)?.[1] ?? '';
  return usage.split(/[ ,]+/).filter(a => a && a !== 'all');
}

function markets(ROOT) {
  const dir = join(ROOT, 'skills/atelier-voice/profiles');
  const out = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.yaml')).sort()) {
    const y = readFileSync(join(dir, f), 'utf8');
    // Short form for the page, without the parenthesis.
    const accent = y.match(/^accent:\s*(.+)$/m)?.[1].replace(/\s*\(.*\)\s*$/, '').trim();
    if (accent && !out.includes(accent)) out.push(accent);
  }
  return out;
}

async function sampleReview(ROOT) {
  const { gate, toMarkdown } = await import(pathToFileURL(join(ROOT, 'skills/atelier-review/scripts/review-gate.mjs')).href);
  const reviews = [
    { lens: 'correctness', findings: [{ severity: 'blocker', confidence: 'high', file: 'src/billing/invoice.ts', line: 42, title: 'Total ignores the discount when quantity is 0', evidence: 'invoiceTotal({ qty: 0, discount: 10 }) returns 10, expected 0' }] },
    { lens: 'tests', findings: [{ severity: 'minor', confidence: 'medium', file: 'src/billing/invoice.test.ts', line: 8, title: 'No test for a zero-quantity line', evidence: 'only qty >= 1 cases' }] },
    { lens: 'standards', findings: [] },
  ];
  return toMarkdown(gate(reviews, { blockOn: ['blocker'] }), { tier: 'T2' }).replace(/^<!--.*-->\n/, '').replace(/<details>[\s\S]*?<\/details>\n?/g, '').replace(/<sub>.*<\/sub>\n?/, '');
}

async function sampleProof(ROOT) {
  const { toMarkdown } = await import(pathToFileURL(join(ROOT, 'skills/atelier-pr-proof/scripts/record.mjs')).href);
  return toMarkdown({
    name: 'trial-signup', label: null, pass: true, url: 'http://localhost:4173', recordedAt: '2026-12-09T09:00:00.000Z', viewport: { width: 1280, height: 800 }, durationMs: 9400,
    chapters: [{ title: 'Open the landing page', startMs: 0, ok: true }, { title: 'Start a trial', startMs: 2100, ok: true }, { title: 'Create the account', startMs: 5600, ok: true }],
    consoleErrors: [], pageErrors: [], failedRequests: [], mp4: 'proof.mp4', gif: 'preview.gif', screenshots: [375, 768, 1440].map(w => ({ width: w, file: `final-w${w}.png` })),
  }).replace(/\nFiles: .*\n?$/, '\n');
}

export async function home({ layout, skills, ROOT, REPO, esc, frontmatter, status, agentsPage }) {
  const md = new Marked({ gfm: true });
  const cards = skills.map(n => {
    const raw = readFileSync(join(ROOT, 'skills', n, 'SKILL.md'), 'utf8');
    const { meta, body } = frontmatter(raw);
    const st = status(body);
    const line = (meta.description ?? '').split(/(?<=\.)\s/)[0];
    return `<li><a class="skill" href="skills/${n}.html"><span class="skill-name">${esc(n)}</span>${st ? `<span class="badge badge-${st}">${st}</span>` : ''}<span class="skill-desc">${esc(line)}</span></a></li>`;
  }).join('');
  const agentList = agents(ROOT);
  const accentList = markets(ROOT);
  const review = md.parse(await sampleReview(ROOT)).replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>')
    // Let file paths break after a slash, not mid-word, in the narrow panel.
    .replace(/<td><code>([^<]*)<\/code>/g, (_, p) => `<td><code>${p.replace(/\//g, '/<wbr>')}</code>`);
  const proof = md.parse(await sampleProof(ROOT)).replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');

  // The brand mark, large and quiet behind the hero, as on the social card. Paths come
  // from brand/; the A takes a tone near the ground and the strap the accent.
  const markPaths = [...readFileSync(join(ROOT, 'brand/svg/mark/mark-color.svg'), 'utf8').matchAll(/<path[^>]*d="([^"]+)"/g)].map(m => m[1]);
  const heroMark = markPaths.length === 2
    ? `<svg class="hero-mark" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><path class="frame" d="${markPaths[0]}"/><path class="strap" d="${markPaths[1]}"/></svg>`
    : '';

  const body = `
<section class="hero">
  ${heroMark}
  <p class="eyebrow">Open source · MIT · Works with ${agentList.length} coding agents</p>
  <h1>From first commit<br>to launch day.</h1>
  <p class="hero-sub">Atelier is a harness for AI coding agents. It decides how much process each change needs, holds every screen to a senior designer's bar, puts a video of the change in the pull request, and turns finished features into launch videos voiced for your market.</p>
  <div class="hero-actions">
    <a class="button" href="docs/getting-started.html">Get started</a>
    <a class="button ghost" href="${REPO}">View on GitHub</a>
  </div>
  <div class="install" aria-label="Install command"><span class="prompt" aria-hidden="true">$</span><code>npx skills@1.10.1 add 10xDigimpact/atelier-harness</code></div>
</section>

<section class="ladder-section" aria-labelledby="tiers">
  <div class="section-head">
    <p class="eyebrow">Risk tiers</p>
    <h2 id="tiers">Process that scales with the risk, not the habit.</h2>
    <p>Every change gets a tier from the files it touches and your <code>RISK.md</code>. A copy fix doesn't wait for a security review; a payments change doesn't skip one. Tiers only go up.</p>
  </div>
  <ol class="ladder">
    ${TIERS.map((t, i) => `<li class="rung rung-${i}"><div class="rung-head"><span class="tier">${t.id}</span><span class="tier-name">${t.name}</span></div><ul>${t.runs.map((r, j) => `<li${i > 0 && j === 0 ? ' class="plus"' : ''}>${esc(r)}</li>`).join('')}</ul></li>`).join('')}
  </ol>
  <p class="note">Each tier adds to the one before. The <a href="skills/atelier-router.html">router</a> sets the tier; scripts, not models, decide what blocks.</p>
</section>

<section class="split" aria-labelledby="proof">
  <div class="split-copy">
    <p class="eyebrow">In every pull request</p>
    <h2 id="proof">Reviewers see it working before they read the code.</h2>
    <p>The <a href="skills/atelier-pr-proof.html">proof recorder</a> plays a storyboard in a real browser and posts the video and screenshots on the PR. It fails if a step fails or the page logs an error.</p>
    <p>The <a href="skills/atelier-review.html">review gate</a> blocks only on findings that are severe enough for the tier, confident, and backed by evidence. Claude, Codex, Cursor or Gemini can do the reviewing.</p>
  </div>
  <div class="panels">
    <figure class="panel"><figcaption><span class="dot" aria-hidden="true"></span>Proof comment</figcaption><div class="panel-body">${proof}</div></figure>
    <figure class="panel"><figcaption><span class="dot dot-alt" aria-hidden="true"></span>Review gate</figcaption><div class="panel-body">${review}</div></figure>
  </div>
</section>

<section aria-labelledby="skills">
  <div class="section-head">
    <p class="eyebrow">The skills</p>
    <h2 id="skills">${skills.length} skills, one standard.</h2>
    <p>Plain Markdown in the open Agent Skills format. Every quality gate also runs in CI, so it holds whichever agent wrote the change.</p>
  </div>
  <ul class="skills">${cards}</ul>
</section>

<section class="split split-launch" aria-labelledby="launch">
  <div class="split-copy">
    <p class="eyebrow">Launch day</p>
    <h2 id="launch">Launch videos in your market's voice.</h2>
    <p>When a feature group is ready, <a href="skills/atelier-launch-video.html">atelier-launch-video</a> renders a hero video and 30 and 15 second cuts for every market, timed to narration from <a href="skills/atelier-voice.html">atelier-voice</a>, with captions and right-to-left layout for Arabic.</p>
  </div>
  <ul class="accents" aria-label="Voice profiles">${accentList.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
</section>

<section aria-labelledby="agents">
  <div class="section-head">
    <p class="eyebrow">Any agent</p>
    <h2 id="agents">Works with the agent your team already uses.</h2>
    <p>One installer, ${agentList.length} agents, every folder sourced from the agent's own documentation. <a href="${agentsPage}">See the list</a>.</p>
  </div>
  <ul class="agents">${agentList.map(a => `<li>${esc(a)}</li>`).join('')}</ul>
</section>

<section class="cta" aria-labelledby="start">
  <h2 id="start">Start with one command.</h2>
  <p>Then open your project and ask your agent to run <code>atelier-init</code>. It asks five questions and opens a setup PR.</p>
  <a class="button" href="docs/getting-started.html">Read the getting-started guide</a>
</section>`;

  return layout({ out: 'index.html', title: 'Atelier Harness: from first commit to launch day', description: 'An open-source harness for AI coding agents: risk tiers, award-grade UI by default, video proof in every PR, and launch videos in your market\'s voice.', body, nav: false });
}
