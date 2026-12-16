# Abuse cases

Load this when the plan needs `abuse` rows (T3 always; T2 when the change touches who can see or do what, stored data, or anything sent to another system). An abuse case is someone trying to get what they shouldn't: another user's data, a higher role, a way into the server. Each becomes a test that tries it and expects to be refused.

## Ground rules

- Test only the project's own app, running locally or on a preview or staging deployment. **Never production**, never a third party's system.
- Use the project's test accounts and sample data. Two accounts (a normal user and an admin, or two users in different teams) cover most cases.
- Test through the API as well as the UI. A button hidden from a role proves nothing if the request still works.
- A test that finds a hole is a bug report: fix it in this PR or open an issue marked security, and say which in the PR. Don't describe the hole in public detail before it's fixed.

## By OWASP Top 10:2025 category

The categories follow the [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/). OWASP calls it an awareness document, not a testing checklist, so the rows below are the parts a test can check. The rest is covered by reviews and CI checks.

| Category | Try this | Expect |
| --- | --- | --- |
| **A01 Broken Access Control** | Signed out, call every endpoint the feature adds. Signed in as user B, read, change and delete user A's record by changing the ID in the URL or body. As a member, call admin-only actions. Send a URL the server will fetch (a webhook, an image by URL) pointing at `http://localhost`, `169.254.169.254` or an internal host. | 401 or 403 (or 404 if existence is secret), nothing changed. Internal addresses refused. |
| **A02 Security Misconfiguration** | Trigger an error and read the response. Request `/.env`, `/.git/config` and debug routes. Check response headers on the changed pages. | No stack traces, file paths or versions in errors; those files not served; the project's agreed headers present (for example `Content-Security-Policy`). |
| **A03 Software Supply Chain Failures** | Not a test. Check that new dependencies are pinned in the lockfile and come from the expected registry, and run the project's audit command in CI. | Lockfile updated with the change; no new known-vulnerable package. |
| **A04 Cryptographic Failures** | Read the API responses and pages for secrets. Check how passwords and tokens are stored, where a test can reach the store. | No password hashes, tokens or keys in responses or the page; cookies for sessions are `Secure` and `HttpOnly`. |
| **A05 Injection** | In every new text field and query parameter, send `'; --`, `" OR "1"="1`, `<script>alert(1)</script>`, `"><img src=x onerror=alert(1)>`, `{{7*7}}` and `../../etc/passwd`. Then view the saved value where other users see it. | Stored and shown as plain text; the query still works; no script runs (listen for `dialog` events in Playwright); no file outside the app read. |
| **A06 Insecure Design** | Mostly a review question. Test the business rules that stop abuse: redeem a one-time code twice, apply two discounts that shouldn't stack, skip a step by calling the last endpoint directly, send a negative quantity. | Each refused with a clear message. |
| **A07 Authentication Failures** | Try ten wrong passwords in a row; ask for twenty password resets. Reuse a token after logout and after a password change. Use a reset link twice and after it expires. | Rate limited or locked; old tokens refused; links work once and expire. |
| **A08 Software or Data Integrity Failures** | Send fields the form doesn't have (`"role": "admin"`, `"price": 0`, `"ownerId": "<B>"`). Change a value the client shouldn't control, such as a total or a signed cookie. | Extra fields ignored or refused; the server recomputes what it owns. |
| **A09 Security Logging & Alerting Failures** | Where the project has a test hook for logs, check that refused logins and access-denied events are logged, without passwords or tokens in the log line. | Logged, with no secrets. |
| **A10 Mishandling of Exceptional Conditions** | Send malformed JSON, a huge body, a wrong content type, a missing required field, and a request the database will reject. Make a downstream service fail (mock it). | A clean 4xx or 5xx with a safe message; no partial write; the app doesn't fail open (a failed permission check refuses). |

## Example: someone else's record

```js
import { test, expect } from '@playwright/test';

// Two signed-in sessions from the project's test accounts (stored with Playwright's storageState).
test.describe('Q6 invites belong to their team', () => {
  test('a member of another team cannot read or cancel an invite', async ({ playwright, baseURL }) => {
    const owner = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/team-a-admin.json' });
    const other = await playwright.request.newContext({ baseURL, storageState: 'tests/.auth/team-b-admin.json' });

    const created = await owner.post('/api/invites', { data: { email: 'ada@example.com' } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();

    expect([403, 404]).toContain((await other.get(`/api/invites/${id}`)).status());
    expect([403, 404]).toContain((await other.delete(`/api/invites/${id}`)).status());
    expect((await owner.get(`/api/invites/${id}`)).status()).toBe(200); // still there
  });
});
```

## Example: script in a text field

```js
import { test, expect } from '@playwright/test';

test('Q7 a team name is shown as text, never run', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', d => { dialogs++; d.dismiss(); });
  await page.goto('/settings/team');
  await page.getByLabel('Team name').fill('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.goto('/dashboard');
  await expect(page.getByText('<img src=x onerror=alert(1)>')).toBeVisible();
  expect(dialogs).toBe(0);
});
```

## Deeper scans (T3, optional)

For a T3 change, the user may also want an automated attacker run against a staging deployment, with their permission:

- [Strix](https://github.com/usestrix/strix) (Apache 2.0): AI agents that test a running app and confirm findings with a working proof of concept.
- [Shannon](https://github.com/KeygraphHQ/shannon) (AGPL-3.0): reads the source, then attacks the running app and reports only what it could prove.
- [claude-code-security-review](https://github.com/anthropics/claude-code-security-review): reviews a pull request's diff for vulnerabilities. Its README says it is not hardened against prompt injection, so run it only on trusted pull requests.

These need their own setup and model keys, and they attack live systems. Suggest them; don't install or run them without the user saying so.
