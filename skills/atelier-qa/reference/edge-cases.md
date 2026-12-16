# Edge cases to look for

Load this while writing the plan. Go through each group and ask "can this happen in the changed feature?" Each yes becomes an `edge` or `negative` row. Skip groups that can't apply, but say in the plan's Not tested section why a likely one was left out.

## Input

| Look for | Example values |
| --- | --- |
| Empty and blank | `""`, a single space, only line breaks |
| Length limits | 1 character; the maximum; the maximum plus one; a very long value (10,000 characters) |
| Numbers | 0, -1, a decimal where a whole number is expected, a very large value, `1e3`, a leading zero |
| Text beyond ASCII | accents (`Zoë`), right-to-left (`مرحبا`), emoji (`👩🏽‍💻`, several code points that render as one), characters that look alike |
| Whitespace and case | leading and trailing spaces, `Ada@Example.com` against `ada@example.com` |
| Structure | a name with an apostrophe (`O'Brien`), a hyphen, one word only, or many words |
| Format | an email with `+tag`, a phone number with spaces or a country code, a date typed in another order |
| Files | an empty file, the size limit plus one byte, the wrong type with the right extension, a name with spaces or accents |

Names, addresses and dates break assumptions more often than any other input. Patrick McKenzie's [falsehoods programmers believe about names](https://www.kalzumeus.com/2010/06/17/falsehoods-programmers-believe-about-names/) is a good prompt for names.

## State

| Look for | Example |
| --- | --- |
| Double actions | submit clicked twice; the same request sent twice |
| Navigation | Back after submitting; reload mid-flow; a deep link straight to step 3 |
| Several tabs | the same record edited in two tabs; signed out in one tab |
| Sessions | the session expires mid-form; the user's role changes while signed in |
| Network | a slow response (show a loading state, don't double-submit); a failed request (keep what the user typed); offline |
| Stale data | a list showing a record someone else just deleted |
| First and empty | a new account with no data; an empty search; a list with one item |

## Time

| Look for | Example |
| --- | --- |
| Time zones | a user in Lagos (UTC+1) and one in Los Angeles; a deadline at midnight |
| Calendar edges | the last day of the month, 29 February, the turn of the year |
| Clock changes | daylight saving starts and ends, where the product's users have it |
| Durations | exactly at an expiry ("7 days" at 7 days and 1 second); a date in the past or far future |
| Formats | the user's locale for dates, numbers and currency |

Use a fixed clock in tests (Playwright's `page.clock`, or the unit test runner's fake timers), never the real date.

## Permissions

| Look for | Example |
| --- | --- |
| Signed out | every page and API call in the feature |
| Wrong role | a member doing an admin's action, in the UI and straight through the API |
| Someone else's record | change the ID in the URL or the request body |
| Hidden isn't protected | a button hidden in the UI must also be refused by the server |

Cases where someone tries to get what they shouldn't are `abuse` rows; `reference/abuse-cases.md` goes further.

## Data

| Look for | Example |
| --- | --- |
| Counts | 0, 1, exactly a page, a page plus one |
| Sorting and ties | two rows with the same name or date |
| References | a record pointing at something deleted; a deleted user's comments |
| Money | rounding to the currency's minor unit; currencies with no minor unit; totals of many small amounts |
| Imports | duplicate rows, a missing column, a header in another language |

## Pure functions

For a function with no side effects (parsing, formatting, pricing, validation, date maths), examples only test the cases you thought of. Write a property-based test instead: state what must hold for every input and let the library search for one where it doesn't. See `reference/property-tests.md`.
