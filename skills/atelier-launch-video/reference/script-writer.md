# Writing the launch script

Load this for step 2 of the launch video. The script is written, checked and approved before any footage is recorded or rendered, because every later step is timed from it.

## Inputs

- The launch brief from step 1: the customer, the pain, one message, one call to action, the markets.
- `docs/PRODUCT.md`, the feature group's specs or tickets, and any real data the team has agreed to share (customers, numbers, quotes).
- `reference/launch-library.md`: what worked in recent launch videos.

## Steps

1. **List what you may claim.** Before writing a line, list every fact the video could state, each with where it comes from: a file and a short quote from it. Only facts on this list go in the script. No invented numbers, customers, comparisons or features. If the strongest claim has no source, ask the user for one or leave it out.
2. **Pick the format** from the library's table (most B2B SaaS launches: demo plus graphics, 60 to 90 seconds). Say why in one line.
3. **Write three hooks** of three seconds each: one that states the outcome, one that names the pain, and one that shows the product doing something surprising. Pick one and say why; keep the others in the script for the user to choose from.
4. **Write the scenes.** Hook, then the problem in the viewer's words, the product as the answer, a short demo of the one path that proves the message, proof on screen, and the call to action. Each scene has its spoken line, its on-screen text, what we see, and the claims it uses.
5. **Use the product's own words.** Feature names, button labels and terms exactly as they appear in the product and `docs/PRODUCT.md`. Say what the customer can now do, not what the feature is.
6. **Adapt for each market.** One script per market in `script/<market>.md`. Rewrite, don't translate: local examples, currency and idiom, and the market's voice profile from `atelier-voice`. Arabic scripts read right to left on screen.
7. **Check it:**

   ```bash
   node <atelier>/skills/atelier-launch-video/scripts/script-check.mjs launch/<group>/script/<market>.md --root .
   ```

   It fails a script whose claims have no source, whose source doesn't contain the quoted words, which states a number or a "best", "fastest" or "first" without a claim, which runs longer than its length when spoken, or which has no on-screen text for its hook or no call to action at the end. Fix every error, and read the warnings.
8. **Ask for approval.** Show the user the script, the hook you picked and the other two. With the default setting, **stop until they approve.** Then set `Status: approved`, `Approved by:` their name and `Approved on:` the date. Rendering refuses a market whose script isn't approved.

   If the project sets `"launchScript": "auto"` in `.atelier/config.json`, show the script and carry on. The render log records that the video was made from an unapproved draft. Switch modes with `script-check.mjs setting auto` or `setting approve`.

## Format

`launch/<group>/script/en-NG.md`:

```markdown
# Launch script: month-end-close

Status: draft
Market: en-NG
Product: Ledgerly
Length: 60
Words per minute: 150
Format: demo plus graphics
CTA: Start free at ledgerly.com
Approved by:
Approved on:

## Hooks

1. Outcome: "Close your books in a day, not a week." (picked: it is the brief's one message)
2. Pain: "Month-end shouldn't take a week and a weekend."
3. Surprise: the bank feed reconciling 214 transactions as we watch.

## Scenes

| # | Time | Spoken | On screen | Visual | Claims |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00 | Close your books in a day, not a week. | Close your books in a day | The close checklist ticking itself off | C1 |
| 2 | 0:04 | Month-end means chasing bank lines and spreadsheets. | Still reconciling by hand? | A spreadsheet with highlighted rows | C2 |
| 3 | 0:10 | Ledgerly matches your Paystack and bank transactions every morning. | Reconciles itself, every morning | Bank feed matching in the product | C3 |
| 4 | 0:24 | When it's done, you close the month in one click. | One-click close | The Close month button, then the report | C4 |
| 5 | 0:40 | Start free at ledgerly dot com. | Start free at ledgerly.com | Logo and URL | |

## Claims

| ID | Claim | Source |
| --- | --- | --- |
| C1 | Teams close their books in a day | docs/PRODUCT.md "close your books in a day" |
| C2 | Month-end is manual reconciliation today | docs/PRODUCT.md "reconcile by hand" |
| C3 | Paystack and bank feeds reconcile every morning | docs/specs/bank-feeds.md "every morning" |
| C4 | Closing the month is one click | docs/specs/close.md "one click" |
```

**Header.** `Status` is `draft` or `approved`. `Length` is the target in seconds. `Words per minute` is the voice's pace (150 is the usual working figure for English voice-over; set the market's own rate after a test read). `CTA` must appear in the last scene.

**Scenes.** `Time` is when the scene starts (m:ss), in order, from 0:00. `Claims` lists the claim IDs the scene relies on.

**Claims.** `Source` is a path from the project root, then the words from that file in double quotes. The check opens the file and looks for those words, ignoring case.

## Good scripts

- The first scene works muted: the on-screen text alone carries the hook.
- Every spoken line is a sentence a person would say. Read it aloud.
- One idea per scene. If a scene needs "and", split it.
- No "revolutionary", "seamless", "game-changing" or "powerful". Show the thing instead.
- Proof beats adjectives: a real number, a price, an unedited take.
