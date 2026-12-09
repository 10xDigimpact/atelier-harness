# Listing in the Claude plugin directory

Atelier is packaged as a Claude plugin. The plugin folder is the repository root: `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.claude-plugin/icon.png`, the skills in `skills/`, and the Claude Code hook in `hooks/hooks.json`. One listing reaches Claude chat, Cowork and Claude Code.

Anthropic's guides: [Submit your plugin](https://claude.com/docs/plugins/submit), [Plugin pre-submission checklist](https://claude.com/docs/plugins/pre-submission-checklist), [Publish to the directory](https://claude.com/docs/directory/publish).

## Already checked in CI

`node scripts/check-directory.mjs` runs on every pull request in the required `validate-skills` job. It checks the directory's automated rules that can be checked from the repository:

- the name and manifest fields
- a README of 40+ words and a licence
- the icon: square PNG, 512 to 2048 px, under 2 MB
- file count, sizes and types
- names valid on Windows and macOS
- `.gitattributes`
- every package launcher (`npx`, `uvx` and similar) pinned to an exact version
- `hooks/hooks.json`

`claude plugin validate .` runs in the `claude-plugin-validate` job.

## Before each submission

- [ ] CI is green on the commit you submit (`validate-skills`, `claude-plugin-validate`)
- [ ] The version in `.claude-plugin/plugin.json` matches the release tag
- [ ] Installed and tried from a fresh account: chat, Cowork and Claude Code
- [ ] The README's "What it runs, sends and fetches" section still matches the code. The security scan compares the two.

## Submitting

You need a paid Claude plan and a role that can submit, and your GitHub account connected on claude.ai with push access to this repository.

1. Open [claude.ai/directory/manage](https://claude.ai/directory/manage), select **Submit new**, then **Plugin bundle**.
2. **Source:**
   - **Repository:** `10xDigimpact/atelier-harness`
   - **Plugin path:** leave empty, because the plugin is the repository root.
   - **Branch or tag:** `v1`. The directory then follows the major tag that the `release` workflow moves on each release, so the listing updates when a release is published, not on every merge.
   - Select **Validate** and fix anything marked **Blocking**, then **Re-validate**.
3. **Listing details:** check them. They come from `plugin.json` (`displayName`, `description`) and the README. Change them in the repository, not in the form.
4. **Data handling:** draft answers below.
5. **Compliance:** use a contact email Anthropic can reach, and tick the four acknowledgements.
6. **Review and submit:** keep **GitHub push webhook**. Leave auto-publish off for the first version, then select **Submit for review**.

The first icon saved or submitted becomes the listing's permanent icon. It is `.claude-plugin/icon.png`, the cream square from `brand/`.

### Data handling: draft answers

Check these against the code before submitting. They describe v1.0.

| Question | Answer |
| --- | --- |
| Does it read or store personal data? | No. Atelier collects no personal data. Its scripts read the user's own repository and app, and write screenshots, videos and reports into that repository or the pull request. |
| Does it send data to services other than its declared connectors? | Only when the user sets it up, using the user's own keys. The voice script sends launch-script text to Azure Speech or ElevenLabs. The project CI workflow sends pull request diffs to the AI review provider whose key the user adds (Anthropic, OpenAI, Cursor or Google). Proof and review comments go to GitHub through the user's `gh` login. There is no Atelier server and no telemetry. |
| How long does it keep data? | It keeps nothing itself. Files it writes stay in the user's repository until the user deletes them. |
| Intended for people under 18? | No. |

## After it's listed

- Each new release that moves `v1` is scanned again. With the webhook it's picked up straight away; otherwise it waits for the scheduled check, or for **Check for new commits** on the plugin's page.
- A version that's held or fails keeps the last published version live.
- Refer to Atelier as "available in the Claude plugin directory", never as an Anthropic or official Anthropic product. Every listing follows the [Anthropic Software Directory Terms](https://support.claude.com/en/articles/13145338-anthropic-software-directory-terms) and [Policy](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy).

## For Team and Enterprise organisations

Owners can add this repository as an organisation marketplace under Organization settings → Plugins, then make Atelier available, or required, for members.
