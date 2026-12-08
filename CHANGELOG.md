# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org).

## [Unreleased]

### Added
- `atelier-design` render check (`skills/atelier-design/scripts/render-check.mjs`): screenshots at three widths plus ten deterministic checks (overflow, contrast, tiny text, placeholder copy, alt text, broken images, unnamed controls, tap targets, gradient text, default fonts) and console errors. Self-tested in CI against good and bad fixtures.
- "Built by Digimpact Technologies" credit in the README and author URL in the Claude plugin manifest.
- Repository foundation: README, MIT license, governance, contribution and AI policies.
- Chat mode for every skill, so Atelier works in Claude chat and Cowork without a repository.
- Guide for listing in the Claude plugin directory (`docs/claude-directory.md`).
- Draft skills: `atelier-init`, `atelier-router`, `atelier-design`, `atelier-pr-proof`, `atelier-launch-video`, `atelier-voice`.
- Multi-agent installer and Claude Code plugin manifest.
- CI: skill validation.
