# Adapters

Skills are portable across agents. Hooks and subagents are not, so each agent gets a thin adapter here. Every gate an adapter adds locally must also run in CI, so teams mixing agents get the same protection.

| Agent | Skills folder (project / user) | Project instructions | Local hooks | Status |
| --- | --- | --- | --- | --- |
| Claude Code | `.claude/skills/` / `~/.claude/skills/` | `CLAUDE.md` → `@AGENTS.md` | `claude-code/hooks.json` | planned v0.2 |
| OpenAI Codex | `.agents/skills/` / `~/.codex/skills/` | `AGENTS.md` | CI only | skills ready |
| Google Antigravity | `.agents/skills/` / `~/.gemini/antigravity/skills/` | `AGENTS.md` | CI only | skills ready |
| GitHub Copilot | `.github/skills/` | `AGENTS.md` | CI only | skills ready |
| Cursor | via `npx skills add` | `AGENTS.md` | CI only | skills ready |
| Gemini CLI | via `npx skills add` | `GEMINI.md` → see AGENTS.md | CI only | skills ready |

Paths change as tools evolve. If one is wrong, a PR fixing this table and `install.sh` is very welcome.

## Adding an agent

1. Confirm where it reads skills and project instructions, with a link to its docs.
2. Add a row above and a case in `install.sh`.
3. If it supports hooks, add `adapters/<agent>/` with the detector and scope-guard hooks.
4. Show a successful run of `atelier-init` in the PR.
