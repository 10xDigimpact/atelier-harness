# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue. Use GitHub's private vulnerability reporting (Security tab → "Report a vulnerability") or email **security@digimpact.tech**.

We aim to acknowledge reports within 3 working days and to ship a fix or mitigation within 30 days, crediting you unless you ask otherwise.

## Scope

Atelier runs inside coding agents that can execute commands, so we treat these as security issues:

- A skill, hook or script that could run unintended commands, leak secrets or exfiltrate code.
- CI workflows that expose tokens to untrusted pull requests.
- Instructions that could make an agent bypass a project's own safeguards.

## Supported versions

The latest minor release receives security fixes.
