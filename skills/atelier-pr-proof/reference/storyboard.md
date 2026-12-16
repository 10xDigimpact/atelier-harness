# Storyboard format

Load this when writing a storyboard for `scripts/record.mjs`.

A storyboard is a JSON file, usually `.atelier/storyboards/<feature>.json`. It describes what a reviewer should see, in the order a user would do it.

```json
{
  "name": "trial-signup",
  "url": "http://localhost:4173",
  "viewport": { "width": 1280, "height": 800 },
  "pace": 600,
  "chapters": [
    { "title": "Open the landing page", "steps": [
      { "goto": "/" },
      { "expect": { "role": "heading", "name": "Close your books in a day, not a week." } }
    ] },
    { "title": "Start a trial", "steps": [
      { "click": { "role": "button", "name": "Start free trial" } },
      { "fill": [ { "label": "Work email" }, "ada@example.com" ] },
      { "select": [ { "label": "Team size" }, "11-50" ] }
    ] },
    { "title": "Create the account", "steps": [
      { "click": { "role": "button", "name": "Create account" } },
      { "expect": { "text": "Welcome to Ledgerly, ada@example.com" } }
    ] }
  ]
}
```

## Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `name` | yes | kebab-case; also the output folder name |
| `chapters` | yes | each has a `title` (shown on screen while it plays) and `steps` |
| `url` | no | base URL; `--url` on the command line overrides it |
| `viewport` | no | recording size, default 1280×800 |
| `pace` | no | pause after each step in ms, default 600 (max 3000) so viewers can follow |
| `colorScheme`, `locale` | no | default `light`, `en-US`; set `ar-SA` and so on for right-to-left checks |
| `ignoreErrors` | no | regular expressions for known console noise from third-party scripts. Use sparingly and say why in the PR |
| `redact` | no | what to mask in the video and screenshots; see Redaction below |
| `redactKeys` | no | default `true`: mask any text shaped like a credential. Set `false` only if it hides something that is not a secret, and say why in the PR |

## Steps

Each step is an object with one of these keys:

| Step | Example | Does |
| --- | --- | --- |
| `goto` | `{ "goto": "/pricing" }` | open a path (relative to the base URL) or a full URL |
| `click` | `{ "click": { "role": "button", "name": "Save" } }` | highlight, then click |
| `fill` | `{ "fill": [ { "label": "Email" }, "ada@example.com" ] }` | type into a field, visibly |
| `select` | `{ "select": [ { "label": "Plan" }, "pro" ] }` | choose an option by value |
| `check` | `{ "check": { "label": "I agree" } }` | tick a checkbox |
| `press` | `{ "press": "Enter" }` | press a key |
| `hover` | `{ "hover": { "text": "Help" } }` | hover |
| `scroll` | `{ "scroll": 600 }` or `{ "scroll": { "text": "FAQ" } }` | scroll by pixels or to an element |
| `waitFor` | `{ "waitFor": { "text": "Saved" } }` | wait until visible |
| `expect` | `{ "expect": { "text": "Saved" } }` | fail the proof unless visible within 10 s |
| `expectUrl` | `{ "expectUrl": "/dashboard" }` | fail unless the URL contains this |
| `wait` | `{ "wait": 800 }` | pause, max 10 s |

## Redaction

Anything a reviewer must not see is painted over with a solid block, in every frame of the video and in every screenshot. Masks follow the page as it changes: text that appears after a click is covered in the same frame it appears in. Masked text still counts as visible to `expect`, so the story's checks keep working.

```json
"redact": [
  { "text": "Grace Hopper" },
  { "testId": "api-key" },
  { "label": "IBAN" },
  { "pattern": "\\b\\d{4}-\\d{4}-\\d{4}-\\d{4}\\b" },
  "#billing-address"
]
```

| Mask | Covers |
| --- | --- |
| `{ "text": "…" }` | the element holding that text; add `"exact": true` to match the whole text only |
| `{ "pattern": "…" }` | the element holding text that matches the regular expression |
| `{ "label": "…" }` | the form field with that label, or any element with that `aria-label` |
| `{ "testId": "…" }`, `{ "placeholder": "…" }` | elements by test id or placeholder |
| a string | elements matching a CSS selector |

Masks can't find elements by role. They don't reach inside shadow DOM or a cross-origin iframe; mask the host element or the iframe itself with a selector.

**Built in.** Text shaped like a credential is masked even without a rule: Stripe, GitHub, Slack, AWS, Google, OpenAI and Anthropic keys, JSON Web Tokens and private keys, following [GitHub's secret scanning patterns](https://docs.github.com/en/code-security/secret-scanning/introduction/supported-secret-scanning-patterns).

**Secret inputs.** Add `"secret": true` to a `fill` step to mask the field before the first character goes in. For a password or token, keep the value out of the storyboard altogether and read it from the environment, which also masks the field:

```json
{ "fill": [ { "label": "Password" }, { "env": "DEMO_PASSWORD" } ] }
```

The recorder stops before it starts if the variable is not set. It also refuses a storyboard that contains a credential-shaped value anywhere, because storyboards are committed.

`proof.md` says how many elements were masked, so a reviewer knows the gaps are deliberate.

## Finding elements

Prefer what a user sees, so the story survives refactors:

1. `{ "role": "button", "name": "Save" }` (accessible role and name)
2. `{ "label": "Email" }` (form fields)
3. `{ "text": "Welcome back" }`
4. `{ "testId": "plan-card" }`, `{ "placeholder": "Search" }`
5. A CSS or Playwright selector string, e.g. `"#email"`, only when nothing above works

If an element can't be found by role and name, that is often an accessibility bug worth fixing in the code.

## Good storyboards

- End every chapter that changes something with an `expect`, so the proof fails if the feature doesn't work.
- Show the happy path first. Add an error state (bad input, empty state) as its own chapter when the change touches it.
- Use sample data that looks real but is not: `ada@example.com`, "Ledgerly Ltd". Never real customer data or secrets.
- Log in through the UI in the first chapter, or use a seeded test account. Read its password with `{ "env": "NAME" }`; never write one into a storyboard.
- Before recording, list what could appear on screen that a reviewer shouldn't see (names, emails, account numbers, addresses, keys), and add a `redact` rule for each. Check the screenshots after.
- Keep it to one feature. Two features, two storyboards.
