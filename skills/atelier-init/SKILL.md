---
name: atelier-init
description: Set up a project to use Atelier Harness. Use when the user says "run atelier-init", "set up Atelier", or starts a new product with Atelier. Writes AGENTS.md, docs/PRODUCT.md, docs/DESIGN.md, RISK.md, CI workflows and a PR template, then opens a setup PR.
---

# atelier-init

Status: draft (v0.1)

Sets up the current repository so every later task runs through Atelier. Run once per project.

## 1. Ask at most five questions

Ask in one message; if the user doesn't answer one, assume and say what you assumed.

1. What is the product, and who is it for?
2. Brand feel in three words (e.g. "calm, precise, premium").
3. Two or three products or sites whose look you admire, and one you don't.
4. Which areas are critical? (Default: login and permissions, payments and billing, data migrations, public APIs, shared UI components.)
5. Target markets and languages for launches (e.g. Nigeria and Kenya in English; Saudi Arabia in Arabic).

## 2. Write these files

| File | Contents |
| --- | --- |
| `AGENTS.md` | A short map, under 100 lines: what the product is, where things live, how to run, test and build, and "use the Atelier skills for every task". |
| `CLAUDE.md` | One line: `@AGENTS.md` (so Claude Code reads the same file). |
| `docs/PRODUCT.md` | Audience, problem, brand lane, voice, references, anti-references, target markets. |
| `docs/DESIGN.md` | Design system: palette with contrast checked, type pairing, spacing scale, radius, shadows, motion durations, component base. Follow `atelier-design` step 3. |
| `RISK.md` | Critical paths as globs with one line on why each matters. Anything matching goes to tier T3. |
| `.github/pull_request_template.md` | Sections: what changed, tier, proof (video and screenshots), affected areas, rollback (T3). |
| `.github/workflows/atelier.yml` | Runs the project's tests, lint and the design detector on every PR. |

Do not commit secrets, personal preferences or generated files. Add `.atelier/cache/` and `.atelier/recordings/` to `.gitignore`.

## In a chat app without a repository

Ask the same questions, then deliver the files from step 2 as downloads with a one-line note on where each goes. Skip step 3.

## 3. Open a setup PR

Title: `chore: set up Atelier Harness`. Summarise each file in one line. Ask the user to review `RISK.md` closely, since it decides what gets full review.
