# Rules for the tests

Load this before writing tests. They follow Playwright's [best practices](https://playwright.dev/docs/best-practices); where the project already has its own conventions, those win.

## Find elements the way users do

- Prefer `getByRole` with the accessible name, then `getByLabel`, `getByText`, `getByTestId`. Playwright recommends user-facing attributes and explicit contracts over CSS and XPath, which break when the DOM changes.
- Narrow with chaining and `filter` (`page.getByRole('row').filter({ hasText: 'ada@example.com' })`), not with long selectors.
- If an element can't be found by role and name, that is often an accessibility bug. Say so in the PR rather than reaching for a CSS class.

## Wait on the page, not the clock

- Use web-first assertions: `await expect(locator).toBeVisible()`, `toHaveText`, `toHaveURL`. Playwright retries them until the condition holds.
- Never `expect(await locator.isVisible()).toBe(true)`: it checks once and doesn't wait.
- No fixed sleeps (`waitForTimeout`). Wait for the thing you need: a response, a URL, a visible message.

## Keep tests independent

- Each test sets up its own data and can run alone and in any order. Use factories or API calls for setup, not earlier tests.
- Don't test what you don't control. Mock third-party services with `page.route`, and test that your app sends the right request.
- Sample data looks real but isn't: `ada@example.com`, "Ledgerly Ltd". Read passwords and tokens from the environment.

## Assert what matters

- One behaviour per test, named after the scenario: `test('Q5 refuses a second invite to the same email', …)`.
- Assert the outcome a user would notice (the message, the row, the status code), not implementation details.
- Use `expect.soft` when one test checks several independent things on one screen, so a run reports them all.

## Make them easy to run and debug

- Mark core flows and fixed bugs `@regression` in the title so CI can run just those on every PR, with Playwright's `--grep @regression` option.
- In CI, keep traces on failure (`trace: 'on-first-retry'`); Playwright recommends the trace viewer over videos and screenshots for debugging.
- Lint for missing `await`s with `@typescript-eslint/no-floating-promises` where the project uses TypeScript.

## Playwright's own agents

Playwright 1.56 added three agents: a planner, a generator and a healer ([Test Agents](https://playwright.dev/docs/test-agents)). Playwright's `init-agents` command sets them up for Claude Code; see that page for how. They work well with this skill: the plan here can feed the generator, and the healer can repair locators. Hold them to the rules in "Fixing broken tests" in SKILL.md: locators and waits may change, assertions may not.
