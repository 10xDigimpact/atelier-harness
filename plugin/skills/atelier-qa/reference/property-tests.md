# Property-based tests

Load this when the change includes a pure function: parsing, formatting, validation, pricing, sorting, date maths, encoding. An example test checks the inputs you thought of. A property-based test states something that must be true for every input, and the library generates many inputs looking for one where it isn't. When it finds one, it shrinks it to the smallest input that still fails, so the bug is easy to read ([fast-check](https://fast-check.dev/docs/introduction/getting-started/)).

Anthropic's Frontier Red Team used an agent that reads a function's types, docstrings and names, infers properties and writes Hypothesis tests, and found real bugs across popular Python packages that way ([Finding bugs across the Python ecosystem with Claude and property-based testing](https://red.anthropic.com/2026/property-based-testing)).

## Libraries

| Language | Library | Add it |
| --- | --- | --- |
| JavaScript and TypeScript | [fast-check](https://fast-check.dev/) | a dev dependency; works with any test runner |
| Python | [Hypothesis](https://hypothesis.readthedocs.io/) | a dev dependency; works with pytest |

Use the one the project already has. Adding a dependency is the user's call, so ask first and say why.

## Properties worth checking

| Property | Example |
| --- | --- |
| Round trip | `parse(format(x))` equals `x` |
| Never throws on valid input | any string through `slugify` returns a string |
| Output stays in range | a discount is between 0 and the price; a percentage between 0 and 100 |
| Same answer twice | normalising a normalised email changes nothing |
| Order doesn't matter | a cart total doesn't depend on the order items were added |
| Agrees with a simple version | a fast search returns what a plain loop over the list would |
| Invariants | sorting keeps every item and puts them in order |

Pick properties from what the function promises: its name, its types, its docs and the plan's Expected column. A property that only restates the code ("it returns what it computes") tests nothing.

## JavaScript example

```js
import * as fc from 'fast-check';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const normaliseEmail = s => s.trim().toLowerCase();

test('Q4 normalising an email twice changes nothing', () => {
  fc.assert(fc.property(fc.emailAddress(), fc.string(), (email, pad) => {
    const once = normaliseEmail(` ${email}${pad.replace(/\S/g, ' ')} `);
    assert.equal(normaliseEmail(once), once);
    assert.equal(once, once.trim());
  }));
});
```

## Python example

```python
from hypothesis import given, strategies as st

def total(items):
    return sum(round(i, 2) for i in items)

@given(st.lists(st.decimals(min_value=0, max_value=10_000, places=2)))
def test_q9_total_does_not_depend_on_order(items):
    assert total(items) == total(list(reversed(items)))
```

## When a property fails

1. Read the shrunk input the library prints. Reproduce it as an ordinary example test with that input, named after the plan's ID.
2. Decide whether the code or the property is wrong. A property can be wrong too: maybe the function was never meant to accept that input. Then narrow the generator and say so in the plan.
3. Fix the code, keep the example test as a `@regression` test, and keep the property.

Keep runs fast: the default number of runs is enough for a PR. Don't raise it to hunt for flaky failures in CI.
