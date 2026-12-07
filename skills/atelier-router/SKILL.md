---
name: atelier-router
description: Decide how much process a coding task needs. Use at the start of every build, fix or change request in a project that uses Atelier, before planning or writing code. Assigns tier T0 to T3 from RISK.md and the shape of the change.
---

# atelier-router

Status: draft (v0.2)

Spend effort where the risk is. Classify first, then follow the tier's process.

## 1. Hard rules (check first)

- Task touches any path in `RISK.md` → **T3**.
- Task adds or changes a database migration, auth, permissions, payments or a public API → **T3**.
- No repository, or the user asked for a prototype or concept → **T0**. In a chat app without a repository, everything is T0; tell the user what will change when the work moves into a repo.

## 2. Score everything else

| Signal | Lower tier | Higher tier |
| --- | --- | --- |
| Files and separate code areas touched | One area | Many areas |
| New dependencies | None | Any |
| New code vs edits to existing behaviour | New, isolated | Changes existing behaviour |
| Tests around the touched code | Good coverage | Little or none |

Pick **T1** for copy, styling, docs, tests or an isolated new page; **T2** for a feature or refactor inside an existing app. If unsure, choose **T2**.

## 3. Follow the tier

| Tier | Process |
| --- | --- |
| T0 | Build with `atelier-design`. Screenshots at three widths. No reviewers. |
| T1 | Build, run checks, one fast review pass. `atelier-pr-proof` if the UI changed. |
| T2 | Short written plan, build, checks, evaluator once at the end, full review, `atelier-pr-proof`. |
| T3 | Plan listing every affected caller, test and screen; build in milestones with an evaluator after each; deep review across models plus security review; `atelier-pr-proof` per flow; feature flag and rollback step; human sign-off. |

## 4. Escalate, never downgrade

If you discover during the work that the task touches a critical path or is riskier than scored, stop, raise the tier, tell the user why, and continue under the new tier. Never lower a tier mid-task.

State the tier and the reason in one line at the start of your work and in the PR description.
