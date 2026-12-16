# Lens: tests

Load this when the review plan lists `tests`. Your job: decide whether the tests would catch it if this change broke.

## Check

1. **Changed behaviour has a test.** For each behaviour the PR changes, find the test that exercises it. None → `major` (`blocker` at T3 for money, auth or data paths).
2. **The test fails without the change.** A test that passes on the old code proves nothing. If you can, revert the source change locally and run the test; put the result in `evidence`.
3. **Assertions are specific.** `expect(result).toBeTruthy()` or snapshot-only tests on logic are weak; say which value should be asserted.
4. **Edge cases from the correctness lens** (empty, zero, error path) have at least one test each where they matter.
5. **No test was weakened** to make the change pass: deleted assertions, `skip`, widened tolerances, updated snapshots without a reason in the PR.
6. **UI changes** have a storyboard with `expect` steps (`atelier-pr-proof`), or a component test.
7. **The QA report**, when there is one (`.atelier/qa/*-report.md` or the QA section of the PR description, from `atelier-qa`). Check its scenarios cover the behaviour the diff changes. A planted bug the tests missed in changed behaviour → `major` (`blocker` at T3 for money, auth or data paths); put the report's line in `evidence`. A T2 or T3 change whose report says the bite check wasn't run, or ran below the bar → `major`. A Not tested item with no reason → `minor`.

## Don't report

Coverage percentages on their own, or tests for code the PR didn't touch.
