# Launch video library

Load this before writing a launch script. It is what the best-performing SaaS and AI launch videos on X had in common, and examples worth studying.

Last reviewed: 2026-12-16. Review every three months (see "Refreshing this library" at the end).

## Where this comes from

| Source | What it covers | Caveat |
| --- | --- | --- |
| [Launch Archive, "The best product launch videos of 2026"](https://launcharchive.ai/blog/launch-video-examples) | 3,498 launches tracked on X in 2026; the top startup videos watched frame by frame (28 videos, 24 transcribed) | Startups ranked apart from frontier labs and big tech |
| [Doomers AI, "Best product launch videos of 2026"](https://doomers.ai/guides/product-launch-videos) | 3,085 AI and tech launch videos on X, by views, length, shape and account size | Published by a launch-services firm; only launches people noticed |
| [Mindcase, X launches dataset](https://mindcase.co/library/x-launches) | 77,000+ launches from 18,000+ companies, 47,000+ videos, 1 January to 5 December 2026; style read from frames and transcripts | Styles classified by a model |

All three are run by businesses that sell launch services or data, so treat them as good evidence, not proof. View counts on X include promoted views; Mindcase estimates that 57% of launch videos past 10M views look paid, from their low likes-to-views ratio. So this library leans on patterns that hold across the sources, and on likes and breakouts relative to account size, more than on raw views.

## What worked

**1. Open on the claim or the product working, not the logo.** In Launch Archive's breakdown, the first three seconds of the top videos were a claim, a question or a scene, and the brand usually appeared 5 to 10 seconds in. Founders started mid-argument and were named afterwards. Doomers' main advice is the same: one plain claim, and a video that proves it.

**2. One message, proved on screen.** The top videos put proof in the frame: a benchmark, a price, a revenue figure, or a card saying the demo is unedited. Airtable opened on its number instead of ending on it; Sunra showed its prices outright; ElevenLabs ran one uncut call so nobody could wonder what was removed.

**3. Length follows the story, and longer is fine when it earns it.** The median length was 1:06 across Doomers' sample and 1:39 in Launch Archive's top 28 (range 0:31 to 3:54). Mindcase found breakout videos (3x an account's usual views) rose with length up to about 45 seconds and held to three minutes: 34% of videos between 45 seconds and 3 minutes broke out, against 18.8% under 15 seconds. For accounts under 10,000 followers, the ten biggest launch videos had a median of 1:58 in Doomers' data. Short works for brands people already know: Cursor's 31-second video had no audio and only text cards.

**4. Show the product, with graphics that explain it.** Mindcase's "demo plus graphics" style broke out 33.3% of the time, against 25.3% for screen recording alone and 22.8% for a talking head. Higgsfield showed each feature as a control being dragged; Perplexity let a real prompt type itself. Linear and Notion let the interface carry the video with little narration ([autoae](https://autoae.online/blog/best-product-launch-videos)), which also makes the video easy to remake when the UI changes.

**5. Make it work muted.** Of the 24 top videos Launch Archive transcribed, 9 had no narration and 1 had no audio track. Platforms including Twitter autoplay video silently until the viewer taps for sound ([TechCrunch](https://techcrunch.com/2016/06/14/facebook-content-and-brand-strategies-that-win-in-a-silent-auto-play-world/)). Every spoken claim needs on-screen text or burned-in captions.

**6. Post it from a person.** Founder or team posts got 1.33x the views expected for their size, company accounts 0.90x (Mindcase). Doomers reports the same: launches that travelled furthest past their following mostly came from a founder's own account. 8 of Launch Archive's top 25 were posted from personal accounts.

**7. The first line of the post matters too.** Mindcase found posts starting "Today..." got 2.03x usual views and "Introducing..." 1.94x; a bold claim 1.23x; opening with the problem 0.87x; "New..." 0.89x. Write the post's first line with the script.

**8. Video beats no video, most of all for small accounts.** Launches with a video had 2.7x the median views of those without (Launch Archive). Accounts with 1,000 to 10,000 followers got 1,586 views per 1,000 followers with video, against 276 with images (Mindcase).

**9. Timing.** 65% of Launch Archive's launches went out Tuesday to Thursday, and half between 8 AM and noon Pacific. That is when people post, not proof it's when posts do best, but it's where the audience is.

## Patterns by format

| Format | When it fits | Examples (views on X, 2026) |
| --- | --- | --- |
| Product demo with graphics | Most B2B SaaS launches: the product is the proof | Perplexity Computer, 38.3M; Claude Design (Anthropic Labs), 65M; GPT-6 Astra (OpenAI), 140M |
| Founder's argument to camera | A strong point of view, a new category | Pine Computer, 24.3M (opens on the argument, introduces the founder after) |
| Kinetic text, no voice | Known brands; output-led products | Cursor Origin, 26.3M (0:31, no audio); Dolphin AI, 23M (states the problem as something you can count on your own screen) |
| Short film or story | Consumer AI; emotional products | Orchid, 27.2M (the product helps inside a story, never listed as features) |
| Uncut real use | Claims that sound too good | ElevenLabs Expressive Mode, 11.1M (one continuous call) |
| Made with the product | Creative and generation tools | Replit Animation, 8.6M (the post says the video was made with the product) |

Views are as reported by Launch Archive and Mindcase. Frontier-lab launches reach far past what a startup can expect from the same video, so study their structure, not their numbers.

## For B2B SaaS teams using Atelier

- Default to **demo plus graphics, 60 to 90 seconds**, with a 3-second hook that states the outcome or the pain over the product already on screen.
- **One message and one call to action.** Cut every feature that doesn't serve the message; it can have its own cut later.
- **Put a number on screen** only if the product docs or real data support it (`reference/script-writer.md` checks this).
- **Captions or on-screen text for every line.** Assume the first watch is muted.
- **Cut for each channel:** the hero at 16:9 for X and YouTube, and 1:1 and 9:16 cuts. Square and vertical were small samples in Doomers' data (97 and 68 videos), so treat their higher medians (705K and 527K against 424K horizontal) as a hint, not a rule.
- **Post from the founder's account**, with a first line that starts "Today" or "Introducing" and makes the claim.

## Refreshing this library

Every three months, or before a big launch:

1. Re-read the three sources above for the latest period, and look for a newer breakdown of the most-watched launch videos on X. Prefer sources that publish their method.
2. Update the numbers that changed, and add up to five new examples that show a pattern the table lacks. Drop examples older than two years unless they are still the clearest case of their format.
3. Write down any finding that contradicts this file, with its source, rather than quietly replacing the old one.
4. Change the "Last reviewed" date, and note what changed in the pull request.
