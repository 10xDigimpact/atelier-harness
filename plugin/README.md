# Atelier Harness

From first commit to launch day. Any agent. Beautiful by default.

Atelier Harness turns Claude into a product team for software work. It decides how much process each change needs from its risk (tiers T0 to T3), holds every screen to a senior designer's bar, puts a video of the change in the pull request, reviews with reviewers scaled to the tier, and turns finished features into launch videos voiced for each market.

This is the directory edition: 10 skills, as instructions and references. It works fully in Claude chat and Cowork. In Claude Code, the skills also run Atelier's scripts and a post-edit check when the full plugin is installed; see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html).

## Skills

| Skill | What it does |
| --- | --- |
| `atelier-design` | Make any user interface award-grade by default. |
| `atelier-evaluate` | Check that a change does what the plan promised by using the running product in a real browser, the way a user would. |
| `atelier-init` | Set up a project to use Atelier Harness. |
| `atelier-launch-video` | Produce a marketing-ready B2B SaaS launch video for a finished feature group. |
| `atelier-pr-proof` | Prove a change works by recording it running in a real browser and attaching the video and screenshots to the pull request. |
| `atelier-qa` | Test a change the way a careful QA engineer would. |
| `atelier-review` | Review a change with reviewers scaled to its risk tier, then decide deterministically whether it can merge. |
| `atelier-router` | Decide how much process a coding task needs. |
| `atelier-scope-guard` | Keep a change inside its plan. |
| `atelier-voice` | Choose and produce voiceover for launch videos across accents and languages, including African English accents and Arabic dialects. |

## What it runs, sends and fetches

This edition contains only text: skill instructions, references and voice profiles. It runs nothing by itself and sends nothing anywhere. There is no Atelier server and no telemetry.

When you ask for it, a skill may ask Claude to read or change files in your project, or to run your project's own commands, with your usual permissions. The voice skill describes voices from Azure Speech and ElevenLabs; it only produces audio if you set up a provider and its key yourself in the full install.

## Links

- Documentation: https://10xdigimpact.github.io/atelier-harness/
- Source, full install and issues: https://github.com/10xDigimpact/atelier-harness
- Privacy: https://10xdigimpact.github.io/atelier-harness/project/privacy.html
- Licence: MIT (see LICENSE)
