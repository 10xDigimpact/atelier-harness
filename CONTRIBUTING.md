# Contributing to Atelier Harness

Thanks for helping. Atelier is mostly Markdown skills plus small scripts, so most contributions are one file and easy to review.

## Good first contributions

- **Voice profile:** a new accent or language in `skills/atelier-voice/profiles/`.
- **Design anti-pattern:** a rule with a before/after example in `skills/atelier-design/reference/`.
- **Router rule:** a signal that should raise a task's tier, with a test case.
- **Agent adapter:** support for another coding agent in `adapters/`.
- **Gallery entry:** a before/after build made with Atelier.

## How to contribute

1. Open an issue or comment on one first for anything bigger than a typo, so work isn't duplicated.
2. Fork, branch from `main`, and keep the PR to one change.
3. Write a full commit message for every commit (see below). Only submit work you have the right to contribute under the MIT license.
4. Run `node scripts/validate-skills.mjs` before pushing.
5. Fill in the PR template, including which AI tools you used (see [AI_POLICY.md](AI_POLICY.md)).
6. Respond to review comments yourself.

## Commit messages

Every commit explains itself, so a reviewer can follow the history without opening the PR:

```text
Short summary in the imperative (under 72 characters)

What changed
- Each file or behaviour added, changed or removed.

Why
- The problem it solves or the purpose it serves.

Checks
- Every check you ran and its result, e.g. "validate-skills: all 6 skills valid".
```

No `Signed-off-by` or other trailer lines are needed.

## What gets reviewed how

Every PR needs green checks and approval from the code owner, @jafaralabi. Maintainers may review first to help. See [GOVERNANCE.md](GOVERNANCE.md) for the full policy.

## Required checks

A PR can merge when these pass: `validate-skills`, `render-check-selftest`, `detector-selftest`, `evaluate-selftest`, `hooks-selftest`, `installer (ubuntu-latest)`, `claude-plugin-validate`, `pr-proof-selftest`, `review-selftest`, `review-ci-selftest`, `router-selftest`, `scope-guard-selftest`, `qa-selftest`, `voice-selftest`, `docs-build` and `evals-selftest`. The list lives in `.github/rulesets/main.json`.

A required check must run on every pull request, or it blocks the PRs it skips. So path-filtered jobs (`launch-video-selftest`, `pr-proof-publish`) and the macOS installer (hosted macOS runners are sometimes unavailable for long periods) are not required. `scripts/check-ruleset.py` enforces this in CI: when you add, rename or path-filter a job, update the ruleset in the same PR.

## Skill guidelines

- Follow the [Agent Skills](https://agentskills.io) format: a folder with `SKILL.md` and `name` + `description` frontmatter.
- Keep `SKILL.md` short; move detail into `reference/` files loaded only when needed. Token cost matters.
- No agent-specific instructions inside a skill. Put those in `adapters/<agent>/`.
- Every claim about a tool or number links to its source.

## Breaking changes

Propose them as an RFC in GitHub Discussions (category "RFC") and allow 7 days for comment before opening the PR.

## Releasing

Maintainers release from `main` once the changes for a version are merged:

1. Open a PR that runs `node scripts/release.mjs bump X.Y.Z`. It sets the version in `.claude-plugin/plugin.json` and turns the changelog's "Unreleased" section into "X.Y.Z" with today's date. Choose the number by [Semantic Versioning](https://semver.org): a breaking change to a skill's inputs, outputs, file formats or CI jobs raises MAJOR.
2. Merge it, then publish a GitHub release with the tag `vX.Y.Z` on `main` (**Releases → Draft a new release**). Leave the notes empty to fill them from the changelog.
3. The `release` workflow checks that the tag, the plugin version and the changelog agree, and moves the major tag (`v1`) to the new release. Projects pinned to `v1` pick it up on their next CI run.

## Code of Conduct

Participation is governed by our [Code of Conduct](CODE_OF_CONDUCT.md).
