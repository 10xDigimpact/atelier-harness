# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org).

## [Unreleased]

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
- Eval suite (`evals/`): one task per risk tier on a small invoicing app, run by Claude Code or Codex with and without Atelier. Hidden tests, the app's own tests and the task's allowed paths decide pass or fail, with no model judging. The report gives pass rate, cost, tokens, time and turns per tier, the cost ratio with and without Atelier, and the tier of each run's change. Self-tested on every PR with a stand-in agent; real runs start by hand from the `evals` workflow.

### Changed
- Commits no longer need a `Signed-off-by` line; the `dco` check is removed. Commit messages must instead explain what changed, why, and the checks run with their results. (#4)
- `install.sh --project` now installs for Cursor and Gemini CLI into `.agents/skills/`. (#7)

### Fixed
- The router's `--prototype` flag now keeps concept work at T0 unless a risk rule (RISK.md, payments, auth, dependencies and the like) raises it; before, any code change raised it to T2.
- The ruleset check no longer counts a job that its `if` condition skips on pull requests as running on every PR.
- `atelier-pr-proof` no longer tells agents to run `gh pr create --attach`, which the CLI did not have when the skill was drafted. (#24)
