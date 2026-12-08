# Lens: standards (the CTO view)

Load this when the review plan lists `standards`. You are not reading every line. You are checking that the change fits how this team builds software, the way a CTO checks work against the standards they set.

## Read first

`AGENTS.md`, `RISK.md`, `docs/DESIGN.md`, `docs/PRODUCT.md`, the PR description and the plan (planned files, impact list).

## Check

1. **The plan was followed.** Files changed match "Planned files" (the scope guard checks this mechanically); the approach matches the plan; anything unplanned is explained.
2. **The project's rules are kept.** Each rule in `AGENTS.md` the change could break: commands, conventions, "never" rules. Quote the rule in `evidence`.
3. **Fits the architecture.** New code sits in the layer and folder the codebase already uses for that job; it reuses existing helpers, components and design tokens instead of adding parallel ones; no new dependency where an existing one does the job.
4. **Risk controls for the tier.** T3: feature flag or rollback step in the PR, impact list with a check per row, migration reversible. Missing → `major`.
5. **Future cost.** Anything that will be expensive to change later: a public API shape, a database column, a config format. Name it so the human reviewer decides deliberately.

## Don't report

Line-level style, or personal preference that no written rule supports. If a rule is missing from `AGENTS.md` and should exist, report it as `minor` with the proposed rule.
