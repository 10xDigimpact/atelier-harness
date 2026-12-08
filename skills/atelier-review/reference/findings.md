# Findings file format

Load this when writing a review. Each reviewer writes one JSON file, usually `.atelier/review/<lens>.json` (or `<lens>-second.json` for the second-model pass). `scripts/review-gate.mjs` reads them all.

```json
{
  "lens": "correctness",
  "slot": "standard",
  "reviewer": "the model or person who reviewed",
  "summary": "One or two sentences on the change as a whole.",
  "findings": [
    {
      "severity": "blocker",
      "confidence": "high",
      "file": "src/billing/invoice.ts",
      "line": 42,
      "title": "Total ignores the discount when quantity is 0",
      "evidence": "invoiceTotal({ qty: 0, discount: 10 }) returns 10, expected 0 (ran: node -e ...)",
      "suggestion": "Return early when qty is 0, before applying the discount."
    }
  ]
}
```

| Field | Required | Values |
| --- | --- | --- |
| `lens` | yes | `general`, `correctness`, `tests`, `standards`, `design`, `security` |
| `slot` | no | the model class from the review plan: `fast`, `standard`, `deep`, `second-model`. Needed when the plan has two slots for one lens (T3 correctness) |
| `reviewer` | no | which model or person reviewed |
| `findings` | yes | an array; empty when nothing was found. An empty array is a valid review |

Each finding:

| Field | Required | Meaning |
| --- | --- | --- |
| `severity` | yes | see below |
| `confidence` | yes | `high`: verified. `medium`: very likely, not run. `low`: a hunch worth a look |
| `title` | yes | one line, specific: what is wrong, not "consider improving" |
| `file`, `line` | when it applies | path from the repository root; line in the new version |
| `evidence` | to block | the quoted code, failing input, command and output, or rule broken. **A finding without evidence never blocks** |
| `suggestion` | no | the smallest fix |

## Severity

| Severity | Means | Examples |
| --- | --- | --- |
| `blocker` | Must not merge: users, data, money or security are harmed | wrong result on a common path, data loss, auth bypass, secret in code, migration that can't roll back |
| `major` | Should be fixed before merge; blocks at T3 | unhandled error on a realistic path, missing test for the changed behaviour, breaks a rule in AGENTS.md or RISK.md |
| `minor` | Worth fixing, fine to follow up | unclear naming that hides intent, missing edge-case test |
| `nit` | Taste; never blocks | wording, ordering |

Don't report what a linter, formatter or type checker in CI already catches.

## What blocks

The gate blocks when a finding's severity is in the plan's `blockOn` list (`blocker` for T1 and T2; `blocker` and `major` for T3), its confidence is `high` or `medium`, and it has evidence. It also blocks when a reviewer in the plan didn't write a findings file.
