# How it works

Atelier is two things working together: **skills** that tell your agent how to work, and **scripts** that check the result. The skills are Markdown, so any agent can follow them. The scripts are deterministic and also run in CI, so the bar holds whichever agent, or person, made the change.

## Every change gets a tier

The [router](../../skills/atelier-router/SKILL.md) classifies each task from the files it touches and the project's `RISK.md`. The classifier sets the minimum; the agent can raise the tier during the work, never lower it.

| Tier | Typical work | What runs |
| --- | --- | --- |
| **T0** Prototype | A landing page, a concept, a mock | The design loop and screenshots. No reviewers |
| **T1** Low risk | Copy, styling, an isolated page | Checks, one fast AI review, video proof if the UI changed |
| **T2** Everyday change | A feature in an existing app | A plan with planned files and acceptance criteria, the scope guard, the evaluator in a real browser, a full review, video proof |
| **T3** High risk | Auth, payments, migrations, anything in `RISK.md` | Impact analysis, milestones with the evaluator after each, deep review by two model families plus security, feature flag and rollback, human sign-off |

Spending effort only where the risk is keeps the cost down: most changes are T1 or T2.

## What runs where

| Gate | Locally, while the agent works | In CI, on every pull request |
| --- | --- | --- |
| Tier | Router classifier | `tier` job |
| Scope | Scope guard against `.atelier/plan.md` (Claude Code checks after every edit) | `scope` job, against the PR description |
| Design | Static detector and render check at 375, 768 and 1440 px | `design-scan` and `render-check` jobs |
| Proof | Storyboard recorded in a real browser | `proof` job records and posts the video |
| Acceptance | Evaluator plays the acceptance storyboards | Coverage check in the `proof` job |
| Review | Reviewers per lens, with fresh context | `review-plan`, `review`, `review-gate` jobs |

Models find problems; scripts decide what blocks. A review finding blocks only when it's severe enough for the tier, the reviewer is confident, and it shows evidence.

## The parts

- **[atelier-init](../../skills/atelier-init/SKILL.md)** sets up a project: rules, product and design docs, `RISK.md`, CI and the PR template.
- **[atelier-router](../../skills/atelier-router/SKILL.md)** sets the tier and the process for it.
- **[atelier-design](../../skills/atelier-design/SKILL.md)** holds every screen to a senior designer's bar.
- **[atelier-scope-guard](../../skills/atelier-scope-guard/SKILL.md)** keeps a change to the files its plan names.
- **[atelier-evaluate](../../skills/atelier-evaluate/SKILL.md)** checks acceptance criteria by using the product.
- **[atelier-qa](../../skills/atelier-qa/SKILL.md)** plans tests from the change, then writes Playwright and unit tests the team owns.
- **[atelier-review](../../skills/atelier-review/SKILL.md)** plans reviewers by tier and gates on their findings.
- **[atelier-pr-proof](../../skills/atelier-pr-proof/SKILL.md)** records the change and posts it on the PR.
- **[atelier-launch-video](../../skills/atelier-launch-video/SKILL.md)** and **[atelier-voice](../../skills/atelier-voice/SKILL.md)** turn a finished feature group into launch videos for each market.

More detail on the design decisions: [Architecture](../../docs/architecture.md).
