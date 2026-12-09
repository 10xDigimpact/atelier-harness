# Lens: general (T1)

One fast pass over a small, low-risk change. Load this when the review plan lists `general`.

Spend at most a few minutes. Read the diff once, then check:

1. **Does it do what the PR says?** Compare the diff with the description and the plan.
2. **Anything obviously broken?** Typos in identifiers, wrong variable, inverted condition, unhandled `null`, a removed line that was needed.
3. **Anything that raises the tier?** A change to a path in `RISK.md`, auth, payments, migrations, CI or dependencies. If so, report it as a `major` finding titled "Tier too low: …" so the change gets the full review.
4. **Secrets or debug leftovers:** keys, tokens, `console.log` of user data, commented-out blocks.

Don't review style, naming or structure at T1 unless it hides a bug. An empty findings list is the common, correct result.
