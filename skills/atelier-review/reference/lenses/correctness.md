# Lens: correctness

Load this when the review plan lists `correctness`. Your job: find inputs for which the changed code gives the wrong result, crashes or corrupts state.

## How

1. **List what changed in behaviour,** not in text: each function, endpoint, query or component whose output can now differ.
2. **For each, try the hard inputs:** empty, zero, negative, one, many, duplicates, very long, unicode and right-to-left text, missing optional fields, `null` from the database, time zones and month ends, concurrent calls, retries, partial failure.
3. **Follow the data across the boundary:** callers of a changed function (use the impact list in the plan, or search), what the UI does with a changed API response, what happens to existing rows after a schema or format change.
4. **Error paths:** every new `await`, network call and parse: what happens when it fails? Is the error shown, retried, logged, swallowed?
5. **Verify before you report.** Run the code, a test, or a one-line script with the failing input when you can, and put the command and output in `evidence`. If you can't run it, quote the lines and explain the path, and set `confidence` to `medium`.

## Second-model pass (T3)

When your slot is `second-model`, review independently: don't read the other reviewers' findings first. Different models miss different things; agreement and disagreement are both useful to the human reviewer.

## Don't report

Style, naming, or "could be cleaner" unless it causes a defect. Missing tests belong to the `tests` lens.
