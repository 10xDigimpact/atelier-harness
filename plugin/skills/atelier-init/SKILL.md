---
name: atelier-init
description: Set up a project to use Atelier Harness. Use when the user says "run atelier-init", "set up Atelier", or starts a new product with Atelier. Writes AGENTS.md, docs/PRODUCT.md, docs/DESIGN.md, RISK.md, CI workflows (tests, tier, scope guard, design scan, render check) and a PR template, then opens a setup PR.
---

> **Directory edition.** This copy of `atelier-init` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-init

Status: beta (v1.0). The project CI workflow it writes is tested here but has not yet run on a real project ([#19](https://github.com/10xDigimpact/atelier-harness/issues/19)).

Sets up the current repository so every later task runs through Atelier. Run once per project.

## 1. Ask at most five questions

Ask in one message; if the user doesn't answer one, assume and say what you assumed.

1. What is the product, and who is it for?
2. Brand feel in three words (e.g. "calm, precise, premium").
3. Two or three products or sites whose look you admire, and one you don't.
4. Which areas are critical? (Default: login and permissions, payments and billing, data migrations, public APIs, shared UI components.)
5. Target markets and languages for launches (e.g. Nigeria and Kenya in English; Saudi Arabia in Arabic).

## 2. Write these files from the templates

Copy each template from `templates/` (next to this file) and fill every `{{PLACEHOLDER}}` from the answers and from what you can read in the repository (package scripts, folder layout, existing styles).

| Write to | From template | Notes |
| --- | --- | --- |
| `AGENTS.md` | `templates/AGENTS.md` | Under 100 lines. Fill commands from the repo's real scripts. |
| `CLAUDE.md` | (none) | One line: `@AGENTS.md`, so Claude Code reads the same file. |
| `docs/PRODUCT.md` | `templates/PRODUCT.md` | List anything you assumed under "Assumptions". |
| `docs/DESIGN.md` | `templates/DESIGN.md` | Follow `atelier-design` step 3. Check every text/background pair for WCAG AA. If the project already has styles, record what exists before proposing changes. |
| `RISK.md` | `templates/RISK.md` | Replace each glob with this repo's real paths; delete rows that don't apply. |
| `.github/pull_request_template.md` | `templates/pull_request_template.md` | Merge with an existing template rather than overwrite it. |
| `.github/workflows/atelier.yml` | `templates/atelier.yml` | Fill the `env` commands. Leave `SERVE_CMD` empty for projects with no UI. Jobs: `tier` (classifier), `scope` (T2+ only), `design-scan`, `checks`, `proof` (records changed storyboards, posts them on the PR, and checks acceptance coverage for T2+), `review-plan`, `review` and `review-gate` (reviewers scaled to the tier, run by whichever AI provider has a key, then the gate), `render-check`. |

If a file already exists, update it in place and keep what the team wrote.

Create `.atelier/storyboards/` with one storyboard for the product's main flow (format in `atelier-pr-proof`), so the `proof` job has something to play and the team has an example to copy.

Add `.atelier/cache/`, `.atelier/recordings/`, `.atelier/screens/`, `.atelier/harness/`, `.atelier/bite-check/`, `.atelier/qa/*-report.md`, `.atelier/qa/*-bite.json` and `.atelier/plan.md` to `.gitignore` (the plan is per task; its content goes into the PR description). Never commit secrets, personal preferences or generated files.

`{{ATELIER_REF}}` in `atelier.yml` is the Atelier version the project's CI uses. Find the latest release with `git ls-remote --tags https://github.com/10xDigimpact/atelier-harness.git 'v*'` and use its major tag (for example `v1`), so the project gets fixes without breaking changes. If there is no release yet, use `main` and list it under "Assumptions". For regulated projects that must review every change to their CI, use the exact tag (for example `v1.0.0`).

**Before moving on, search the written files for placeholders (the pattern `\{\{[A-Z0-9_]+\}\}`). None may remain.** GitHub's own `${{ ... }}` expressions in `atelier.yml` are not placeholders; leave them. If a value is unknown, write the best assumption and list it under "Assumptions" in `docs/PRODUCT.md`.

## 2b. Offer a code graph (optional, larger codebases)

For repositories with more than about 1,000 source files, offer to set up a code graph so impact analysis (the impact-analysis reference in `atelier-router`) can ask "who calls this?" in one call instead of reading many files. One reported test of CodeGraph on a 10,000-file codebase used 64% fewer tokens and 81% fewer tool calls ([DEV](https://dev.to/hiroki-ii-ai/codegraph-the-tool-that-cut-my-claude-code-token-usage-by-64-2gee)).

- Ask before installing anything; it is a per-developer tool, not a project dependency.
- Follow the chosen tool's own install guide; don't guess commands or tool names.
- Add its index folder to `.gitignore`.
- Mention it in `AGENTS.md` under "Commands" with the command that rebuilds the index.

Skip this step for small repositories, or if the user declines. Impact analysis falls back to `git grep`.

## In a chat app without a repository

Ask the same questions, then deliver the files from step 2 as downloads with a one-line note on where each goes. Skip step 3.

## 3. Open a setup PR

Title: `chore: set up Atelier Harness`. In the description, summarise each file in one line and list every assumption. Ask the user to review `RISK.md` closely, since it decides what gets full review.

Tell the user which jobs to mark as required in branch protection: `checks`, `design-scan`, `proof`, `qa`, `review-gate` and `scope` (a job skipped by its condition reports success, so `scope` only blocks T2+ PRs and `qa` skips T0; [GitHub Docs](https://docs.github.com/en/pull-requests/reference/status-checks)), plus `render-check` for projects with a UI. With the built-in Actions token the `proof` comment is a summary with a download link, because GitHub refuses media uploads from that token; the "Media from CI" section of `atelier-pr-proof` explains the optional `ATELIER_PROOF_TOKEN` secret. AI reviewers run in CI when the project has a key for one provider, set as a repository secret: `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` (Claude), `OPENAI_API_KEY` (OpenAI Codex), `CURSOR_API_KEY` (Cursor) or `GEMINI_API_KEY` (Gemini). Ask which provider the team uses; see "Reviewers in CI" in the harness's `adapters/README.md`. With no key the review jobs pass with a notice and reviews happen locally with `atelier-review`. With keys for two providers, T3's second-opinion review runs on the second one. Repository variables: `ATELIER_REVIEWER` (preferred provider: `claude`, `codex`, `cursor` or `gemini`), `ATELIER_CLAUDE_MODEL`, `ATELIER_CODEX_MODEL`, `ATELIER_CURSOR_MODEL`, `ATELIER_GEMINI_MODEL`, `ATELIER_REVIEW_MAX_TURNS` (Claude, default 40), `ATELIER_REQUIRE_CRITERIA`, and `ATELIER_SKIP_REVIEW` to turn reviews off. For `qa`: `ATELIER_BITE_TEST_CMD` (a faster test command for the bite check, which runs the tests once per planted bug), `ATELIER_BITE_MAX` (default 25 bugs), `ATELIER_REQUIRE_QA_PLAN=false` to stop requiring a plan at T2 and T3, `ATELIER_SKIP_BITE_CHECK` and `ATELIER_SKIP_QA`.
