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
- Log in through the UI in the first chapter, or use a seeded test account. Never put real passwords in a storyboard.
- Keep it to one feature. Two features, two storyboards.
