<div align="center">

<h1>
  <img src="brand/png/banner/readme-banner.png" width="800" alt="Atelier Harness. From first commit to launch day. Open-source skills that give any coding agent a design lead, a QA engineer, a reviewer and a launch studio: route, design, test, review, prove, launch.">
</h1>

**From first commit to launch day. Any agent. Beautiful by default.**

An open-source harness that turns any AI coding agent into a product team:
award-grade UI by default, review effort that scales with risk, a video in every PR,
and a marketing-ready launch video, in your market's accent, for every feature group you ship.

[Docs](https://10xdigimpact.github.io/atelier-harness/) · [Install](#install) · [How it works](#how-it-works) · [Agents](docs/agents.md) · [Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md)

`MIT` · `Agent Skills standard` · `25 coding agents` · `v1.0`

<!-- HERO: replace with the launch video Atelier made for itself -->

</div>

> **Status: v1.0.** Within v1, commands, file formats and CI job names won't change in a breaking way. Skills marked *stable* are tested in CI and used on this project. Skills marked *beta* are tested too, but still have something outstanding before they're proven in live use; each one's page says what.

---

## Why Atelier

Coding agents write the code now. Two things still go wrong:

1. **Everything looks the same.** Agents default to the same generic SaaS templates.
2. **Shipping isn't launching.** Code merges, then the team spends days on demo videos, copy and launch assets.

Atelier fixes both, and it keeps costs down by spending agent effort only where the risk is.

| | Plain agent | With Atelier |
| --- | --- | --- |
| UI quality | Generic template look | Design brief, tokens, render-and-check loop, anti-pattern gate |
| Review | Same effort for a typo and a payments change | Four risk tiers; ceremony only where it pays |
| Proof | "Tests pass" | A video of the feature running, attached to the PR |
| Launch | Manual | Launch video, every social cut, voiceover in the market's accent |
| Agents | Tied to one tool | Any tool that reads Agent Skills |

**See the difference:** the [gallery](gallery/README.md) sets ten fixed briefs to run twice with the same agent and model, without and with Atelier, and publishes both results unedited. The first runs are being collected ([#9](https://github.com/10xDigimpact/atelier-harness/issues/9)).

## Install

**Claude (chat, Cowork and Claude Code):** open **Customize → Plugins** in claude.ai or the desktop app and add this repo as a plugin source (a listing in the plugin directory is coming). It's saved to your account and works in chat, Cowork and Claude Code. No terminal needed: in chat, ask for a landing page or prototype and Atelier designs it, checks it and hands you the design files.

**No code? Use it in your Claude account:** download **[atelier-for-claude.zip](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-for-claude.zip)**, unzip it, and follow `START HERE.md`: upload the skills in Claude under **Customize → Skills** and start asking. No GitHub or terminal needed. Every skill is also a separate `.skill` file on the [latest release](https://github.com/10xDigimpact/atelier-harness/releases/latest), with a Claude Project kit for design and review. Steps: [Use in Claude](https://10xdigimpact.github.io/atelier-harness/docs/claude-chat.html).

**Any agent (recommended for coding tools):**

```bash
npx skills@1.10.1 add 10xDigimpact/atelier-harness
```

**Claude Code plugin:**

```text
/plugin marketplace add 10xDigimpact/atelier-harness
/plugin install atelier-harness@atelier-harness
```

**Shell installer (pick your agent):**

```bash
git clone https://github.com/10xDigimpact/atelier-harness.git
cd atelier-harness
./install.sh --agent claude      # or codex, cursor, gemini, copilot, windsurf ... (25 agents: ./install.sh --list)
./install.sh --agent universal,claude --project /path/to/your/repo   # one project, read by most agents
```

**Versions.** Releases are tagged `vMAJOR.MINOR.PATCH` and listed in [CHANGELOG.md](CHANGELOG.md). Projects set up by `atelier-init` pin their CI to the major tag (for example `v1`), so they get fixes and features but never a breaking change without choosing it.

Then, inside your project, ask your agent:

```text
Run atelier-init
```

It asks about five questions (product, audience, brand feel, references, critical areas) and opens a setup PR.

## How it works

```
request ─► atelier-router ─► tier T0 / T1 / T2 / T3
                               │
          atelier-design ◄─────┤  every UI: brief → tokens → build → render → check → polish
          atelier-scope-guard ◄┤  T2+: only the planned files change
          atelier-evaluate ◄───┤  T2+: acceptance criteria checked in a real browser
          atelier-qa ◄─────────┤  T1+: test plan, then Playwright and unit tests
          atelier-review ◄─────┤  reviewers scaled to the tier, deterministic gate
          atelier-pr-proof ◄───┤  video + screenshots on the PR
          atelier-launch-video ◄┘  when a feature group is launch-ready, voiced per market (atelier-voice)
```

| Tier | Typical work | What runs |
| --- | --- | --- |
| **T0 Prototype** | Landing page, concept, mock | One agent + full design layer |
| **T1 Low risk** | Copy, styling, isolated page | Checks + one fast review |
| **T2 Standard** | Feature in an existing app | Short plan, evaluator once, full review, PR video |
| **T3 Critical** | Auth, payments, migrations, anything in `RISK.md` | Plan, impact analysis, evaluator per milestone, deep review, human sign-off |

Anything listed in your `RISK.md` goes straight to T3. A task can be moved **up** a tier mid-build, never down.

## Skills

| Skill | What it does | Status |
| --- | --- | --- |
| [`atelier-init`](skills/atelier-init/SKILL.md) | Sets up a project: AGENTS.md, PRODUCT.md, DESIGN.md, RISK.md, CI, PR template | beta |
| [`atelier-router`](skills/atelier-router/SKILL.md) | Classifies each task into a tier and sets the process, with a deterministic classifier | stable |
| [`atelier-scope-guard`](skills/atelier-scope-guard/SKILL.md) | Fails a change that touches files outside its plan | stable |
| [`atelier-design`](skills/atelier-design/SKILL.md) | The merged design layer with render-and-check loop and a static detector | stable |
| [`atelier-pr-proof`](skills/atelier-pr-proof/SKILL.md) | Plays a storyboard in a real browser, records video and screenshots, and posts them on the PR | stable |
| [`atelier-review`](skills/atelier-review/SKILL.md) | Reviewers scaled to the tier, and a deterministic gate on their findings | beta |
| [`atelier-evaluate`](skills/atelier-evaluate/SKILL.md) | Checks the plan's acceptance criteria by using the product in a browser | stable |
| [`atelier-qa`](skills/atelier-qa/SKILL.md) | Writes a test plan from the change, checks it against the tier, then writes Playwright and unit tests the team owns | beta |
| [`atelier-launch-video`](skills/atelier-launch-video/SKILL.md) | Remotion template: hero and cuts per market, timed to the voiceover | beta |
| [`atelier-voice`](skills/atelier-voice/SKILL.md) | Voiceover profiles for African English and Arabic markets, and a narration generator | beta |

## Works with your agent

Skills follow the open [Agent Skills](https://agentskills.io) format, so the same files work everywhere. The installer supports 25 coding agents, including Claude Code, OpenAI Codex, Cursor, Gemini CLI, GitHub Copilot, Google Antigravity, Windsurf, Cline and Kiro. [docs/agents.md](docs/agents.md) lists each one's folders, with sources.

Hooks are tool-specific, so Claude Code gets a thin adapter that checks each edit as it happens. Every quality gate also runs in CI, so the whole team is covered whichever agent they use. AI reviewers in CI can run on Claude, Codex, Cursor or Gemini ([adapters](adapters/README.md)).

Missing your agent? [Open an adapter proposal](.github/ISSUE_TEMPLATE/feature_request.yml). Adapters are a great first contribution.

## What it costs

More process means more tokens. The [eval suite](evals/README.md) runs agents on one task per tier, with and without Atelier, judged by tests with no model in the loop. It reports the pass rate and the cost at each tier, so you can see where the process pays. Run it from **Actions → evals** with your own key.

## What it runs, sends and fetches

Atelier is instructions and scripts that run on your machine or in your CI. Nothing is sent anywhere unless you set it up, and there is no Atelier server and no telemetry.

| Part | What it does | What leaves your machine |
| --- | --- | --- |
| Skills (`SKILL.md`) | Tell your agent how to plan, design, review and launch | Nothing beyond what your agent already sends its model |
| Claude Code hook | After each edit, runs the design detector and scope guard locally | Nothing |
| `render-check`, `record` (design, proof) | Open your app in a local Chrome via Playwright and save screenshots and video | Nothing; it loads the URL you give it |
| `publish`, `review-gate` (proof, review) | Post the proof and review summary as a comment on your pull request with the GitHub CLI (`gh`) | The comment and its files, to GitHub, as you |
| `synth` (voice) | Turns a launch script into narration | The script text to Azure Speech or ElevenLabs, with the key you set (`AZURE_SPEECH_KEY` or `ELEVENLABS_API_KEY`) |
| Project CI workflow (from `atelier-init`) | Runs the checks and, if you add a key, AI reviews of each pull request | The pull request's diff to the review provider whose key you add (Anthropic, OpenAI, Cursor or Google). Choosing Cursor installs Cursor's CLI from `cursor.com` in CI |
| Installers and setup | `install.sh` copies skill folders; setup steps install Playwright (`playwright@1.65.2`) and, for launch videos, Remotion from npm | Package downloads from npm. Remotion also downloads a headless Chrome for rendering, unless you pass `--browser` with your own |

Keys are read from your environment or CI secrets, used only for the provider they belong to, and never written to files. All code is readable source in this repository. The [privacy page](https://10xdigimpact.github.io/atelier-harness/project/privacy.html) covers the same ground, plus the docs site.

## Standing on shoulders

Atelier combines and extends great open work: Anthropic's frontend-design skill and the Agent Skills standard, [Impeccable](https://github.com/pbakaus/impeccable), Emil Kowalski's motion guidance, [Remotion](https://www.remotion.dev), [Playwright](https://playwright.dev), and ideas from Superpowers and gstack. It's designed to work **alongside** those tools.

## Contributing

Contributions of every size are welcome: a voice profile, a design anti-pattern, a router rule, an adapter for a new agent. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and our [AI contribution policy](AI_POLICY.md). Look for issues labelled `good first issue`.

## License

[MIT](LICENSE). Use it, fork it, ship with it.

---

<div align="center">

Built by **[Digimpact Technologies](https://digimpact.tech)** in Lagos, for builders everywhere.

</div>
