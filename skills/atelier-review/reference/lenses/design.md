# Lens: design

Load this when the review plan lists `design` (UI files changed). Judge what the user will see, against `docs/DESIGN.md` and the `atelier-design` skill's standards.

## Look, don't only read

Open the proof: the PR's video and the screenshots at 375, 768 and 1440 px (from `atelier-pr-proof`), or run the render check. Findings about what's on screen need the screenshot or frame as evidence ("final-w375.png: the price wraps under the button").

## Check

1. **Tokens.** Colours, fonts, spacing and radii come from `docs/DESIGN.md`; the static detector flags hard-coded values, so look at whether the right token was picked.
2. **Hierarchy and copy.** One clear primary action per view; headings say what the user gets; no placeholder text; errors say what to do next.
3. **States.** Empty, loading, error, long content, and the many-items case all exist and look designed.
4. **Responsive.** Nothing overflows, overlaps or becomes unreadable at 375 px; tap targets are at least 44 px.
5. **Accessibility.** Contrast at WCAG AA, visible focus, labels on controls, alt text, motion respects reduced-motion, right-to-left layout if the product ships Arabic.
6. **Consistency.** Matches existing components and patterns in the product rather than inventing new ones.

## Severity

A broken or inaccessible primary flow is a `blocker`; an off-token colour is `minor`; taste is a `nit`.
