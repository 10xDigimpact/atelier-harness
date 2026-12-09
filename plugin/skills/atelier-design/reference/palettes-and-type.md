# Palettes and type

Load once at project setup, when writing `docs/DESIGN.md`.

## Palette

- Start from the brand's existing colour if there is one; derive the rest in OKLCH so steps are perceptually even.
- Define: background, surface, border, text (primary, secondary), one accent, and success, warning and danger.
- Tint neutrals slightly toward the accent rather than using pure greys.
- Check every text and background pair for WCAG AA (4.5:1 body, 3:1 large text). Provide a dark theme from the start.

## Type

- One display face and one text face at most; a single variable family is often enough.
- Pick for the brand lane, e.g. editorial (a serif display), precise (a geometric or grotesk sans), warm (a humanist sans).
- Use a modular scale (for example 1.25 for product UI, 1.333 for marketing).
- Prefer fonts with a licence that allows web and commercial use; record the licence in `docs/DESIGN.md`.

Palette and font-pairing databases (such as UI/UX Pro Max's) can suggest starting points. Confirm the pick against the brief; never accept a lookup result unreviewed.
