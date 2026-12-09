# Impact analysis (T3, and T2 when changing existing behaviour)

Load this before writing the plan for a T3 task. The goal is a list of everything the change can affect, so the plan, the evaluator and the reviewers check each item and nothing outside the intended change moves.

## 1. List the symbols you will change

Functions, components, classes, routes, database tables, config keys, public API fields. Write them down in the plan under **Changing**.

## 2. Find everything that depends on them

**If a code graph is available, use it first.** A code graph is a pre-built index of symbols and who calls whom, exposed to the agent as tools (usually an MCP server). It answers "who uses this?" in one call instead of many file reads. One reported test of CodeGraph on a 10,000-file codebase used 64% fewer tokens and 81% fewer tool calls than reading files ([DEV](https://dev.to/hiroki-ii-ai/codegraph-the-tool-that-cut-my-claude-code-token-usage-by-64-2gee)). Some graph tools map a diff straight to the affected symbols ([DEV](https://dev.to/deusdata/how-i-cut-my-ai-coding-agents-token-usage-by-120x-with-a-code-knowledge-graph-4a3d)). Use whichever graph tools your agent lists; tool names differ by project.

Check the graph is current before trusting it: some build a snapshot that must be rebuilt after changes.

**Without a code graph,** search for each symbol:

```bash
git grep -n "symbolName" -- ':!*.lock' ':!dist' ':!build'
```

Also search for its string forms: route paths, event names, table and column names, environment variable names, translation keys.

## 3. Write the impact list into the plan

| Affected | Where | How it will be checked |
| --- | --- | --- |
| Caller / screen / job / test | path:line | Existing test, new test, evaluator step, or manual check in the PR video |

Every row needs a check. A row without one is a risk the reviewer must accept explicitly.

## 4. Plan the files

List every file you expect to change under **Planned files** in the plan (globs allowed). The scope guard compares the final diff with this list and flags anything extra.

## 5. Re-run at the end

Before opening the PR, repeat step 2 on the final diff. If anything new appears, add it to the impact list and check it, or raise it with the reviewer.
