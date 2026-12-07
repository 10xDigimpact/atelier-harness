# Anti-patterns checklist

Check every rendered screen. Each item is a common sign of generic AI-made UI. Contributions welcome: add a rule with a before/after example.

## Layout
- [ ] Cards nested inside cards
- [ ] Everything centred; no deliberate alignment or grid
- [ ] Equal visual weight on every element; no clear primary action
- [ ] Inconsistent spacing that doesn't follow the spacing scale

## Type
- [ ] Default system font or Inter used without a brand reason
- [ ] More than two type families
- [ ] Body text under 16 px on marketing pages, or lines longer than about 75 characters

## Colour
- [ ] Purple-to-blue gradient used as the default accent
- [ ] Gradient text on headings
- [ ] Grey text on coloured backgrounds that fails contrast
- [ ] Pure black (#000) text on pure white for large areas

## Content
- [ ] Placeholder copy ("Lorem ipsum", "Feature 1")
- [ ] Generic hero claim that could describe any product
- [ ] Emoji used as icons in product UI

## States
- [ ] No empty, loading or error state
- [ ] Layout breaks with long names or 100+ items

## Motion
- [ ] Animations longer than 300 ms on frequent interactions
- [ ] No reduced-motion handling
