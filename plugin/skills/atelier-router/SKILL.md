---
name: atelier-router
description: Decide how much process a coding task needs. Use at the start of every build, fix or change request in a project that uses Atelier, before planning or writing code. Assigns tier T0 to T3 from RISK.md and the shape of the change.
---

> **Directory edition.** This copy of `atelier-router` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-router

Status: stable (v1.0)

Spend effort where the risk is. Classify first, then follow the tier's process.

## 1. Run the classifier

The tier floor comes from a deterministic script, not judgement, so every agent and CI reach the same answer:

```bash
node <atelier>/skills/atelier-router/scripts/classify.mjs --files "src/a.ts,src/b.tsx"   # files you plan to touch
node <atelier>/skills/atelier-router/scripts/classify.mjs --diff-base origin/main         # files already changed
```

It reads `RISK.md` (table rows: `` | `glob` | why | ``) and built-in rules for migrations, auth, payments, CI, infrastructure, environment files and dependency manifests, and prints the tier with every reason. Use the result as a **floor**: steps 2 and 3 can raise it, never lower it. Pass `--min-tier` to keep an earlier tier when re-running.

## 2. Hard rules

- Task touches any path in `RISK.md` → **T3**.
- Task adds or changes a database migration, auth, permissions, payments or a public API → **T3**.
- No repository, or the user asked for a prototype or concept → **T0**. In a chat app without a repository, everything is T0; tell the user what will change when the work moves into a repo.

## 3. Judge what a script can't see

| Signal | Lower tier | Higher tier |
| --- | --- | --- |
| Files and separate code areas touched | One area | Many areas |
| New dependencies | None | Any |
| New code vs edits to existing behaviour | New, isolated | Changes existing behaviour |
| Tests around the touched code | Good coverage | Little or none |

Raise the tier if these point higher than the classifier's floor. If unsure, choose the higher tier.

## 4. Follow the tier

| Tier | Process |
| --- | --- |
| T0 | Build with `atelier-design`. Screenshots at three widths. No reviewers. |
| T1 | Build, run checks, a short test plan and tests for the happy path and bad input (`atelier-qa`), one fast review pass (`atelier-review`). `atelier-pr-proof` if the UI changed. |
| T2 | Short written plan with planned files and acceptance criteria, build, checks, evaluator once at the end (`atelier-evaluate`), test plan, tests and bite check (`atelier-qa`), full review (`atelier-review`), `atelier-pr-proof`. |
| T3 | Plan with an impact analysis (load `reference/impact-analysis.md`) listing every affected caller, test and screen, and the planned files; acceptance criteria; build in milestones with an evaluator after each (`atelier-evaluate`); test plan approved before tests, with abuse cases and the bite check (`atelier-qa`); deep review across models plus security review (`atelier-review`); `atelier-pr-proof` per flow; feature flag and rollback step; human sign-off. |

## 5. Escalate, never downgrade

If you discover during the work that the task touches a critical path or is riskier than scored, stop, raise the tier, tell the user why, and continue under the new tier. Re-run the classifier with `--min-tier` set to the current tier. Never lower a tier mid-task.

State the tier and the reason in one line at the start of your work and in the PR description.
