# Privacy

Atelier Harness is open-source software maintained by Digimpact Technologies. This page covers the Claude plugin directory edition, the full install from this repository, and this documentation site.

**In short:** Atelier collects no data about you. It has no server, no accounts, no analytics and no telemetry. Data only leaves your machine when you set up a service yourself, with your own key, and then it goes straight to that service.

## The Claude plugin directory edition

The edition listed in the Claude plugin directory contains only text: skill instructions, references and voice profiles. It runs no code and sends nothing anywhere.

When you use a skill, Claude may read or change files in your project, or run your project's own commands, with the permissions you give it. That happens inside Claude, under [Anthropic's privacy policy](https://www.anthropic.com/legal/privacy). Atelier receives none of it.

## The full install

The full install (the repository, `install.sh`, or the Claude Code plugin from this repository) adds scripts and a Claude Code hook. They run on your machine or in your own CI:

- **Design check, proof recording and the post-edit hook** open your app in a local browser and write screenshots, videos and reports into your repository. Nothing is sent anywhere.
- **Proof and review comments** are posted to your pull request through your own GitHub login.
- **AI reviews in CI**, if you add a key, send the pull request's changes to the provider you chose: Anthropic, OpenAI, Cursor or Google. Their terms and privacy policies apply.
- **Launch-video voiceover**, if you add a key, sends the narration script to Azure Speech or ElevenLabs. Their terms and privacy policies apply.

Keys are read from your environment or your CI secrets, used only for the service they belong to, and never written to files. The repository's README lists everything Atelier runs, sends and fetches.

## This documentation site

This site is static and hosted on GitHub Pages. It sets no cookies and runs no analytics. GitHub logs visitors' IP addresses for security purposes ([About GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages)), under the [GitHub General Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Children

Atelier is a tool for software teams. It isn't intended for people under 18.

## Changes

Changes to this page are recorded in the repository's history and changelog. Last updated 9 December 2026.

## Contact

Ask in a [GitHub issue](https://github.com/10xDigimpact/atelier-harness/issues). For anything you'd rather not post in public, email security@digimpact.tech.
