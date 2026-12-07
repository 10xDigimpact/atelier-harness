---
name: atelier-voice
description: Choose and produce voiceover for launch videos across accents and languages, including African English accents and Arabic dialects. Use when a launch video needs narration for one or more markets.
---

# atelier-voice

Status: draft (v0.5)

Each launch can render several voice versions from the same video. Pick a profile per market from `profiles/`, or add one.

## Choose the profile

| Market | Default approach |
| --- | --- |
| Nigeria | Nigerian English voice (Azure en-NG, ElevenLabs library, or Spitch) |
| Kenya, Tanzania | East African English (Azure en-KE or en-TZ) |
| South Africa | South African English (Azure en-ZA) |
| Ghana | Ghanaian English from a voice library; test before first use |
| North Africa (English) | Designed or library voice; native listener must approve |
| Saudi Arabia, UAE, Qatar | Gulf Arabic |
| Egypt and wide Arab reach | Egyptian Arabic |
| Formal pan-Arab B2B | Modern Standard Arabic |

Provider keys come from environment variables, never from files in the repo.

## Rules

- **Adapt, don't translate.** Rewrite the script for each market. Arabic versions use right-to-left captions and on-screen text, and show the Arabic UI if the product has one.
- **Pronunciation dictionary.** Keep product, brand and client names in `launch/pronunciations.json` so every voice says them the same way.
- **Native check.** A native speaker approves a new voice profile before its first launch.
- **Licensing.** Use only voices cleared for commercial use. Log the voice ID and licence with each render.
- **Cloned voices** only with the speaker's written consent and commercial rights.
