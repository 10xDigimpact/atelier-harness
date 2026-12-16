---
name: atelier-launch-video
description: Produce a marketing-ready B2B SaaS launch video for a finished feature group. Use when a feature group or milestone is marked launch-ready, never for individual PRs. Covers brief, script, product footage, composition, voiceover, cuts and review.
---

> **Directory edition.** This copy of `atelier-launch-video` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-launch-video

Status: beta (v1.0). Renders are tested in CI; a full launch render with real voices is pending ([#41](https://github.com/10xDigimpact/atelier-harness/issues/41)).

A launch video sells a feature group to customers. It is not a PR video. The video is code (a Remotion project) so it can be re-rendered for every market and whenever the product changes.

**Licence check first.** Remotion is free for individuals and for organisations of up to 3 people; larger companies need a Remotion Company License ([Remotion licence](https://www.remotion.dev/docs/license/pricing)). Tell the user before step 4 if their team is larger.

## Steps

1. **Launch brief.** From `docs/PRODUCT.md` and the feature group's specs: the customer pain, one main message, one call to action, target markets.
2. **Script, then approval.** Write one script per market in `launch/<feature-group>/script/<market>.md`, following `reference/script-writer.md`: list what you may claim and where each fact comes from, pick a format, write three hooks, then the scenes. Before writing, load `reference/launch-library.md`: what the best-performing SaaS and AI launch videos on X had in common. Check each script against the product with `scripts/script-check.mjs` (it fails unsourced claims, numbers and superlatives, narration longer than the video, a hook that needs sound, and a missing call to action). Then show the user the script and the hooks, and **stop until they approve**; set `Status: approved` with their name. `render.mjs` refuses a market whose script isn't approved. If the project sets `"launchScript": "auto"` in `.atelier/config.json` (`script-check.mjs setting auto`), show the script and carry on; the render log records the draft. From the approved script, write the voice script per market (format in `atelier-voice`).
3. **Set up the project.** Copy `template/` from the full install (it isn't in this edition) to `launch/<feature-group>/` and install its dependencies there. Write `launch.json`: brand colours and fonts from `docs/DESIGN.md`, and one scene per spoken line. Format: load `reference/launch-json.md`.
4. **Product footage.** Record each demo with `atelier-pr-proof`'s recorder on a staged account with realistic sample data, at the viewport the scene needs, and copy the `.mp4` into `public/footage/`. Never show real client data. Use `zoom` in `launch.json` to push into the click that matters.
5. **Voiceover.** For each market, generate the voice into the project: `synth.mjs --script ... --out launch/<feature-group>/public/voice/<market>` (`atelier-voice`). Scene lengths come from these timings, so every language fits its own narration.
6. **Render:**

   ```bash
   cd launch/<feature-group> && node scripts/render.mjs --markets en-NG,ar-EG
   ```

   For each market: the hero at 16:9, each cut in `launch.json` (for example 30 s and 15 s) at 1:1 and 9:16, a thumbnail, three stills, captions, and `render-log.json` with the voice licence. It checks every video's size, length and audio track. Use `--browser <path>` to render with an installed Chrome. `npm run studio` opens Remotion Studio to adjust scenes by eye.
7. **Review.** Watch every cut with sound and muted. Check captions, pronunciation of brand names, right-to-left layout for Arabic, and that nothing shows real customer data. Then hand it to a human for approval. **Never publish automatically.**

Music must be licensed for commercial use; put the file in `public/` and set `music` in `launch.json`. Keep the project in `launch/<feature-group>/` so the video can be re-rendered when the product changes. `out/` and `node_modules/` stay out of git.

## In a chat app without a repository

Do steps 1 and 2 and plan step 5: deliver the launch brief, the scripts per market (with their claims and sources, for the user to approve), the `launch.json` scene list and the voice plan. If code execution is available, also set up the template and render a draft with placeholder footage; otherwise hand over the files so the render can run later in a coding agent.
