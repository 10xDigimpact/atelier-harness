---
name: atelier-qa
description: Test a change the way a careful QA engineer would. Use after building a T1 to T3 change, or when asked for tests, a regression suite or edge cases. Writes a test plan from the change, has it reviewed, then writes standard Playwright and unit tests in the project's own folders, and fixes broken tests without weakening them.
---

> **Directory edition.** This copy of `atelier-qa` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-qa

Status: beta (v1.3). The plan, its check and the rules for tests are in place and tested. The edge-case list, property-based tests, abuse cases, the bite check and the report that `atelier-review` reads are in place too. Not yet used on a real project's pull requests.

Tests written after the fact tend to repeat the happy path the developer already clicked through. This skill starts from what could go wrong, writes it down as a plan the user can check, and only then writes tests. The tests are plain Playwright and unit tests in the project's own folders, so the team owns them and they run in CI with no Atelier at all.

## When

| Tier | QA |
| --- | --- |
| T0 | Skip |
| T1 | A short plan in the PR description; tests for the happy path and obvious bad input |
| T2 | Full plan in `.atelier/qa/<feature>.md`, then tests |
| T3 | Full plan, **reviewed by the user before any test is written**, then tests |

Also run it whenever the user asks for tests, a regression suite or edge cases for existing code.

## Steps

1. **Read the change.** The plan (`.atelier/plan.md` or the PR description), the diff, and `docs/PRODUCT.md` for who uses it and why. Note the inputs, the states, the people allowed to do it, and anything stored or sent.
2. **Explore the running app.** Start from a seed: the `atelier-pr-proof` storyboard for the feature if there is one, otherwise a short Playwright test that logs in and opens the screen. Walk the feature in a real browser and note the actual labels, roles and messages, so the tests use what users see.
3. **Write the plan** in `.atelier/qa/<feature>.md`: one row per scenario, with its type (`happy`, `edge`, `negative`, `a11y`, `abuse`) and layer (`unit`, `api`, `e2e`). Put each check at the lowest layer that can catch it; keep end-to-end tests for what only a browser shows. List what you won't test and why. Format and an example: load `reference/test-plan.md`.

   Find the edge cases before you write the rows: load `reference/edge-cases.md` and go through its groups (input, state, time, permissions, data) against the feature. For pure functions, plan a property-based test instead of a handful of examples (`reference/property-tests.md`). At T3, and at T2 when the change touches who can see or do what, stored data or anything sent elsewhere, add `abuse` rows from `reference/abuse-cases.md`: someone trying to reach another user's data, a higher role or the server. Those tests run only against the local app or a preview, never production.
4. **Check the plan:**

   ```bash
   node <atelier>/skills/atelier-qa/scripts/plan-check.mjs .atelier/qa/<feature>.md --tier T2
   ```

   It fails a plan that is malformed or too thin for the tier (T2 needs at least one happy, edge and negative scenario; T3 adds abuse and accessibility). Show the plan to the user. At T3, stop until they agree.
5. **Generate the tests** in the project's existing test folders, following its conventions and `reference/playwright-rules.md`. Put the scenario ID at the start of each test title (`test('Q3 rejects an expired invite', …)`), and fill in the plan's Test column. Tag tests that guard a core flow or a fixed bug with `@regression`.
6. **Run them** with the project's own command. A new test that fails points at a bug or a wrong expectation: check which, then fix the code or the test, and say which in the PR.
7. **Check the plan against the tests:**

   ```bash
   node <atelier>/skills/atelier-qa/scripts/plan-check.mjs .atelier/qa/<feature>.md --tier T2 --generated
   ```

   With `--generated` it also fails if a scenario has no test file, or the file doesn't mention the scenario's ID.
8. **Check the tests bite** (T2 and T3). Plant small bugs in the changed lines and see whether the tests catch them:

   ```bash
   node <atelier>/skills/atelier-qa/scripts/bite-check.mjs --test "<the project's test command>" --base origin/main --tier T2
   ```

   It flips comparisons, swaps `&&` and `||`, negates conditions and shifts boundaries by one, one at a time, runs the tests after each, and restores every file, even if stopped. The bar is 70% caught at T2 and 85% at T3; these are starting points, so tell the user if they look wrong for the project. For each bug it lists as missed, write a test that fails on it, or say in the PR why the change makes no difference (some don't).
9. **Report.** Write the report the PR and the reviewers read:

   ```bash
   node <atelier>/skills/atelier-qa/scripts/bite-check.mjs --test "<test command>" --tier T2 --json > .atelier/qa/<feature>-bite.json
   node <atelier>/skills/atelier-qa/scripts/qa-report.mjs .atelier/qa/<feature>.md --bite .atelier/qa/<feature>-bite.json
   ```

   It writes `.atelier/qa/<feature>-report.md`: the verdict, the scenarios and their tests, any plan problems, the planted bugs the tests missed, and the Not tested list. Paste it into the PR description; `atelier-review`'s tests reviewer reads it.

`<atelier>` is where Atelier is installed (in a Claude Code plugin, `${CLAUDE_PLUGIN_ROOT}`).

## Fixing broken tests

When an existing test breaks, find out why before touching it:

- **The page changed but the behaviour didn't** (a renamed button, a moved field): update the locator or the wait.
- **The behaviour changed on purpose**: update the expectation, and say in the PR which behaviour changed and where the plan or ticket asked for it.
- **The behaviour changed by accident**: that's a bug the test caught. Fix the code, not the test.

Never delete a failing test, skip it, or loosen an assertion (`toBe` to `toBeTruthy`, an exact text to a fragment, a longer timeout) to get a pass. Playwright's healer agent can help with locators; the same rule applies to what it changes.

## Done means

`plan-check.mjs --generated` exits 0, the new tests pass in the project's own runner, `bite-check.mjs` meets the tier's bar (T2 and T3), and the PR description has the plan table, the bite score and the Not tested list.

## In a chat app without a repository

Write the plan from what the user describes or pastes, then the test files for them to add. Say which commands to run, and that nothing has been run yet.
