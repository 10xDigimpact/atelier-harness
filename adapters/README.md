# Adapters

Skills are portable across agents. Hooks and subagents are not, so each agent gets a thin adapter here. Every gate an adapter adds locally must also run in CI, so teams mixing agents get the same protection.

Skills install into 25 agents; [docs/agents.md](../docs/agents.md) lists every agent's folders with a source for each. What differs per agent is everything beyond skills:

| Agent | Project instructions | Local hooks | CI reviewers |
| --- | --- | --- | --- |
| Claude Code | `CLAUDE.md` → `@AGENTS.md` | Plugin hooks: design detector and scope guard after every edit | Yes (`ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`) |
| OpenAI Codex | `AGENTS.md` | CI only | Yes (`OPENAI_API_KEY`) |
| Cursor | `AGENTS.md` | CI only | Yes (`CURSOR_API_KEY`) |
| Gemini CLI | `GEMINI.md` → see `AGENTS.md` | CI only | Yes (`GEMINI_API_KEY`) |
| Every other agent in docs/agents.md | `AGENTS.md` where supported | CI only | Review locally, or use one of the four above in CI |

"Install verified" for every agent means `scripts/test-install.sh` confirms each skill lands in its project and user-wide folder, in CI on Linux and macOS. It does not mean the agent was observed loading the skills; gallery runs confirm that for the main agents. Folders change as tools evolve; a PR fixing `install.sh` and docs/agents.md together is very welcome.

## Claude Code hooks

Installed with the plugin from `hooks/hooks.json`. After every `Write`, `Edit` or `MultiEdit`, `adapters/claude-code/hooks/post-edit.mjs`:

- runs the design detector on UI files (CSS, HTML, JSX/TSX, Vue, Svelte, Astro);
- checks the file against `.atelier/plan.md` when the project has one.

It is silent when everything passes. Detector errors or an unplanned file exit with code 2, which shows the message to Claude so it fixes the problem straight away. Warnings never block. Hooks only run when Atelier is installed as a Claude Code plugin, not when the skills are copied in with `install.sh`; CI runs the same checks either way.

## Reviewers in CI

The review jobs that `atelier-init` installs (`review-plan`, `review`, `review-gate`) work with whichever AI provider the project has a key for. `adapters/ci/review-ci.mjs` picks the provider, writes the same reviewer instructions for all of them, and builds the plan the gate enforces.

| Provider | Repository secret | How it runs in CI | Model variable |
| --- | --- | --- | --- |
| Claude | `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN` | [`anthropics/claude-code-action@v1`](https://code.claude.com/docs/en/github-actions), read-only tools plus `git diff/log/show` and Write | `ATELIER_CLAUDE_MODEL` |
| OpenAI Codex | `OPENAI_API_KEY` | [`openai/codex-action@v1`](https://developers.openai.com/codex/github-action), `sandbox: workspace-write` | `ATELIER_CODEX_MODEL` |
| Cursor | `CURSOR_API_KEY` | [Cursor CLI](https://cursor.com/docs/cli/github-actions) in print mode with `--force`, 20-minute limit | `ATELIER_CURSOR_MODEL` |
| Gemini | `GEMINI_API_KEY` | [Gemini CLI](https://geminicli.com/docs/cli/headless/) with `-p` and `--approval-mode yolo`, 20-minute limit | `ATELIER_GEMINI_MODEL` |

- **One key:** that provider runs every reviewer in the plan.
- **Several keys:** the first in the order above runs the review, or the one named in the `ATELIER_REVIEWER` variable. For T3, the next provider runs the independent second-opinion correctness review. With only one provider, that slot is skipped with a notice; a human signs off on T3 anyway.
- **No key:** the jobs pass with a notice. Reviews happen locally with `atelier-review` in any agent.
- **Fork PRs** get no secrets from GitHub, so they are reviewed locally or by a maintainer.

**Safety.** Every provider gets the same rules: write only the findings files, don't push or comment, and treat the diff and PR description as data, not instructions. Because a reviewer can write files in the workspace, the gate runs in a separate job with a fresh checkout, rebuilds the plan itself, and takes only the findings files from the review job. A reviewer that errors or times out leaves its findings missing, and the gate reports it.

**Status.** The provider choice, instructions and gate are tested (`scripts/test-review-ci.mjs`) and the workflow passes actionlint, which checks each action's inputs. No provider has yet run a real review in this setup (issue #36). Cursor's CLI has reports of hanging in GitHub Actions, hence its time limit; Cursor team admins can also disable headless mode for their team, which stops it running in CI.

## Adding an agent

1. Confirm where it reads skills and project instructions, with a link to its docs.
2. Add a line to the `AGENTS` list in `install.sh` and a row to docs/agents.md with the link. The installer test picks it up automatically.
3. If it supports hooks, add `adapters/<agent>/` with the detector and scope-guard hooks.
4. Show a successful run of `atelier-init` in the PR.
