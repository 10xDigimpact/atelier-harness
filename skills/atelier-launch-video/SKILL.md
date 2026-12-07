---
name: atelier-launch-video
description: Produce a marketing-ready B2B SaaS launch video for a finished feature group. Use when a feature group or milestone is marked launch-ready, never for individual PRs. Covers brief, script, product footage, composition, voiceover, cuts and review.
---

# atelier-launch-video

Status: draft (v0.5)

A launch video sells a feature group to customers. It is not a PR video.

## Steps

1. **Launch brief.** From `docs/PRODUCT.md` and the feature group's specs: the customer pain, one main message, one call to action, target markets.
2. **Script** (60 to 90 seconds): hook on the pain in the first 5 to 8 seconds → the product as the answer → short demo → key features, each as what it lets the customer do → call to action. Write it as spoken words.
3. **Product footage.** Drive a staged demo account with realistic sample data using Playwright at 60 fps. Plan a smooth drawn cursor and zooms into each click from the script. Never show real client data.
4. **Composition.** Build the video in code with Remotion. Use the colours, fonts and motion values from `docs/DESIGN.md`. Add animated type, UI callouts and before/after comparisons. Licensed music only.
5. **Voiceover.** Use `atelier-voice` for each target market. Burn in captions for muted feeds.
6. **Cuts.** Hero 60 to 90 s at 16:9; 30 s and 15 s cuts at 1:1 and 9:16; a thumbnail and three stills.
7. **Review.** Render every cut, watch it, check captions and pronunciation, then hand it to a human for approval. Never publish automatically.

Keep the Remotion project in `launch/<feature-group>/` so the video can be re-rendered when the product changes.

## In a chat app without a repository

Do steps 1, 2 and 5's planning: deliver the launch brief, the script, a shot-by-shot storyboard and the voice plan per market. If code execution is available, also build the Remotion project and render a draft; otherwise hand over the files so the render can run later in a coding agent.
