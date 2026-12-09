# Voice script format

Load this when writing narration for `scripts/synth.mjs`. One file per market, usually `launch/<feature-group>/voice/<profile-or-market>.json`.

```json
{
  "profile": "en-NG-warm-female",
  "pauseMs": 350,
  "lines": [
    { "id": "hook", "text": "Month-end shouldn't take a week and a weekend." },
    { "id": "answer", "text": "Ledgerly closes your books in a day.", "pauseAfterMs": 700 },
    { "id": "cta", "text": "Start your free trial at ledgerly dot com." }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `profile` | an id from `profiles/` |
| `pauseMs` | silence after each line, default 350 ms |
| `lines[].id` | kebab-case; the launch video uses it to place the line on screen |
| `lines[].text` | what is said, written for the ear: short sentences, numbers and URLs spelled the way they should be read |
| `lines[].pauseAfterMs` | longer or shorter pause after this line, e.g. before the call to action |

## Pronunciations

`launch/pronunciations.json` holds product, brand and client names, shared by every market:

```json
{
  "Atelier": { "alias": "at-uh-lyay" },
  "Paystack": { "alias": "Pay stack" },
  "Ledgerly": { "alias": "ledger lee", "ipa": "ˈlɛdʒərli" }
}
```

`alias` is spoken instead of the written word (both providers). `ipa` is used by Azure when present and is more precise. Longer terms win, so "Atelier Harness" can have its own entry next to "Atelier". Matching is whole-word and works in Arabic text too.

## Writing for each market

- **Adapt, don't translate.** Rewrite the hook and examples for the market: currencies, payment methods, business customs, names.
- **Arabic:** write the dialect the profile names (Gulf, Egyptian, Moroccan) or fully vowelled Modern Standard Arabic for the MSA profile. Keep brand names in Latin script if that is how the product shows them on screen, and add them to the pronunciation dictionary.
- **Lines of 5 to 20 words** read best and caption well (captions split at 42 characters).
- Read the script aloud once before rendering; anything you stumble on, the voice will too.
