# Test plan format

Load this when writing `.atelier/qa/<feature>.md`. `scripts/plan-check.mjs` reads it, so keep to the shape below.

```markdown
# QA plan: team-invites

Tier: T2
Change: Admins can invite teammates by email; invites expire after 7 days.
Seed: .atelier/storyboards/team-invites.json

| ID | Scenario | Expected | Type | Layer | Test |
| --- | --- | --- | --- | --- | --- |
| Q1 | Admin invites ada@example.com | Invite listed as Pending; email queued | happy | e2e | tests/e2e/invites.spec.ts |
| Q2 | Invitee accepts within 7 days | Joins the team as Member | happy | e2e | tests/e2e/invites.spec.ts |
| Q3 | Invite accepted on day 8 | "This invite has expired"; no membership | edge | api | tests/api/invites.test.ts |
| Q4 | Email with uppercase and spaces | Stored trimmed and lower-case; no duplicate | edge | unit | src/invites/normalise.test.ts |
| Q5 | Same email invited twice | Second invite refused with a clear message | negative | e2e | tests/e2e/invites.spec.ts |
| Q6 | Member (not admin) calls the invite API | 403; nothing created | abuse | api | tests/api/invites.test.ts |
| Q7 | Invite form by keyboard and screen reader | Labels announced; errors linked to fields | a11y | e2e | tests/e2e/invites.spec.ts |

## Not tested

- Email delivery itself: done by the mail provider; we test that the message is queued.
```

## Header

| Line | Meaning |
| --- | --- |
| `# QA plan: <feature>` | the feature, kebab-case, matching the file name |
| `Tier:` | T0 to T3, from `atelier-router` |
| `Change:` | one sentence on what changed |
| `Seed:` | the storyboard or test the exploration started from (optional) |

## Columns

| Column | Rule |
| --- | --- |
| ID | `Q` and a number, unique in the plan; it goes at the start of the test's title |
| Scenario | what the user or caller does, with concrete sample data |
| Expected | what they see or get, specific enough to assert |
| Type | `happy`, `edge`, `negative`, `a11y` or `abuse` |
| Layer | `unit`, `api` or `e2e`; the lowest layer that can catch it |
| Test | the file the test lives in, relative to the project root; `-` until written |

**Types.** `happy`: the main paths work. `edge`: boundaries and unusual but valid input or state. `negative`: invalid input or a refused action, handled with a clear message. `a11y`: usable by keyboard and screen reader. `abuse`: someone trying to get what they shouldn't, such as another user's data or a higher role.

## Minimum by tier

| Tier | Needs at least |
| --- | --- |
| T1 | 1 happy |
| T2 | 1 happy, 1 edge, 1 negative |
| T3 | 1 happy, 1 edge, 1 negative, 1 abuse, 1 a11y |

These are floors, not targets. A form with five fields usually needs more than one edge case.

## Not tested

Every plan ends with this section, even if it says "Nothing left out." Name each thing you chose not to test and why: covered elsewhere, owned by a third party, needs hardware, or left for a later PR (link it).
