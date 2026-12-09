# AGENTS.md

{{PRODUCT_NAME}}: {{ONE_LINE_DESCRIPTION}}

This file is the map for every coding agent working in this repository. Keep it under 100 lines; detail lives in `docs/`.

## How we work

This project uses [Atelier Harness](https://github.com/10xDigimpact/atelier-harness). For every task:

1. Run `atelier-router` first. It sets the tier (T0–T3) from `RISK.md` and the shape of the change, and the tier decides the process.
2. Any user interface work follows `atelier-design`, using `docs/PRODUCT.md` and `docs/DESIGN.md`. Render and check before calling it done.
3. Any PR that changes what a user sees includes proof from `atelier-pr-proof`: a storyboard in `.atelier/storyboards/`, recorded locally before opening the PR and again by CI.
4. For T2 and T3, write the plan to `.atelier/plan.md` with a "Planned files" list before editing, and copy it into the PR description. `atelier-scope-guard` checks every changed file against it, locally and in CI. Include "Acceptance criteria" (`- AC1: …`).
5. Before opening a T1+ PR, review it with `atelier-review` (reviewers scaled to the tier). For T2+, check the acceptance criteria with `atelier-evaluate`. CI runs both again.

## Commands

| Task | Command |
| --- | --- |
| Install | `{{INSTALL_CMD}}` |
| Run locally | `{{DEV_CMD}}` (serves at {{DEV_URL}}) |
| Test | `{{TEST_CMD}}` |
| Lint | `{{LINT_CMD}}` |
| Build | `{{BUILD_CMD}}` |

## Where things live

{{DIRECTORY_MAP}}

## Rules

- Read `RISK.md` before touching anything listed there; those changes are always tier T3.
- Use the tokens in `docs/DESIGN.md`; never hard-code colours, fonts or spacing.
- Never commit secrets, `.env` files or generated output.
- Write full commit messages: what changed, why, and the checks you ran with their results.
