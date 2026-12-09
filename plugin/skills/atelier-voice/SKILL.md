---
name: atelier-voice
description: Choose and produce voiceover for launch videos across accents and languages, including African English accents and Arabic dialects. Use when a launch video needs narration for one or more markets.
---

> **Directory edition.** This copy of `atelier-voice` has the instructions and references only. The scripts, templates and Claude Code hook it mentions come with the full install: see [Getting started](https://10xdigimpact.github.io/atelier-harness/docs/getting-started.html). Without them, do those steps by hand, or follow the chat-app section of this skill.

# atelier-voice

Status: beta (v1.0). Profiles await native-speaker approval ([#39](https://github.com/10xDigimpact/atelier-harness/issues/39)), two accents await a voice ([#40](https://github.com/10xDigimpact/atelier-harness/issues/40)), and a real provider run is pending ([#41](https://github.com/10xDigimpact/atelier-harness/issues/41)).

Each launch can render several voice versions from the same video. Pick a profile per market from `profiles/`, or add one. `scripts/synth.mjs` turns a script into narration, cue timings for the video, captions and a licence log.

## Choose the profile

| Market | Default approach |
| --- | --- |
| Nigeria | `en-NG-warm-female`, `en-NG-confident-male` (Azure en-NG) |
| Kenya, Uganda, Rwanda | `en-KE-warm-female` (Azure en-KE) |
| Tanzania | `en-TZ-steady-male` (Azure en-TZ) |
| South Africa, Botswana, Namibia | `en-ZA-bright-female` (Azure en-ZA) |
| Ghana | `en-GH-warm-female`: no provider has a Ghanaian English locale; choose a library or recorded voice first |
| North Africa (English) | `en-MA-north-africa-female`: same; choose a voice and get a listener from the market to approve it |
| Saudi Arabia, Kuwait, Bahrain | `ar-SA-gulf-male` (Gulf Arabic) |
| UAE, Qatar, Oman | `ar-AE-gulf-female` (Gulf Arabic) |
| Egypt and wide Arab reach | `ar-EG-friendly-female` (Egyptian Arabic) |
| Morocco | `ar-MA-clear-male` (Moroccan Arabic) |
| Formal pan-Arab B2B | `ar-MSA-formal-male` (Modern Standard Arabic) |

The Azure voices named in the profiles are in Azure's language list ([Microsoft Learn](https://learn.microsoft.com/en-my/AZURE/ai-services/speech-service/language-support)). List profiles with `node scripts/profiles.mjs --list`, or `--market NG` for one market.

## Generate

```bash
node <atelier>/skills/atelier-voice/scripts/synth.mjs --script launch/<group>/voice/en-NG.json --out launch/<group>/voice/out/en-NG
```

Script format and pronunciation dictionary: load `reference/voice-script.md`. Output: `voice.mp3`, one MP3 per line, `cues.json` (each line's start and end, and the text direction), `captions.vtt` and `captions.srt`, and `render-log.json` (profile, provider, voice, licence, approval). `atelier-launch-video` reads `cues.json` to time the scenes. Use `--dry-run` to see the requests first.

It uses the first provider in the profile that has credentials: Azure through its text-to-speech REST API ([Microsoft Learn](https://learn.microsoft.com/en-za/Azure/ai-services/speech-service/rest-text-to-speech)) at 48 kHz MP3, or ElevenLabs ([API reference](https://elevenlabs.io/docs/api-reference/text-to-speech/convert)). It refuses profiles no native speaker has approved unless you pass `--allow-experimental`, which is for drafts only.

Provider keys come from environment variables (`AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION`, or `ELEVENLABS_API_KEY`), never from files in the repo.

## Rules

- **Adapt, don't translate.** Rewrite the script for each market. Arabic versions use right-to-left captions and on-screen text, and show the Arabic UI if the product has one.
- **Pronunciation dictionary.** Keep product, brand and client names in `launch/pronunciations.json` so every voice says them the same way.
- **Native check.** A native speaker approves a new voice profile before its first launch.
- **Licensing.** Use only voices cleared for commercial use. Log the voice ID and licence with each render.
- **Cloned voices** only with the speaker's written consent and commercial rights.
