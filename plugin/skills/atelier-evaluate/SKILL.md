---
name: atelier-evaluate
description: Check that a change does what the plan promised by using the running product in a real browser, the way a user would. Use at T2 once the build is done and at T3 after each milestone, or whenever someone asks whether a feature actually works. Turns the plan's acceptance criteria into storyboards, plays them, and reports each criterion as passed, failed or not covered.
---

> **Directory edition.** This copy of `atelier-evaluate` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-evaluate

Status: stable (v1.0)

Reviewers read the code; the evaluator uses the product. It works from the plan's acceptance criteria and the running app, not from the diff, so it tests what was promised rather than what was built.

## When

| Tier | Evaluator |
| --- | --- |
| T0, T1 | none |
| T2 | once, when the build is done, before review |
| T3 | after each milestone, and once more at the end |

## 1. Acceptance criteria in the plan

The plan (`.atelier/plan.md`, copied into the PR description) has a section:

```markdown
## Acceptance criteria

- AC1: A visitor can start a trial from the landing page without a card.
- AC2: The work email field rejects an address without "@".
```

Each criterion is one observable outcome a user or API caller would notice. If the plan has none, write them from the request before evaluating, and show them to the user: criteria written after the fact are the ones most worth a second look.

## 2. Evaluate with fresh context

Run the evaluator as a separate agent or session that has **not** seen the implementation conversation or the diff. It gets: the acceptance criteria, `docs/PRODUCT.md`, the URL of the running app, and sample data. It must not read the source to decide how to test.

## 3. Write acceptance storyboards

For each criterion, write or extend a storyboard in `.atelier/storyboards/` (format: the storyboard reference in `atelier-pr-proof`). Each chapter names the criteria it checks and ends with an `expect`:

```json
{ "title": "Bad email is rejected", "covers": ["AC2"], "steps": [
  { "goto": "/" }, { "click": { "role": "button", "name": "Start free trial" } },
  { "fill": [ { "label": "Work email" }, "ada.example.com" ] },
  { "click": { "role": "button", "name": "Create account" } },
  { "expect": { "text": "Enter a valid email" } }
] }
```

Test the edges a user would hit: wrong input, empty states, the narrow screen, going back, refreshing mid-flow. One criterion can need several chapters.

## 4. Play them and check coverage

```bash
node <atelier>/skills/atelier-pr-proof/scripts/record.mjs --storyboard .atelier/storyboards/<feature>.json --url <app-url>
node <atelier>/skills/atelier-evaluate/scripts/coverage.mjs --plan .atelier/plan.md \
  --storyboards .atelier/storyboards --results .atelier/recordings
```

`<atelier>` is where Atelier is installed. The coverage check prints each criterion as **passed**, **failed**, **unverified** (covered by a chapter with no `expect`), **uncovered** or **not run**, and exits `1` unless every criterion passed. It also warns about chapters that cover a criterion the plan doesn't have.

## 5. Report

Give the coverage table, and for each failure: what you did, what you expected, what happened, and the frame or screenshot that shows it. Don't diagnose from the code; hand failures back to the builder. Never weaken an `expect` or remove a criterion to get a pass; if a criterion is wrong, say so and let the user change the plan.

The storyboards stay in the repository, so the same checks run in CI and on every later change.

## In a chat app without a repository

Write the acceptance criteria and the storyboards, and give the user the commands. If the chat can run code and reach the app, run them and report the table.
