# Architecture

Atelier has three layers.

1. **Skills** (`skills/`): agent-neutral instructions in the Agent Skills format. This is the product.
2. **Adapters** (`adapters/`): per-agent hooks and subagent definitions, where a tool supports them.
3. **CI gates** (installed into each project by `atelier-init`): tests, lint, the design detector, the tier check and reviewers. These run on every PR whichever agent wrote it.

## What lives where in a project that uses Atelier

| Place | Contents |
| --- | --- |
| Project repo (shared, committed) | `AGENTS.md`, `CLAUDE.md` pointer, `docs/PRODUCT.md`, `docs/DESIGN.md`, `RISK.md`, CI workflow, PR template, `launch/` video projects |
| Atelier (installed per developer or per project) | The skills and adapters, pinned to a version |
| Personal (never committed) | Local agent settings, API keys, model preferences |
| Generated (git-ignored) | `.atelier/cache/`, `.atelier/recordings/`, code-graph indexes |

## Tiers

See [`skills/atelier-router/SKILL.md`](../skills/atelier-router/SKILL.md). T0 prototype, T1 low risk, T2 standard, T3 critical. Anything in `RISK.md` is T3. Tiers only go up during a task.
