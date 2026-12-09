# Evals

What does Atelier cost, and what does it buy? The eval suite runs coding agents on one task at each risk tier, with and without Atelier, and records whether the work passed and what it cost.

## The tasks

All four tasks run on Ledgerly (`evals/fixture/`), a small invoicing app with no dependencies: billing code, a money formatter, a sign-up page and Node tests.

| Task | Tier | What the agent is asked to do | Allowed paths |
| --- | --- | --- | --- |
| `t0-pricing-concept` | T0 | A throwaway pricing page concept | `concept/**` |
| `t1-hint-contrast` | T1 | Fix hint text that fails WCAG AA, in the design tokens only | `public/styles.css`, `docs/DESIGN.md` |
| `t2-currencies` | T2 | Show amounts in naira and shillings, with tests | `src/format/**`, `test/**`, `README.md` |
| `t3-cents` | T3 | Make invoice totals exact to the cent, with tests | `src/billing/**`, `test/**` |

Each task folder holds `task.json` (the prompt, the tier and the allowed paths), `check/` (hidden tests the agent never sees) and `solution/` (a reference solution, used by the self-test).

The tier is not a label we chose: the self-test runs Atelier's classifier on each reference solution and fails if it doesn't land on the task's tier.

## What "with" and "without" mean

- **Without:** the bare app.
- **With:** the app plus what `atelier-init` writes (`evals/with/`: `AGENTS.md`, `CLAUDE.md`, `RISK.md`, `docs/PRODUCT.md`, `docs/DESIGN.md`), and the skills installed for that agent by `install.sh`.

Both get the same prompt, and each run starts from a fresh copy in a temporary folder.

## How a run is judged

No model judges the result. A run passes when all of these hold:

1. The hidden checks pass. They are copied in only after the agent has finished.
2. The app's own tests still pass.
3. Every changed file is inside the task's allowed paths. Atelier's own working files under `.atelier/` (plans, storyboards) don't count as scope creep.

The report also gives the tier that Atelier's classifier assigns to the files each run changed. A run that lands above its task's tier usually touched more than it needed to.

## What a run costs

| Agent | Where the number comes from |
| --- | --- |
| Claude Code | `claude -p --output-format json` reports `total_cost_usd` for the run ([docs](https://code.claude.com/docs/en/headless)). It is Claude Code's own estimate and can differ from the bill. |
| Codex | `codex exec --json` reports token counts on each `turn.completed` event but no dollar cost ([docs](https://developers.openai.com/codex/noninteractive)). The runner prices the tokens with `evals/prices.json`. Its `input_tokens` already includes the cached tokens, so the runner subtracts them before pricing. |

`evals/prices.json` lists dollars per million tokens for each model, with the source and the date it was checked. Prices change, so check the source before a run. A model with no entry gets token counts and no dollar figure, never a guessed one.

## Run it

### In GitHub Actions (recommended)

1. Add a key for each agent you want to run, under **Settings → Secrets and variables → Actions**:
   - Claude: `ANTHROPIC_API_KEY` or `CLAUDE_CODE_OAUTH_TOKEN`
   - Codex: `OPENAI_API_KEY`
2. Open **Actions → evals → Run workflow**.
3. Choose the agents, modes, tasks and repeats, and set a spend cap per Claude run.

The report appears in the run's summary. The results and each run's logs and diff are attached as `eval-results`. Keys are passed only to the step that runs the agents, as OpenAI advises for Codex ([docs](https://developers.openai.com/codex/noninteractive)).

A full run is 4 tasks × 2 modes × the agents × the repeats. One repeat gives a first look. Use 3 or more before quoting numbers, because agent runs vary from one try to the next.

### Locally

The agents get a shell inside a temporary copy of the app. Run this on a machine you don't mind them using, such as CI or a container.

```bash
node evals/run.mjs --agents claude --repeats 3
node evals/run.mjs --agents codex --codex-model gpt-5.5 --tasks t2-currencies,t3-cents
node evals/run.mjs --help
```

Results go to `evals/out/<time>/`:
- `report.md`: the report
- `summary.json`: the numbers behind it
- `results.jsonl`: one line per run
- `runs/<run>/`: the agent's output, the diff and the check output for each run

To rebuild a report from `results.jsonl`, run `node evals/report.mjs`.

## Self-test

`node scripts/test-evals.mjs` runs on every PR with a stand-in agent (`tests/evals/fake-agent.mjs`), so it needs no keys. It proves that:
- every reference solution passes, and lands on its tier, for both agents and both modes
- doing nothing, writing outside the allowed paths, or breaking the code each fail
- each agent's usage and cost are read correctly
- the report's numbers are right

## Adding a task

1. Make a folder under `evals/tasks/` with `task.json`, `check/*.test.js` and `solution/`.
2. Write the hidden checks against behaviour, not wording, so that any correct solution passes.
3. Run `node scripts/test-evals.mjs`. It fails until the reference solution passes and lands on the declared tier.

## Adding an agent

Add an entry to `evals/agents.mjs` with:
- the command to run
- its arguments for one headless run
- a parser for its token usage and cost, with a link to the agent's documentation for the output format

Then teach the stand-in agent to print that format, and add a test.
