# launch.json

Load this when writing the scene list for the launch video template. It lives at `launch/<feature-group>/launch.json`.

```json
{
  "name": "ledgerly-fast-close",
  "language": "en",
  "fps": 30,
  "brand": {
    "name": "Ledgerly",
    "colors": { "bg": "#0f1115", "fg": "#f5f3ee", "accent": "#7aa2ff", "muted": "#a9afba" },
    "font": "Inter, \"Helvetica Neue\", Arial, sans-serif",
    "arabicFont": "\"Noto Sans Arabic\", Tahoma, sans-serif",
    "logo": "logo.svg",
    "radius": 18
  },
  "scenes": [
    { "line": "hook", "type": "title", "text": { "en": "Month-end shouldn't take a week.", "ar": "الإقفال الشهري في يوم واحد." } },
    { "line": "answer", "type": "footage", "footage": "footage/close.mp4", "callout": "One-click close", "zoom": { "scale": 1.6, "x": 0.7, "y": 0.3 } },
    { "line": "feature-feeds", "type": "feature", "title": "Bank feeds, matched", "body": "Paystack and bank transactions reconcile themselves.", "footage": "footage/feeds.mp4" },
    { "line": "cta", "type": "cta", "text": "Close your books in a day.", "url": "ledgerly.com" }
  ],
  "cuts": { "30": ["hook", "answer", "feature-feeds", "cta"], "15": ["hook", "answer", "cta"] },
  "music": { "file": "music/launch.mp3", "volume": 0.12 }
}
```

## Fields

| Field | Meaning |
| --- | --- |
| `name` | kebab-case |
| `language` | language of plain-string on-screen text, default `en` |
| `brand.colors` | `bg`, `fg`, `accent` (required) and `muted`, as hex. Take them from `docs/DESIGN.md`; check `fg` on `bg` and `bg` on `accent` for contrast |
| `brand.logo` | a file in `public/`, shown on the call to action |
| `scenes[].line` | the voice script line this scene shows; the scene lasts as long as that line in each market's voice, plus 250 ms |
| `scenes[].type` | `title` (words arrive one by one), `footage` (screen recording, optional `zoom` and `callout`), `feature` (title and body beside footage, stacked in 9:16), `cta` (logo, line, `url` button) |
| `footage` | a file in `public/`, usually a recording from `atelier-pr-proof`. `footageStartSec` skips into it |
| `zoom` | `scale` and the point to zoom into, `x` and `y` from 0 to 1; eases in and out |
| `cuts` | shorter versions by target length in seconds, listing the lines they keep in order. `prepare.mjs` warns when a cut runs over |
| `music` | optional licensed track in `public/`, mixed under the voice |

## On-screen text in several languages

`text`, `title`, `body` and `callout` can be a string (in `language`) or an object keyed by language: `{ "en": "...", "ar": "..." }`. For a market whose language has no entry, a title falls back to the spoken line and other labels are left out, with a warning; on-screen text never appears in the wrong language. A plain-string `url` shows in every language.

Captions are burned in from the spoken lines, in the market's language, for muted feeds.
