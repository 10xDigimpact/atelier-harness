# Governance

## Roles

- **Founder:** Jafar Alabi (@jafaralabi), Digimpact Technologies. Owns the repository, is code owner for every file, and has the final say.
- **Maintainers:** listed below. They review PRs, triage issues, cut releases and steward the roadmap.
- **Contributors:** anyone who opens an issue, discussion or PR.

## Maintainers

| Name | GitHub | Role |
| --- | --- | --- |
| Jafar Alabi, Digimpact Technologies | @jafaralabi | Founder, founding maintainer, code owner |

## Review policy

Every pull request needs:

1. All required checks green: skill validation and signed-off commits (DCO).
2. Approval from the code owner, @jafaralabi. His approval alone is enough to merge any PR, including core and governance files.

Maintainers review PRs and leave approvals or change requests to help the code owner decide. Automated AI reviews are advisory.

The founder can merge his own PRs without another approval. GitHub doesn't let authors approve their own pull requests, so this works through the founder's admin bypass on the `main` ruleset: the change still goes through a PR and the checks still run.

As the project grows, code ownership of specific folders can be delegated to trusted maintainers by editing `.github/CODEOWNERS`.

## Enforcement

`main` is protected by the GitHub ruleset in `.github/rulesets/main.json`: pull requests only, required status checks, code-owner review, no force pushes, linear history, and an admin bypass that only works through a pull request.

## Becoming a maintainer

1. At least five merged PRs and three months of helpful reviews or triage.
2. Nominated by a maintainer, or invited by the founder.
3. Approved by the founder.
4. The new maintainer opens a PR adding themselves to the table above.

Maintainers inactive for six months move to emeritus status and can return by request.

## Decisions

Most decisions happen in PRs. Larger changes go through an RFC in GitHub Discussions with a 7-day comment window. Where there's no consensus, the founder decides.

## Releases

Semantic versioning. A release every two weeks from `main`, with a changelog that credits every contributor. Security fixes are released as soon as they're ready.