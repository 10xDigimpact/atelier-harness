# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added
- "Built by Digimpact Technologies" credit in the README and author URL in the Claude plugin manifest.
- Repository foundation: README, MIT license, governance, contribution and AI policies.
- Chat mode for every skill, so Atelier works in Claude chat and Cowork without a repository.
- Guide for listing in the Claude plugin directory (`docs/claude-directory.md`).
- Draft skills: `atelier-init`, `atelier-router`, `atelier-design`, `atelier-pr-proof`, `atelier-launch-video`, `atelier-voice`.
- Multi-agent installer and Claude Code plugin manifest.
- CI: skill validation.
- `atelier-design` render check (`skills/atelier-design/scripts/render-check.mjs`): full-page screenshots at 375, 768 and 1440 px plus deterministic checks for horizontal overflow, WCAG AA contrast, tiny text, placeholder copy, missing alt text, broken images, unnamed controls, small tap targets, gradient text, default fonts and console errors. Self-tested in CI against good and bad fixtures. (#3)
- `atelier-init` templates for `AGENTS.md`, `docs/PRODUCT.md`, `docs/DESIGN.md`, `RISK.md`, the PR template and a project CI workflow that runs tests and the render check. (#5)
- Gallery: ten fixed briefs, rules for a fair without/with comparison, an entry template and a submission form. (#6)
- Installer test for every supported agent on Linux and macOS, and Claude plugin validation in CI. (#7)

### Changed
- Commits no longer need a `Signed-off-by` line; the `dco` check is removed. Commit messages must instead explain what changed, why, and the checks run with their results. (#4)
- `install.sh --project` now installs for Cursor and Gemini CLI into `.agents/skills/`. (#7)
