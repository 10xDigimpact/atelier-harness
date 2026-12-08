## What changed

<!-- One or two sentences. Link the issue: Closes #123 -->

## Tier

<!-- T0 / T1 / T2 / T3, and the one-line reason from atelier-router -->

## Planned files

<!-- T2+: one path or glob per line, e.g. - `src/billing/**`. CI fails if a changed file is neither here nor under "Unplanned files". -->

## Unplanned files

<!-- Any changed file not in the plan, with one line on why: - `src/lib/date.ts`: shared helper the fix needed -->

## Proof

<!-- Video of the change running, screenshots at 375 / 768 / 1440 px, or test output for backend-only changes -->

## Affected areas

<!-- T2+: callers, screens and tests touched by this change, and how each was checked -->

## Rollback

<!-- T3 only: feature flag name or the exact steps to undo -->

## Checks

- [ ] Tests, lint and build pass
- [ ] Render check passes (UI changes)
- [ ] Every changed file is under "Planned files" or explained under "Unplanned files" (checked by CI for T2+)
