---
name: atelier-scope-guard
description: Keep a change inside its plan. Use when writing the plan for a T2 or T3 task (to list planned files) and before opening or updating the PR (to check the diff against that list). Flags every file changed outside the plan so it is justified or reverted.
---

# atelier-scope-guard

Status: stable (v1.0)

Changes to existing products break things most often in files nobody meant to touch. The scope guard makes every such file visible.

## 1. When planning (T2 and T3)

Write the plan with a **Planned files** section, one bullet per file or glob:

```markdown
## Planned files
- `src/reports/**`
- `src/routes/reports.ts`
- `tests/reports/`
```

Put the plan in `.atelier/plan.md` while you work, and copy it into the PR description. For T3, build the list from the impact analysis (see `atelier-router`).

## 2. If you must touch a file outside the plan

Stop and decide: is it needed for this task? If not, revert it. If it is, add it under **Unplanned files** with a one-line reason:

```markdown
## Unplanned files
- `src/lib/date.ts`: fixed a timezone bug the new report exposed
```

If an unplanned file is on the `RISK.md` list, the task becomes T3: raise the tier and tell the user.

## 3. Before opening or updating the PR

```bash
node <atelier>/skills/atelier-scope-guard/scripts/scope-guard.mjs --plan .atelier/plan.md --diff-base origin/main
```

- Exit 0: every changed file is planned, explained or always allowed (lockfiles, `CHANGELOG.md`, `.atelier/`).
- Exit 1: it lists each unexplained file. Plan it, explain it, or revert it, then run again.
- It also lists planned files you didn't change, which can mean an unfinished task.

In CI, the project workflow runs the same check against the PR description (`--pr-body`) for T2 and above, and `--require-plan` fails PRs with no plan.

## Done means

The scope guard exits 0 and the PR description holds the same Planned and Unplanned lists it checked.
