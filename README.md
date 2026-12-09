<div align="center">

# Atelier Harness

**From first commit to launch day. Any agent. Beautiful by default.**

An open-source harness that turns any AI coding agent into a product team:
award-grade UI by default, review effort that scales with risk, a video in every PR,
and a marketing-ready launch video, in your market's accent, for every feature group you ship.

[Install](#install) · [How it works](#how-it-works) · [Agents](#works-with-your-agent) · [Contributing](CONTRIBUTING.md) · [Roadmap](ROADMAP.md)

`MIT` · `Agent Skills standard` · `Claude Code · Cursor · Codex · Antigravity · Copilot · Gemini CLI`

<!-- HERO: replace with the launch video Atelier made for itself -->

</div>

> **Status: v0.5 in development.** Skills marked *beta* have deterministic checks tested in CI; *draft* skills are being built in public. Star and watch to follow along.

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

**See the difference:** the [gallery](gallery/README.md) runs ten fixed briefs twice with the same agent and model, without and with Atelier, and publishes both results unedited.

## Install

**Claude (chat, Cowork and Claude Code):** open **Customize → Plugins** in claude.ai or the desktop app and add Atelier Harness from the directory *(listing in review)*, or add this repo as a plugin source. It's saved to your account and works in chat, Cowork and Claude Code. No terminal needed: in chat, ask for a landing page or prototype and Atelier designs it, checks it and hands you the design files.

**Any agent (recommended for coding tools):**

```bash
npx skills add 10xDigimpact/atelier-harness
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
| [`atelier-router`](skills/atelier-router/SKILL.md) | Classifies each task into a tier and sets the process, with a deterministic classifier | beta |
| [`atelier-scope-guard`](skills/atelier-scope-guard/SKILL.md) | Fails a change that touches files outside its plan | beta |
| [`atelier-design`](skills/atelier-design/SKILL.md) | The merged design layer with render-and-check loop and a static detector | beta |
| [`atelier-pr-proof`](skills/atelier-pr-proof/SKILL.md) | Plays a storyboard in a real browser, records video and screenshots, and posts them on the PR | beta |
| [`atelier-review`](skills/atelier-review/SKILL.md) | Reviewers scaled to the tier, and a deterministic gate on their findings | beta |
| [`atelier-evaluate`](skills/atelier-evaluate/SKILL.md) | Checks the plan's acceptance criteria by using the product in a browser | beta |
| [`atelier-launch-video`](skills/atelier-launch-video/SKILL.md) | Remotion template: hero and cuts per market, timed to the voiceover | beta |
| [`atelier-voice`](skills/atelier-voice/SKILL.md) | Voiceover profiles for African English and Arabic markets, and a narration generator | beta |

## Works with your agent

Skills follow the open [Agent Skills](https://agentskills.io) format, so the same files work everywhere. Hooks and subagents are tool-specific, so we ship thin adapters, and every quality gate also runs in CI so the whole team is covered whichever agent they use.

| Agent | Skills | Hooks | Notes |
| --- | --- | --- | --- |
| Claude Code | ✅ | ✅ adapter | Also installs as a plugin |
| OpenAI Codex | ✅ | CI only | Reads `AGENTS.md` natively |
| Cursor | ✅ | CI only | |
| Google Antigravity | ✅ | CI only | Reads `AGENTS.md` natively |
| GitHub Copilot | ✅ | CI only | Reads `.github/skills/` |
| Gemini CLI | ✅ | CI only | |

Missing your agent? [Open an adapter proposal](.github/ISSUE_TEMPLATE/feature_request.yml), adapters are a great first contribution.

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
