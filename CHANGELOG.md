# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org).

## [Unreleased]

## [1.3.0] - 2026-12-16

A QA agent, PR videos that protect private data and get to the point, launch scripts checked against the product and approved before rendering, and Atelier in any Claude account with one download. Also fixes scripts doing nothing when installed through symlinks.

### Added
- Redaction in `atelier-pr-proof`: a storyboard's `redact` list masks elements by text, pattern, label, test id, placeholder or CSS selector, in every frame of the video and every screenshot, including content that appears later. Text shaped like a credential is masked without a rule. `fill` steps take `"secret": true`, or read their value from the environment with `{ "env": "NAME" }`, and the recorder refuses a storyboard that contains a credential-shaped value. `proof.md` reports what was masked. (#58)
- `publish.mjs` writes `draft.md` (the comment as it will read, and every file it would upload with its size) and posts nothing unless it gets `--yes`. The skill now stops for the user's approval between the two. The CI workflow from `atelier-init` passes `--yes`, since the team opted in to posting from CI. (#59)
- `assess.mjs` in `atelier-pr-proof` decides whether a PR should get a recording: from the changed files, title and description it returns `offer`, `auto_draft` or `none`, a suggested format (video or stills) and its reasons. Backend, test, docs and CI changes, and PRs that already show an image or video, get `none`. The project setting `"proof": "ask" | "always" | "never"` in `.atelier/config.json` decides between offering and drafting; `assess.mjs setting` reads and changes it. (#60)
- `record.mjs` makes `short.mp4`, a 6 to 20 second cut of the recording: actions and results play at normal speed, waits are sped up (4x to 60x), each action gets a 1.5x close-up, and the final state is held at the end and shown first as the cover (`cover.png`). The PR comment posts it in place of the full recording, which stays as `proof.mp4`. `--export-screenplay` writes the same cut as an open-capture Screenplay v1 file. (#61)
- `record.mjs --stills` takes screenshots without a video, for layout, spacing, colour, type and copy changes. Recording `--label after` next to a `--label before` writes `compare-w<width>.png` for each width: the two screenshots side by side under red Before and green After labels. The PR comment posts those pairs. (#62)
- `publish.mjs --gitlab --mr <iid>` posts proof to a GitLab merge request: each file goes to the project's uploads API through `glab api --form`, one note carries the summary, the video (which GitLab plays inline) and the screenshots, and the earlier proof note is deleted once the new one is up. A file the instance refuses is named in the note and left out. The draft step and `--dry-run` work the same way. (#63)
- New skill `atelier-qa` (beta): it reads the change, explores the running app from a seed, and writes a test plan in `.atelier/qa/<feature>.md` (scenarios typed happy, edge, negative, a11y or abuse, at the unit, API or end-to-end layer, plus a Not tested list) before writing standard Playwright and unit tests in the project's own folders. `plan-check.mjs` fails a plan that is malformed or too thin for its tier, and with `--generated` one whose scenarios have no test mentioning their ID. Rules for the tests follow Playwright's best practices, and broken tests may have their locators and waits fixed, never their assertions weakened. CI runs its tests as `qa-selftest`. (#64)
- `atelier-qa` gains an edge-case checklist (input, state, time, permissions and data, with example values) that the agent works through before writing the plan, and a guide to property-based tests for pure functions with fast-check or Hypothesis: which properties are worth checking, an example in each language, and what to do when one fails. (#65)
- `atelier-qa` gains abuse cases: for each OWASP Top 10:2025 category, what a test can try (another user's record, a member calling admin actions, internal URLs, injected script, extra fields, repeated logins, malformed requests) and what it should get back, with two Playwright examples. They run only against the local app or a preview, never production. For T3 it suggests optional deeper scans with Strix, Shannon or claude-code-security-review, with the user's permission. (#66)
- `atelier-qa` gains `bite-check.mjs`: it plants one small bug at a time in the lines a change touched (flipped comparison, swapped `&&` and `||`, negated condition, shifted boundary, off by one, `true` for `false`), runs the project's tests after each, and reports how many the tests caught and which they missed. The bar is 70% at T2 and 85% at T3. Generics, JSX, strings, comments, imports and test files are left alone. Every file is restored after each run and when the run is stopped. (#67)
- A banner for the README and for announcement posts, in the brand's palette and fonts: the tagline, what Atelier gives a coding agent, and its six stages (route, design, test, review, prove, launch). Two sizes, `brand/png/banner/readme-banner.png` (1600×720) and `social-banner.png` (1200×675), rendered from `brand/src/banner.html` by `scripts/build-banner.mjs`. The README now opens with it. (#68)
- `atelier-for-claude.zip`, one download for people who don't use a code repository: every skill as a `.skill` file, the design and review project kit, and a plain-language `START HERE.md` (what to turn on, where to upload, what to try, what each skill does). Built by `scripts/build-claude-kit.mjs` and attached to every release. The README's install section and the "Use in Claude" page now open with it. (#69)
- `atelier-launch-video` writes the script first and waits for approval. A script writer (`reference/script-writer.md`) lists what the video may claim, each with a source file and the words in it, picks a format, offers three hooks and writes one script per market. `script-check.mjs` checks it against the product: unsourced claims, numbers or superlatives, narration longer than the video, a hook that needs sound, a missing call to action. By default `render.mjs` refuses a market whose script isn't approved by name; `"launchScript": "auto"` in `.atelier/config.json` renders drafts and records that in the render log. A launch library (`reference/launch-library.md`) sums up what worked in 2026's most-watched SaaS and AI launch videos on X, from three published datasets, with a refresh routine every three months. (#70)
- `atelier-qa` writes a report for the pull request: `qa-report.mjs` turns the plan, its check and the bite-check result into `.atelier/qa/<feature>-report.md` with a verdict, the scenarios and their tests, the planted bugs the tests missed and the Not tested list. `atelier-review`'s tests reviewer reads it (a missed bug in changed behaviour is major, blocking at T3 for money, auth or data), and `atelier-router` now lists `atelier-qa` in the T1, T2 and T3 steps. (#72)
- Projects set up by `atelier-init` get a `qa` job in CI: from T1 it checks every QA plan the PR adds or changes against its tests; T2 and T3 need a plan and run the bite check against the project's tests (70% and 85%), with the report in the run summary. Repository variables set a faster test command and a bug budget, or turn parts off. `atelier-init` ignores the generated QA files. (#74)

### Changed
- The docs site's browser-tab icon is now the brand icon itself (the cream tile with the woven mark, `brand/svg/icon/icon-cream.svg`), with 32 and 48 px PNGs rendered from it, instead of the closed-weave small-size favicon. The files have new names, so browsers drop the old cached icon. (#71)

### Fixed
- Every script now runs when reached through a symlink. The `skills` installer links skills into place by default, and Node resolves symlinks for the running module but not for the path it was started with, so each script's entry check failed and it exited 0 without doing anything: recordings, checks and gates silently "passed". The check now resolves the real path, and a CI test runs all 21 scripts through a symlink. (#73)

## [1.2.1] - 2026-12-09

A privacy policy for the Claude plugin directory listing.

### Added
- Claude kit: every skill as a `.skill` file to add in Claude (Customize → Skills), with a description under claude.ai's 200-character limit, and a Claude Project kit for UI design and review (paste-in instructions, the design and review skills, their references and lenses, and the brief and design-system templates). Built by `scripts/build-claude-kit.mjs`, tested in CI, and attached to every release. A docs page, "Use in Claude", has the steps. Shipped in this release because v1.2.1 was tagged after #57 merged. (#57)
- Privacy page on the docs site (`project/privacy.html`, linked from every page's footer and the README): what each part of Atelier handles and where data goes. In short: Atelier collects nothing, and sends data only to services you set up yourself. (#56)
- The directory edition's manifest gives the listing a privacy policy, documentation and support link (`privacyPolicyUrl`, `documentationUrl`, `supportUrl`), which the portal's Listing step asks for. A site test checks they point at pages the site builds. (#56)

## [1.2.0] - 2026-12-09

A directory edition of Atelier that the Claude plugin directory accepts, and the docs site on the brand.

### Added
- Directory edition in `plugin/`: the Claude plugin directory accepts only Markdown, text, JSON, YAML and images from organizations it hasn't marked Verified, so this edition carries each skill's instructions, references and voice profiles, with a note pointing to the full install for scripts, templates and the Claude Code hook. It's generated from `skills/` by `scripts/build-directory-edition.mjs`; CI fails if it's out of date. (#55)
- `check-directory.mjs --edition plugin` applies the portal's stricter rules to the edition: accepted file types only, no install or download-and-run commands, no credential variables, no text naming a bundled image, accepted manifest fields, at most 500 KiB of text. (#55)

### Changed
- The docs site uses the brand: the logo in the header (reversed in dark mode), the brand favicon and app icon, the cream, ink, rust and coral palette, the social preview as the link-preview card, and the mark behind the home page's hero on wide screens. Headings are set in a bold, tight sans to sit with the logo, and labels in mono. Fraunces is no longer used. The logo, icons and social card are copied from `brand/` when the site is built, and a site test fails if they differ. (#54)
- `release.mjs bump` sets the version in the edition's manifest too, and `release.mjs check` fails if the two differ. `docs/claude-directory.md` covers submitting `plugin/`. (#55)

## [1.1.1] - 2026-12-09

One fix for the Claude plugin directory's validation.

### Fixed
- `.gitattributes` pins `eol=lf` on its `* text=auto` rule. The Claude plugin directory blocks line-ending rules without it, because installed files could differ from the validated ones. `scripts/check-directory.mjs` now checks this too, and the release test accepts a release with only a Fixed section. (#53)

## [1.1.0] - 2026-12-09

Ready for the Claude plugin directory: the brand's icon and logo, a README section on what Atelier runs and sends, every package launcher pinned to an exact version, and a CI check for the directory's rules.

### Added
- Brand kit in `brand/`: logo, mark, icons, favicons and the GitHub social preview, with colours and usage rules. The README header uses the logo, with a dark-mode version. (#51)
- Plugin icon (`.claude-plugin/icon.png`, the cream tile) and a display name for the Claude plugin directory listing. (#51)
- `scripts/check-directory.mjs`, run in CI: checks the repository against the Claude plugin directory's automated rules (manifest, name, README, licence, icon, file sizes and types, names, `.gitattributes`, pinned package launchers, hooks). (#51)
- README section "What it runs, sends and fetches", for users and for the directory's security scan. (#51)

### Changed
- Every `npx` launcher in the skills, the project workflow template, CI and the docs names an exact version (Playwright 1.65.2, wait-on 9.5.1, serve 14.2.8, skills 1.10.1), as the plugin directory requires. (#51)
- `docs/claude-directory.md` follows the current developer portal, with draft answers for its data-handling questions. (#51)

## [1.0.0] - 2026-12-09

First stable release. Atelier decides how much process each change needs (risk tiers T0–T3), holds UI to a design bar with checks in a real browser, records proof in every PR, reviews with reviewers scaled to the tier, and makes launch videos voiced for each market. It installs into 25 coding agents, every quality gate also runs in CI, and an eval suite measures what the process costs at each tier. Within v1, commands, file formats and CI job names won't change in a breaking way. Skills marked beta work and are tested, but haven't all been proven in live use yet; their status lines say what's outstanding.

### Added
- "Built by Digimpact Technologies" credit in the README and author URL in the Claude plugin manifest.
- Repository foundation: README, MIT license, governance, contribution and AI policies.
- Chat mode for every skill, so Atelier works in Claude chat and Cowork without a repository.
- Guide for listing in the Claude plugin directory (`docs/claude-directory.md`).
- Draft skills: `atelier-init`, `atelier-router`, `atelier-design`, `atelier-pr-proof`, `atelier-launch-video`, `atelier-voice`.
- Multi-agent installer and Claude Code plugin manifest.
- CI: skill validation.
- `atelier-design` render check (`skills/atelier-design/scripts/render-check.mjs`): full-page screenshots at 375, 768 and 1440 px plus deterministic checks for horizontal overflow, WCAG AA contrast, tiny text, placeholder copy, missing alt text, broken images, unnamed controls, small tap targets, gradient text, default fonts and console errors. Self-tested in CI against good and bad fixtures. (#3)
- `atelier-init` templates for `AGENTS.md`, `docs/PRODUCT.md`, `docs/DESIGN.md`, `RISK.md`, the PR template and a project CI workflow that runs tests and the render check. (#5)
- Gallery: ten fixed briefs, rules for a fair without/with comparison, an entry template and a submission form. (#6)
- Installer test for every supported agent on Linux and macOS, and Claude plugin validation in CI. (#7)
- `atelier-router` classifier (`skills/atelier-router/scripts/classify.mjs`): sets the minimum tier from `RISK.md` and the changed files; tiers only go up. Impact-analysis guide for T2/T3 using a code graph or `git grep`. Tested in CI against 20 cases. (#13)
- New skill `atelier-scope-guard`: compares the changed files with the plan's "Planned files" and fails on anything not planned or explained. Reads a plan file or the PR description. Tested in CI against 12 cases. (#14)
- `atelier-design` static detector (`skills/atelier-design/detector/detect.mjs`): 12 source-code rules for placeholder copy, missing alt text, removed focus outlines, hard-coded colours, AI-style gradients, default fonts and more. Tested in CI against good and bad fixtures. (#15)
- Claude Code hooks: after each edit, run the design detector on UI files and the scope guard against `.atelier/plan.md`, and show any errors to Claude. (#16)
- Projects set up by `atelier-init` run the tier, scope guard (T2/T3) and design scan in CI; the PR template gains "Planned files" and "Unplanned files"; optional code-graph setup for large repositories. (#17)
- `atelier-pr-proof` recorder (`skills/atelier-pr-proof/scripts/record.mjs`): plays a JSON storyboard in a real browser and saves a video with chapter titles and click highlights (WebM, plus H.264 MP4 and a GIF preview with ffmpeg), final screenshots at 375, 768 and 1440 px, and a summary. Fails when a step or expectation fails, the page logs an error or a request fails. Tested in CI. (#24)
- `atelier-pr-proof` publisher (`scripts/publish.mjs`): posts one proof comment on the PR with the summary, an inline video and screenshots via `gh pr comment --attach`, replaces its earlier comment, and falls back to a summary with a download link when the upload is refused. Dogfooded on this repository's PRs. (#25)
- Projects set up by `atelier-init` get a `proof` CI job that records changed storyboards in `.atelier/storyboards/` and posts the result on the PR; `atelier-init` writes a first storyboard. (#26)
- New skill `atelier-review`: a review plan scaled to the tier (T1 one fast pass; T2 correctness, tests, standards, plus design and security when relevant; T3 every lens at the deep class plus a second model family and human sign-off), six lens guides including the "standards" (CTO) view, a findings format, and a deterministic gate that blocks only on confident findings with evidence. Tested in CI. (#31)
- New skill `atelier-evaluate`: the evaluator checks the plan's acceptance criteria in a real browser; `coverage.mjs` marks each criterion passed, failed, unverified, uncovered or not run. Tested in CI. (#32)
- Projects set up by `atelier-init` get review jobs in CI that run with whichever provider has a key (Claude, OpenAI Codex, Cursor or Gemini; a second provider gives T3 its second opinion), then a gate in a separate job, and acceptance coverage for T2+ in the `proof` job; the PR template gains "Acceptance criteria". (#33)
- `atelier-voice`: 12 voice profiles for Nigerian, Kenyan, Tanzanian and South African English, Gulf, Egyptian and Moroccan Arabic and Modern Standard Arabic (Ghanaian and North African English await a voice); a profile validator; and `synth.mjs`, which turns a script into narration, cue timings, captions and a licence log via Azure or ElevenLabs with a shared pronunciation dictionary. Tested in CI against a mock API. (#34)
- `atelier-launch-video`: a Remotion template that renders the hero, 30 s and 15 s cuts at 1:1 and 9:16, a thumbnail and stills per market, timed to each market's voice, with burned-in captions, right-to-left layout and per-language on-screen text. Tested in CI with real renders. (#35)
- Tagged releases: `scripts/release.mjs` sets the version and closes the changelog section; publishing a GitHub release checks the tag, fills the notes and moves the major tag (`v1`). Projects set up by `atelier-init` pin their CI to the latest major tag. (#45)
- The installer supports 25 coding agents, with `--list`, comma-separated agents and `--agent universal` (`.agents/skills/`, read by most agents). Every agent's folders are listed with a source in `docs/agents.md`. (#46)
- Documentation site, built from the repository's own Markdown and published to GitHub Pages, with a landing page built from real tool output. Every page is link-tested and render-checked in CI. (#47)
- `render-check.mjs --ignore RULE,RULE` turns off named rules. (#47)
- Eval suite (`evals/`): one task per risk tier on a small invoicing app, run by Claude Code or Codex with and without Atelier. Hidden tests, the app's own tests and the task's allowed paths decide pass or fail, with no model judging. The report gives pass rate, cost, tokens, time and turns per tier, the cost ratio with and without Atelier, and the tier of each run's change. Self-tested on every PR with a stand-in agent; real runs start by hand from the `evals` workflow. (#48)
- Every skill is marked stable or beta. A beta skill's status line, and its page on the docs site, say what is still outstanding. (#49)

### Changed
- Commits no longer need a `Signed-off-by` line; the `dco` check is removed. Commit messages must instead explain what changed, why, and the checks run with their results. (#4)
- `install.sh --project` now installs for Cursor and Gemini CLI into `.agents/skills/`. (#7)
- Every workflow, and the project workflow `atelier-init` writes, uses the Node 24 versions of GitHub's actions (checkout v7, setup-node v7, upload-artifact v7, download-artifact v8). (#43)
- Every self-test that runs on every PR is a required check, and CI fails if a required check is missing or doesn't run on every PR (`scripts/check-ruleset.py`). (#44, #48)

### Fixed
- `atelier-pr-proof` no longer tells agents to run `gh pr create --attach`, which the CLI did not have when the skill was drafted. (#24)
- Installer folders: Codex user-wide is `~/.agents/skills`, Antigravity user-wide is `~/.gemini/config/skills`, and Copilot user-wide installs go to `~/.copilot/skills`. (#46)
- `render-check` no longer reports links inside a closed `<details>` as small tap targets. (#47)
- Docs site: "On this page" headings and page descriptions are no longer escaped twice. (#48)
- The router's `--prototype` flag now keeps concept work at T0 unless a risk rule (RISK.md, payments, auth, dependencies and the like) raises it; before, any code change raised it to T2. (#48)
- The ruleset check no longer counts a job that its `if` condition skips on pull requests as running on every PR. (#48)
- `release.mjs bump` changes only the version in `.claude-plugin/plugin.json` instead of rewriting the whole file. (#49)
