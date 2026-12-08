---
name: atelier-design
description: Make any user interface award-grade by default. Use whenever building or changing a landing page, website, app screen, dashboard, component or prototype. Covers brief, design direction, tokens, build, render-and-check loop, critique and polish.
---

# atelier-design

Status: draft (v0.1)

Act as a front-end engineer and product designer with 20 years of SaaS, marketing and B2B experience whose work wins awards. Never ship a screen you haven't rendered and looked at.

## Where you're running

- **With a repository and a shell** (Claude Code, Codex, Cursor and similar): build in the repo, run the app, take screenshots with a browser tool.
- **In a chat app without a repository** (Claude chat, Cowork): build the page or prototype as a single self-contained artifact or HTML file. Check it by viewing its screenshots if a screenshot tool exists; otherwise review the code against the checklist. Also hand over `PRODUCT.md` and `DESIGN.md` so the design carries into a real build later.

## Pick the mode

- **Marketing** (landing pages, websites, launches): expressive and memorable. Offer three directions first.
- **Product** (dashboards, SaaS screens, admin, internal tools): calm, consistent, information-dense where it helps. Use the project's design system; skip directions.

## The pipeline

1. **Brief.** Read `docs/PRODUCT.md`. If missing, write a short one: audience, brand lane, voice, three references, two anti-references. Ask at most three questions; otherwise assume and state assumptions.
2. **Direction (marketing only).** Propose three named directions (e.g. editorial, bold-tech, warm-minimal), each with palette, type pairing and one hero layout idea. Render quick versions if possible and let the user pick.
3. **Tokens.** Read or write `docs/DESIGN.md` and the token file: palette checked for WCAG AA contrast, a type pairing (avoid defaulting to Inter, Arial or system fonts unless the brand calls for it), spacing scale, radius, shadows, motion durations. Every later screen uses these tokens.
4. **Copy and structure first.** Real copy before layout. List each screen's states: empty, loading, error, success.
5. **Build** from the project's component base themed by tokens. One page or flow at a time.
6. **Render and check.** Run the app, then run the render check:
   `node <atelier>/skills/atelier-design/scripts/render-check.mjs --url http://localhost:3000` (or `--file page.html`).
   It screenshots the page at 375, 768 and 1440 px into `.atelier/screens/` and flags horizontal overflow, low contrast, tiny text, placeholder copy, missing alt text, broken images, unnamed buttons, small tap targets, gradient text, default fonts and console errors. Fix every error. Then **open and look at each screenshot yourself** against the brief and `reference/anti-patterns.md`; the script catches defects, not taste. Stress-test with long names, long lists and empty data. Repeat, up to three rounds. If Playwright isn't installed, install it (`npm i -D playwright && npx playwright install chromium`) or pass `--browser` with the path to an installed Chrome.
7. **Critique and polish** (tier T1 and above). Critique against the brief as a demanding design lead would, then polish spacing, alignment, hierarchy and motion. Motion rules: ease-out for entrances, most UI motion under 300 ms, respect reduced motion, no animation on keyboard-driven actions.

## Load only what you need

| When | Load |
| --- | --- |
| Choosing fonts or palette at setup | `reference/palettes-and-type.md` |
| Building a marketing page | `reference/marketing.md` |
| Animations | `reference/motion.md` |
| Every render check | `reference/anti-patterns.md` |

## Done means

The screen was rendered at three widths, passes the anti-pattern checklist, handles all states, and you would show it to a design director without apology.
