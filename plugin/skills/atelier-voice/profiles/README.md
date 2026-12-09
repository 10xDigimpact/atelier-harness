# Voice profiles

One YAML file per profile. Contributions welcome: a new accent or language is a great first PR.

```yaml
id: en-NG-warm-female          # language-region-style-gender
language: en
accent: Nigerian English
markets: [NG]
tone: warm, confident
gender: female
providers:                     # in order of preference; the first with credentials is used
  - provider: azure
    voice: en-NG-EzinneNeural
  - provider: elevenlabs
    voice: <voice-id-from-library>
    model: eleven_multilingual_v2   # optional
approved_by: <native speaker's name or handle>
approved_on: YYYY-MM-DD
licence: commercial use cleared by provider terms
notes: Pronounces "Atelier" as at-uh-LYAY
```

Profiles without `approved_by` are **experimental**: `synth.mjs` uses them only with `--allow-experimental`, for drafts. A profile whose market has no provider voice yet sets `status: needs-voice` and leaves `voice` empty; it can't be rendered until a voice is chosen.

To approve a profile, a native speaker from the market listens to a draft of a real script (including the brand names in `launch/pronunciations.json`) and you fill in `approved_by` and `approved_on`. Check with `node ../scripts/profiles.mjs`.

**Adding a profile** is a good first contribution: copy one, change the fields, name the file after the `id`, and run the validator.
