---
name: atelier-review
description: Review a change with reviewers scaled to its risk tier, then decide deterministically whether it can merge. Use after building and before opening or merging a PR in a project that uses Atelier, or when CI asks for a review. Plans which lenses run (correctness, tests, standards, design, security), writes findings as JSON, and gates on them.
---

> **Directory edition.** This copy of `atelier-review` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-review

Status: beta (v1.0). Reviews and the gate are tested; the CI review jobs have not yet run with real provider keys ([#36](https://github.com/10xDigimpact/atelier-harness/issues/36)), and the T3 second-model reviewer in CI is pending ([#37](https://github.com/10xDigimpact/atelier-harness/issues/37)).

Review effort follows risk. A T1 typo fix gets one fast pass; a T3 payments change gets several reviewers, a second model and a human. Reviewers find problems; a script decides what blocks, so the bar is the same whichever agent or person reviewed.

## 1. Plan the review

```bash
node <atelier>/skills/atelier-review/scripts/review-plan.mjs --tier T2 --diff-base origin/main --json > .atelier/review/plan.json
```

The tier comes from `atelier-router`. `<atelier>` is where Atelier is installed (in a Claude Code plugin, `${CLAUDE_PLUGIN_ROOT}`). The plan lists the reviewers:

| Tier | Reviewers | Model class | Blocks on |
| --- | --- | --- | --- |
| T0 | none | – | – |
| T1 | general | fast | blocker |
| T2 | correctness, tests, standards; design if UI changed; security if sensitive files changed | standard | blocker |
| T3 | correctness, tests, standards, security; design if UI changed; plus correctness by a second model family | deep | blocker, major |

Lockfiles, generated files and binaries are never reviewed. If the plan says the change is oversized, split it before reviewing.

Model classes map to whatever your agent offers: **fast** is the smallest capable model, **standard** the everyday coding model, **deep** the strongest, and **second-model** a strong model from a different provider or family.

## 2. Run each reviewer

For each reviewer in the plan, load its lens file from the `reference/lenses/` folder (for example `reference/lenses/correctness.md`) and review with **fresh context**: a subagent if your agent supports them, otherwise a new session. The reviewer gets the diff, the PR description, the plan and the project's `AGENTS.md`, `RISK.md` and `docs/DESIGN.md`. It must not see the conversation that wrote the code, so it can't inherit the author's assumptions.

Each reviewer writes `.atelier/review/<lens>.json` in the format in `reference/findings.md` (load it before writing). Rules for every lens:

- **Verify before reporting.** Run the code, a test or a one-line check and put the command and output in `evidence`. A finding without evidence is shown but never blocks.
- **Be specific.** File, line, the input that fails, the smallest fix.
- **Stay in your lens.** Don't repeat what linters, type checkers or the design detector already catch.
- An empty `findings` array is a good result, not a failure to try.

## 3. Gate

```bash
node <atelier>/skills/atelier-review/scripts/review-gate.mjs --plan .atelier/review/plan.json .atelier/review/*.json
```

It validates every findings file, merges duplicates across lenses, and exits `1` if a finding blocks (severity in the plan's "blocks on" list, confidence high or medium, evidence present) or a planned reviewer didn't report. It prints a summary; `--post --pr <n>` posts it on the PR and replaces the previous review comment.

## 4. Act on the result

- **Blocked:** fix each blocking finding, add a test that would have caught it, and run the review again for the lenses that found something.
- **Disagree with a finding:** reply in the PR with the reason. Never edit or delete a findings file to get a pass.
- **T3:** a human approves after the gate passes. Put the gate summary and the evaluator's verdict (`atelier-evaluate`) in the PR for them.

## Cost

Reviewers run once per tier's needs, not once per file. Pass the diff and the files it touches, not the whole repository; use the plan's impact list to decide what else to open. Cap each reviewer's turns. Re-review only the lenses with open findings after a fix.

## In a chat app without a repository

Ask for the diff or the files. Pick the lenses from the table for the tier, review each in turn under its heading, and give the user the findings table and the verdict the gate would reach. Say which lenses you couldn't verify by running code.
