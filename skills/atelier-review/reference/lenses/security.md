# Lens: security

Load this when the review plan lists `security`. Assume an attacker reads this diff.

## Check

1. **Authentication and authorisation.** Every new or changed endpoint, server action, query and file path checks who the caller is and that they may act on *this* record (not just any record). Look for IDs taken from the request without an ownership check.
2. **Input handling.** Untrusted input reaching SQL, shell commands, file paths, HTML, URLs for server-side fetches, redirects, or deserialisation. Parameterised queries, escaping and allow-lists in place.
3. **Secrets.** No keys, tokens or passwords in code, config, logs, error messages, client bundles or test fixtures. New secrets come from the environment.
4. **Data exposure.** API responses and logs return only the fields needed; no personal data in URLs or analytics.
5. **Dependencies and CI.** New packages are maintained and pinned; workflow changes don't expose secrets to pull requests from forks, widen token permissions, or run untrusted code with write access.
6. **Payments, webhooks and uploads.** Webhook signatures verified; amounts computed server-side; uploads type- and size-checked and stored outside the web root.

Put the exploit path in `evidence`: the request an attacker sends and what they get. Don't report theoretical issues with no path from untrusted input.
