# Listing in the Claude plugin directory

Atelier ships two ways as a Claude plugin:

| | Full plugin | Directory edition |
| --- | --- | --- |
| Where | Repository root (`.claude-plugin/`, `skills/`, `hooks/`) | `plugin/` |
| Contains | Skills, their scripts and templates, the Claude Code post-edit hook | Skills' instructions, references and voice profiles only |
| Installed by | `/plugin marketplace add 10xDigimpact/atelier-harness` in Claude Code, or `install.sh` | The Claude plugin directory, in chat, Cowork and Claude Code |
| Built | By hand | Generated: `node scripts/build-directory-edition.mjs` |

## Why there's a separate edition

The developer portal accepts only Markdown, text, JSON, YAML and images from organizations it hasn't marked Verified. That rules out command hooks, scripts and programs, `AGENTS.md` and `CLAUDE.md`, and package files. It also refuses text that names a bundled image, downloads and runs code, or reads a credential from the user's machine. Validating the repository root (v1.1.1) reported 3 blocking findings for these reasons. [Publish to the directory](https://claude.com/docs/directory/publish) says there is no application for Verified status: Anthropic decides it during review.

So `plugin/` holds what the portal accepts. Each skill there starts with a note that its scripts, templates and hook come with the full install, and install commands in skill text become links to the tool's own instructions. The skills already work without scripts in chat apps, so chat and Cowork lose nothing.

## Already checked in CI

In the required `validate-skills` job:

- `node scripts/build-directory-edition.mjs --check` fails if `plugin/` doesn't match `skills/` and the root manifest. After changing a skill, run the script without `--check` and commit `plugin/`.
- `node scripts/check-directory.mjs --edition plugin` applies the portal's stricter rules to `plugin/`:
  - only the accepted file types, with no hooks, scripts, `AGENTS.md`, `CLAUDE.md` or package files
  - no install or download-and-run commands and no credential variables in the text
  - no text naming a bundled image
  - manifest fields from the accepted list only
  - at most 500 KiB of text
  - a README of 40+ words, a licence and the icon
- `node scripts/check-directory.mjs` checks the full plugin at the root, which Claude Code still installs as a marketplace.

`release.mjs bump` sets the version in both manifests, and `release.mjs check` fails if they differ.

## Submitting

You need a paid Claude plan, and your GitHub account connected on claude.ai with push access to this repository.

1. Open [claude.ai/directory/manage](https://claude.ai/directory/manage), select **Submit new**, then **Plugin bundle**.
2. **Source:**
   - **Repository:** `10xDigimpact/atelier-harness`
   - **Plugin path:** `plugin`
   - **Branch or tag:** `v1`. The directory then follows the major tag that the `release` workflow moves on each release.
   - Select **Validate**, fix anything marked **Blocking**, and **Re-validate**.
3. **Listing details:** check them. They come from `plugin/.claude-plugin/plugin.json` and `plugin/README.md`. To change them, edit the root manifest or the README text in `scripts/build-directory-edition.mjs`, then rebuild.
4. **Data handling:** draft answers below.
5. **Compliance:** use a contact email Anthropic can reach, and tick the four acknowledgements.
6. **Review and submit:** leave auto-publish off for the first version, then select **Submit for review**.

The first icon saved or submitted becomes the listing's permanent icon. It's `plugin/.claude-plugin/icon.png`, the cream square from `brand/`.

### Data handling: draft answers (directory edition)

Check these before submitting. They describe the edition as of v1.1.

| Question | Answer |
| --- | --- |
| Does it read or store personal data? | No. The edition is instructions and reference text. It collects and stores nothing. |
| Does it send data to services other than its declared connectors? | No. It has no connectors and no code. Skills may ask Claude to read or change files in the user's project, with the user's own permissions. |
| How long does it keep data? | It keeps no data. |
| Intended for people under 18? | No. |

## After it's listed

- Each new release that moves `v1` is scanned again. Without the push webhook, the directory checks about every 6 hours; **Check for new commits** on the plugin's page checks straight away.
- A version that's held or fails keeps the last published version live.
- Refer to Atelier as "available in the Claude plugin directory", never as an Anthropic or official Anthropic product. Every listing follows the [Anthropic Software Directory Terms](https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms) and [Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy).

## For Team and Enterprise organisations

Owners can add this repository as an organisation marketplace under Organization settings → Plugins. That gives members the full plugin, scripts and hook included. They can then make Atelier available, or required, for members.
