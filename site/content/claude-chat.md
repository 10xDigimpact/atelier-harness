# Use Atelier in Claude

Atelier works in Claude chat, Cowork and Claude Projects, without a code repository. You don't need to write code, use GitHub or open a terminal.

## Quick start: no code needed

1. Download **[atelier-for-claude.zip](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-for-claude.zip)** and unzip it.
2. Open **START HERE.md** inside it and follow the steps. In short: in Claude, open **Customize → Skills** and upload the `.skill` files you want, starting with `atelier-design.skill` and `atelier-review.skill`.
3. Start a new chat and ask: "Design a pricing page for a payroll app", or "Review this screen" with a screenshot.

On Free, Pro and Max plans, turn on **Code execution and file creation** in **Settings → Capabilities** first. On Team and Enterprise plans, an owner turns skills on.

The zip holds every skill, the design project kit below, and the guide. The sections below are the same steps in more detail, for one skill at a time.

## Add the skills to your account

Each skill is a file you add once. After that, Claude uses it in any chat when your request fits: ask for a landing page and `atelier-design` takes over.

1. Download the skills you want from the latest release:
   - [atelier-design.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-design.skill) for user interfaces, landing pages and prototypes
   - [atelier-review.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-review.skill) for design and code reviews with a clear verdict
   - [atelier-router.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-router.skill), [atelier-scope-guard.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-scope-guard.skill), [atelier-init.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-init.skill), [atelier-pr-proof.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-pr-proof.skill), [atelier-evaluate.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-evaluate.skill), [atelier-qa.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-qa.skill), [atelier-launch-video.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-launch-video.skill) and [atelier-voice.skill](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-voice.skill)
2. In Claude, open **Customize → Skills** and upload each file. On Free, Pro and Max plans, **Code execution and file creation** must be on in **Settings → Capabilities**. On Team and Enterprise plans, an owner turns skills on for the organization. See Anthropic's guide, [Use skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude).
3. Check the skill is switched on in the list, then just ask: "Design a pricing page for a payroll app", or "Review this screen" with a screenshot.

Skills you add are private to your account. Team and Enterprise owners can share them with the organization.

## Set up a design and review project

A Claude Project keeps Atelier's design method, its checklists and your product's brief and design system together, so every chat in it starts from the same bar.

1. Download [atelier-design-project.zip](https://github.com/10xDigimpact/atelier-harness/releases/latest/download/atelier-design-project.zip) and unzip it.
2. In Claude, create a project, for example "Atelier design".
3. Paste all of `instructions.md` into the project's instructions.
4. Add every file in the `knowledge` folder to the project's files.
5. Start a chat in the project. When Claude writes a `PRODUCT.md` or `DESIGN.md` for your product, add those to the project's files too, so later chats keep to them.

The project covers designing (briefs, directions, tokens, building, self-checks, critique) and reviewing with Atelier's design, standards and general lenses.

## What changes without a repository

In chat, Claude builds each page as a single self-contained file or artifact and checks it against Atelier's anti-pattern checklist. The scripts that render every screen at three widths, record proof videos and gate reviews in CI need a code repository: see [Getting started](getting-started.md) for the full install.

## The files

The `.skill` files and the project kit are built from this repository by `scripts/build-claude-kit.mjs` and attached to every [release](https://github.com/10xDigimpact/atelier-harness/releases). They contain only text: the skills' instructions, references and templates.
