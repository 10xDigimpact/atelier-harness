# Voice profiles

One YAML file per profile. Contributions welcome: a new accent or language is a great first PR.

```yaml
id: en-NG-warm-female          # language-region-style-gender
language: en
accent: Nigerian English
markets: [NG]
tone: warm, confident
providers:                     # in order of preference; the first available is used
  - provider: azure
    voice: en-NG-EzinneNeural
  - provider: elevenlabs
    voice: <voice-id-from-library>
approved_by: <native speaker's name or handle>
approved_on: YYYY-MM-DD
licence: commercial use cleared by provider terms
notes: Pronounces "Atelier" as at-uh-LYAY
```

Profiles without `approved_by` are marked experimental and are not used for launches by default.
