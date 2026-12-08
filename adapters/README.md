# Adapters

Skills are portable across agents. Hooks and subagents are not, so each agent gets a thin adapter here. Every gate an adapter adds locally must also run in CI, so teams mixing agents get the same protection.

| Agent | Skills folder (project / user) | Project instructions | Local hooks | Status |
| --- | --- | --- | --- | --- |
| Claude Code | `.claude/skills/` / `~/.claude/skills/` | `CLAUDE.md` → `@AGENTS.md` | `claude-code/hooks.json` (v0.2) | install verified; plugin validated |
| OpenAI Codex | `.agents/skills/` / `~/.codex/skills/` | `AGENTS.md` | CI only | install verified |
| Google Antigravity | `.agents/skills/` / `~/.gemini/antigravity/skills/` | `AGENTS.md` | CI only | install verified |
| GitHub Copilot | `.github/skills/` | `AGENTS.md` | CI only | install verified |
| Cursor | `.agents/skills/` / via `npx skills add` | `AGENTS.md` | CI only | install verified |
| Gemini CLI | `.agents/skills/` / via `npx skills add` | `GEMINI.md` → see AGENTS.md | CI only | install verified |

"Install verified" means `scripts/test-install.sh` confirms every skill lands in that folder, run in CI on Linux and macOS. It does not yet mean the agent was observed loading the skills; that is confirmed by gallery runs. Paths change as tools evolve. If one is wrong, a PR fixing this table and `install.sh` is very welcome.

## Adding an agent

1. Confirm where it reads skills and project instructions, with a link to its docs.
2. Add a row above and a case in `install.sh`.
3. If it supports hooks, add `adapters/<agent>/` with the detector and scope-guard hooks.
4. Show a successful run of `atelier-init` in the PR.
