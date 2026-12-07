---
name: atelier-pr-proof
description: Prove a change works by recording it running in a real browser and attaching the video and screenshots to the pull request. Use before opening or updating any PR that changes what a user sees.
---

# atelier-pr-proof

Status: draft (v0.3)

Reviewers should be able to watch the change before reading the code.

## When

- Any PR that changes UI or a user-visible flow: record a video.
- Changes to an existing flow: record before (on the base branch) and after.
- Backend-only or docs-only changes: skip the video; attach test output instead.

## Steps

1. **Storyboard.** From the plan, list the user steps to show: one chapter per step, 30 to 90 seconds total, realistic sample data. Never real customer data.
2. **Run the app** locally or on the preview deployment.
3. **Record** with Playwright's video recording (for example `playwright-cli video-start`, with chapter titles and action callouts), or `shot-scraper video` with a YAML storyboard.
4. **Screenshots** of the final state at 375, 768 and 1440 px.
5. **Attach** to the PR. On GitHub.com: `gh pr create --attach <file>` or `gh pr comment <n> --attach <file>`. Elsewhere, upload to the project's storage and link it.
6. **Describe** in the PR body: what the video shows, the tier, and (tier T3) the affected areas you checked.

## Done means

The PR shows the feature working, at three widths, with no console errors during the recording.
