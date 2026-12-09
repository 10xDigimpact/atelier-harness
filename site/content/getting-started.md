# Getting started

Atelier Harness is a set of skills your coding agent follows, plus scripts and CI checks that hold every change to the same standard. Setting it up takes about ten minutes.

## 1. Install the skills

Pick the line that fits how you work.

**Any agent that reads Agent Skills** (Codex, Cursor, Gemini CLI, Copilot, Windsurf and many more):

```bash
npx skills@1.10.1 add 10xDigimpact/atelier-harness
```

**Claude Code**, as a plugin (adds the post-edit hooks too):

```text
/plugin marketplace add 10xDigimpact/atelier-harness
/plugin install atelier-harness@atelier-harness
```

**The shell installer**, for one or more agents or one project:

```bash
git clone https://github.com/10xDigimpact/atelier-harness.git
cd atelier-harness
./install.sh --list                                        # every supported agent
./install.sh --agent universal,claude --project ../your-app  # one project, read by most agents
```

[Supported agents](site:agents) lists every agent and the folder it reads.

## 2. Set up your project

Open your project in your agent and say:

```text
Run atelier-init
```

It asks about five questions (the product, the audience, the brand feel, references, and the parts that must never break) and opens a setup pull request with:

| File | What it's for |
| --- | --- |
| `AGENTS.md` | The rules every agent follows in this repository |
| `docs/PRODUCT.md`, `docs/DESIGN.md` | Who it's for, how it should look and sound, design tokens |
| `RISK.md` | The paths where a change is automatically high risk (T3) |
| `.github/workflows/atelier.yml` | The checks: tier, scope guard, design scan, proof, review, render check |
| `.github/pull_request_template.md` | Planned files, acceptance criteria, proof |
| `.atelier/storyboards/` | A first storyboard for your main flow |

Read `RISK.md` closely before merging: it decides what gets the full review.

## 3. Work as usual

Ask your agent for features the way you already do. Atelier adds the right amount of process:

- The [router](../../skills/atelier-router/SKILL.md) gives each task a tier, from T0 for a prototype to T3 for payments or auth.
- Every screen goes through the [design loop](../../skills/atelier-design/SKILL.md): brief, tokens, build, render at three widths, check, polish.
- For T2 and T3, the plan lists the files it will change and the acceptance criteria, and the [scope guard](../../skills/atelier-scope-guard/SKILL.md) holds the change to it.
- Before the PR, the agent records the change in a browser with [atelier-pr-proof](../../skills/atelier-pr-proof/SKILL.md) and reviews it with [atelier-review](../../skills/atelier-review/SKILL.md).

## 4. Turn on AI review in CI (optional)

Add one repository secret for the AI provider your team uses: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `CURSOR_API_KEY` or `GEMINI_API_KEY`. With two of them, T3 changes also get a second opinion from the other provider. Without any, reviews run locally and CI still runs every other check. Details in [Adapters and CI](../../adapters/README.md).

## 5. Mark the checks as required

In **Settings → Rules**, require `checks`, `design-scan`, `proof`, `review-gate` and `scope` on your main branch, plus `render-check` if the project has a UI.

## Next

- [How it works](how-it-works.md): tiers, gates and what runs where.
- [Skills](../../skills/atelier-init/SKILL.md): each skill's full instructions.
- [Roadmap](../../ROADMAP.md) and [changelog](../../CHANGELOG.md).
