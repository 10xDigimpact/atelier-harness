# Supported agents

Atelier's skills follow the open [Agent Skills](https://agentskills.io) format: a folder with a `SKILL.md`. Any agent that reads that format can use them. `install.sh` copies them to the folder each agent reads; `./install.sh --list` prints the same table.

| Agent | `--agent` | Project folder | User-wide folder | Source |
| --- | --- | --- | --- | --- |
| Claude Code | `claude` | `.claude/skills/` | `~/.claude/skills/` | [skills CLI table][skills] |
| OpenAI Codex | `codex` | `.agents/skills/` | `~/.agents/skills/` | [OpenAI: build skills][codex] |
| Cursor | `cursor` | `.agents/skills/` | `~/.cursor/skills/` | [skills CLI table][skills] |
| Gemini CLI | `gemini` | `.agents/skills/` | `~/.gemini/skills/` | [skills CLI table][skills] |
| GitHub Copilot | `copilot` | `.github/skills/` | `~/.copilot/skills/` | [GitHub: adding agent skills][copilot] |
| Google Antigravity | `antigravity` | `.agents/skills/` | `~/.gemini/config/skills/` | [Antigravity: agent skills][antigravity] |
| Windsurf | `windsurf` | `.windsurf/skills/` | `~/.codeium/windsurf/skills/` | [skills CLI table][skills] |
| Cline | `cline` | `.agents/skills/` | `~/.agents/skills/` | [skills CLI table][skills] |
| Roo Code | `roo` | `.roo/skills/` | `~/.roo/skills/` | [skills CLI table][skills] |
| Kilo Code | `kilo` | `.agents/skills/` | `~/.kilo/skills/` | [skills CLI table][skills] |
| OpenCode | `opencode` | `.agents/skills/` | `~/.config/opencode/skills/` | [skills CLI table][skills] |
| Amp | `amp` | `.agents/skills/` | `~/.config/agents/skills/` | [skills CLI table][skills] |
| Goose | `goose` | `.goose/skills/` | `~/.config/goose/skills/` | [skills CLI table][skills] |
| Junie (JetBrains) | `junie` | `.junie/skills/` | `~/.junie/skills/` | [skills CLI table][skills] |
| Factory Droid | `droid` | `.agents/skills/` | `~/.factory/skills/` | [skills CLI table][skills] |
| Kiro CLI | `kiro` | `.kiro/skills/` | `~/.kiro/skills/` | [skills CLI table][skills] |
| Qwen Code | `qwen` | `.qwen/skills/` | `~/.qwen/skills/` | [skills CLI table][skills] |
| Zed | `zed` | `.agents/skills/` | `~/.agents/skills/` | [skills CLI table][skills] |
| Warp | `warp` | `.agents/skills/` | `~/.agents/skills/` | [skills CLI table][skills] |
| Augment | `augment` | `.augment/skills/` | `~/.augment/skills/` | [skills CLI table][skills] |
| Continue | `continue` | `.continue/skills/` | `~/.continue/skills/` | [skills CLI table][skills] |
| Trae | `trae` | `.trae/skills/` | `~/.trae/skills/` | [skills CLI table][skills] |
| OpenHands | `openhands` | `.openhands/skills/` | `~/.openhands/skills/` | [skills CLI table][skills] |
| Mistral Vibe | `mistral-vibe` | `.vibe/skills/` | `~/.vibe/skills/` | [skills CLI table][skills] |
| Crush | `crush` | `.crush/skills/` | `~/.config/crush/skills/` | [skills CLI table][skills] |

Folders checked on 9 December 2026. The [skills CLI][skills] keeps the widest list; where an agent's own documentation says something different, this table follows the agent's documentation:

- **Codex** reads personal skills from `~/.agents/skills/`, no longer `~/.codex/skills/` ([OpenAI][codex]).
- **Antigravity** reads global skills from `~/.gemini/config/skills/`; its older docs said `~/.gemini/antigravity/skills/` ([Google][antigravity]).
- **Copilot** reads project skills from `.github/skills/`, `.claude/skills/` or `.agents/skills/`, and personal skills from `~/.copilot/skills/` or `~/.agents/skills/` ([GitHub][copilot]).

## Which to choose

- **One project, any agents:** `./install.sh --agent universal --project <repo>` writes only `.agents/skills/`, which Codex, Cursor, Gemini CLI, Antigravity, Copilot, Cline, Kilo Code, OpenCode, Amp, Factory Droid, Zed and Warp all read. Add `claude` (`--agent universal,claude`) if the team also uses Claude Code.
- **Several agents:** `--agent claude,cursor,windsurf`. Folders shared by several agents are written once.
- **Everything:** `--agent all` writes every folder in the table; in a project that means about a dozen hidden folders, so prefer `universal`.
- **Claude Code users** can also install the plugin: `/plugin marketplace add 10xDigimpact/atelier-harness`, which adds the edit hooks too.
- **Agents not listed:** if it reads Agent Skills, `npx skills@1.10.1 add 10xDigimpact/atelier-harness -a <agent>` covers 70+ agents ([skills CLI][skills]).

## Agent-specific notes

- **Kiro CLI:** the default agent loads these skills; a custom agent needs `"skill://.kiro/skills/**/SKILL.md"` in its `resources` ([skills CLI][skills]).
- **Claude Code** also gets the post-edit hooks through the plugin (`adapters/claude-code/`).
- **CI reviewers** run with Claude, OpenAI Codex, Cursor or Gemini keys; see "Reviewers in CI" in `adapters/README.md`.

To add or correct an agent, change the `AGENTS` list in `install.sh` and this table in the same PR, with a link to the agent's documentation. `scripts/test-install.sh` reads the installer's list, so the new agent is tested automatically.

[skills]: https://github.com/vercel-labs/skills/blob/main/docs/agents.md
[codex]: https://learn.chatgpt.com/docs/build-skills
[copilot]: https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/customize-cloud-agent/add-skills
[antigravity]: https://antigravity.google/docs/skills
