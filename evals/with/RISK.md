# Critical areas

Any task that touches a path below is tier **T3**: written plan with impact analysis, evaluator after each milestone, deep and security review, proof per flow, feature flag or staged rollout, and human sign-off. Review this list whenever the architecture changes.

| Path (glob) | Why it's critical |
| --- | --- |
| `src/billing/**` | Invoice and tax totals: a bug costs our customers money and breaks trust |

## Also always T3

- Adding or upgrading a dependency that handles auth, crypto, payments or data access.
- Anything that changes how personal data is stored, sent or deleted.
- Any change to how amounts are rounded.
