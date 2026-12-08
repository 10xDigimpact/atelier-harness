# Critical areas

Any task that touches a path below is tier **T3**: written plan with impact analysis, evaluator after each milestone, deep and security review, proof per flow, feature flag or staged rollout, and human sign-off. Review this list whenever the architecture changes.

| Path (glob) | Why it's critical |
| --- | --- |
| {{AUTH_GLOB}} | Login, sessions and permissions: a bug can expose accounts or data |
| {{PAYMENTS_GLOB}} | Payments and billing: a bug costs money or breaks trust |
| {{MIGRATIONS_GLOB}} | Database migrations: hard or impossible to undo |
| {{PUBLIC_API_GLOB}} | Public API: other systems depend on its exact shape |
| {{SHARED_UI_GLOB}} | Shared UI components: one change affects every screen |
| {{CONFIG_GLOB}} | Deployment, infrastructure and environment configuration |

## Also always T3

- Adding or upgrading a dependency that handles auth, crypto, payments or data access.
- Anything that changes how personal data is stored, sent or deleted.
- {{PROJECT_SPECIFIC_RULE}}
