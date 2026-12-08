# AGENTS.md

Instructions for any coding agent working **on this repository** (not on projects that use Atelier).

## What this repo is

Atelier Harness: agent skills (`skills/`), per-agent adapters (`adapters/`), an installer (`install.sh`) and CI.

## Rules

- Skills follow the Agent Skills format: `skills/<name>/SKILL.md` with `name` and `description` frontmatter. The `name` must match the folder.
- Keep each `SKILL.md` under 300 lines. Put detail in `skills/<name>/reference/*.md` and tell the agent when to load it.
- Skills must be agent-neutral. Anything specific to one tool goes in `adapters/<agent>/`.
- Every quality gate must also exist as a CI check, so it applies whichever agent a team uses.
- Cite a source for every external fact or number.
- Run `node scripts/validate-skills.mjs` before committing.
- Write full commit messages: a one-line summary, then what was added or changed, why, and every check you ran with its result. No sign-off or other trailer lines.
- One change per PR. Follow `.github/PULL_REQUEST_TEMPLATE.md`.

## Map

- `skills/` — the product
- `adapters/` — Claude Code plugin hooks, and notes for other agents
- `scripts/` — validation and helper scripts
- `docs/` — architecture and agent compatibility
- `.github/` — CI, templates, CODEOWNERS, rulesets
