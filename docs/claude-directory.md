# Listing in the Claude plugin directory

Atelier is packaged as a Claude plugin: `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` at the repo root, with skills in `skills/`. One directory listing reaches Claude chat, Cowork and Claude Code.

## Before each submission

- [ ] `node scripts/validate-skills.mjs` passes
- [ ] `claude plugin validate .` passes
- [ ] Version in `.claude-plugin/plugin.json` matches the release tag
- [ ] Every skill works in chat mode (no repository) as well as in a coding agent
- [ ] Installed and tested from a fresh account via Customize → Plugins
- [ ] Listing text, screenshots and demo link updated

## Submitting

1. A maintainer on a paid Claude plan opens the developer portal at claude.ai/directory/manage and selects **Submit new → Plugin**.
2. Point it at this GitHub repository and the root plugin folder.
3. Follow the review status in the portal. New versions are re-checked by Anthropic, so submit each release.

The listing must follow the Anthropic Software Directory Terms and Policy. Refer to it as "available in the Claude plugin directory", never as an Anthropic or official Anthropic product.

## For Team and Enterprise organisations

Owners can add this repository as an organisation marketplace under Organization settings → Plugins, then make Atelier available, or required, for members.
