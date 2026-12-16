---
name: atelier-pr-proof
description: Prove a change works by recording it running in a real browser and attaching the video and screenshots to the pull request. Use before opening or updating any PR that changes what a user sees.
---

> **Directory edition.** This copy of `atelier-pr-proof` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-pr-proof

Status: stable (v1.0)

Reviewers should be able to watch the change before reading the code. The recorder plays a short storyboard in a real browser and saves a video with chapter titles, screenshots at three widths, and a summary for the PR. It fails if a step fails, the page logs an error, or a request fails.

## When

| Change | Proof |
| --- | --- |
| New or changed UI, or a user-visible flow | Storyboard and recording |
| Layout, spacing, colour, type or copy only | Screenshots with `--stills`, no video. Record `--label before` on the base branch and `--label after` on yours; the second run puts each width's pair side by side in `compare-w<width>.png`, and the PR gets those |
| Change to an existing flow (T2+) | Record the same storyboard on the base branch (`--label before`) and on yours (`--label after`) |
| Backend only, docs only, T0 | Skip the video; paste test output in the PR |

## Offering proof after a PR opens

When you open or update a PR and the user hasn't asked for proof, ask the script whether to offer it:

```bash
node <atelier>/skills/atelier-pr-proof/scripts/assess.mjs --pr <n>
```

It reads the changed files, the title and the description, and the project's setting, then prints one action:

| Action | Do |
| --- | --- |
| `offer` | One line: offer a short video (or before/after screenshots with `--stills`, if it suggests `stills`) and say they can answer "always" or "never" |
| `auto_draft` | Record and draft straight away (steps below), then show the draft. Posting still waits for their yes |
| `none` | Say nothing about a recording |

It returns `none` for backend, test, docs and CI changes, when the description already has an image or video, and when the setting is `never`. The setting is `ask` unless changed. When the user says "always record PR demos", "stop asking" or "ask me each time", save it with `assess.mjs setting always|never|ask` (or `reset`). It is stored as `"proof"` in `.atelier/config.json`, so commit that file if the whole team should share it.

## Steps

1. **Storyboard.** From the plan, write the user steps to show into `.atelier/storyboards/<feature>.json`. One chapter per step a user would recognise; 30 to 90 seconds in total; realistic sample data such as `ada@example.com`. Never real customer data, real names or secrets. If anything private could appear on screen, add a `redact` rule for it; read passwords and tokens with `{ "env": "NAME" }`. Credential-shaped text is masked automatically. Format, examples and redaction: load `reference/storyboard.md`.
2. **Run the app** locally or use the preview deployment. Note the base URL.
3. **Record:**

   ```bash
   node <atelier>/skills/atelier-pr-proof/scripts/record.mjs \
     --storyboard .atelier/storyboards/<feature>.json --url http://localhost:4173
   ```

   `<atelier>` is where Atelier is installed (in a Claude Code plugin, `${CLAUDE_PLUGIN_ROOT}`). Output goes to `.atelier/recordings/<feature>/`: `proof.webm`, `final-w375.png`, `final-w768.png`, `final-w1440.png`, `proof.json` and `proof.md`. With ffmpeg installed it also makes `proof.mp4` (the full recording), `preview.gif`, and `short.mp4`: a 6 to 20 second cut for reviewers, with waits sped up, a close-up on each action, and the final state held at the end and shown first as the cover. The PR gets `short.mp4`. Add `--export-screenplay` to write `screenplay.json` too, open-capture's Screenplay v1 edit of the same cut, for anyone who wants to re-edit it there.
4. **If it fails,** read the failed chapter in the output. Fix the code if the app is wrong; fix the storyboard only if the story itself was wrong. Never delete a failing step to get a pass. Exit codes: `0` pass, `1` a step failed or errors were logged, `2` could not run.
5. **Look at the result.** Open `final-w375.png` and one frame of the video. Check the state is the one the feature promises, at every width, and that nothing private shows. If something does, add a `redact` rule and record again.
6. **Draft, then ask before posting.** Uploading puts the video on GitHub, so the user approves it first:

   ```bash
   node <atelier>/skills/atelier-pr-proof/scripts/publish.mjs --pr <n> .atelier/recordings/<feature>
   ```

   This writes `draft.md` in the recording folder: the comment as it will read and every file it would upload. It posts nothing. Show the user the draft, the video and the screenshots, and **stop until they say yes**, even if they asked for the whole flow end to end. Then post by running the same command with `--yes`. If they want changes, re-record and draft again.

   The posted comment has the summary, the video as an inline player and the three screenshots. It replaces its own earlier proof comment on later runs. For a before/after pair, pass the feature folder; it shows the two GIFs side by side. It needs GitHub CLI 2.99 or later, which added `--attach` for images and videos ([GitHub Changelog](https://github.blog/changelog/2026-09-01-github-cli-media-in-issues-pull-requests-and-comments)), and push access to the repository ([GitHub Docs](https://docs.github.com/en/github-cli/github-cli/attaching-files-with-github-cli)). Files over GitHub's 10 MB limit are left out and named. If the CLI is older or GitHub refuses the upload, it posts the summary only; drag the files into the PR in the browser. On GitLab, add `--gitlab --mr <iid>` (and `--project group/name` outside the repository): it uploads each file through `glab api --form` to the project's [uploads API](https://docs.gitlab.com/api/project_markdown_uploads/), posts one note on the merge request, and replaces its earlier note. GitLab plays a linked video inline ([GitLab Markdown](https://docs.gitlab.com/user/markdown/)). It needs [GitLab CLI](https://docs.gitlab.com/cli/) signed in. On another host, paste `proof.md` and upload the files there.
7. **Describe** in the PR body: what the video shows, the tier, and (T3) the affected areas you checked.

Commit the storyboard with the change. Recordings stay out of git (`.atelier/recordings/` is ignored).

## Media from CI

The `proof` job in projects set up by `atelier-init` records and posts on every PR. It passes `--yes`: the team agreed to automatic posting when it kept the job, and the recording runs on the project's own test data. GitHub refuses media uploads from the built-in Actions token, even with `contents: write` (seen in this repository's CI, gh 2.106, December 2026), so by default the CI comment is the summary plus a link to the `atelier-proof` artifact. To get inline video and screenshots from CI, a maintainer can add a repository secret `ATELIER_PROOF_TOKEN` holding a token from an account with push access; the job uses it when present. This route has not been verified yet. Locally, the developer's own `gh` login with push access is the documented route in step 6.

## Done means

`record.mjs` exits 0, the PR shows the feature working at three widths, and the video plays with no console errors, failed requests or failed steps.

## In a chat app without a repository

Write the storyboard JSON for the user, explain where to save it, and give the one-line record command. If the chat can run code and reach the app's URL, run it and show the screenshots.
