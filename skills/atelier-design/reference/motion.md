# Motion

- Entrances: ease-out. Exits: ease-in, shorter than the entrance.
- Most UI motion: 150–300 ms. Page-level transitions: up to 500 ms.
- Animate transform and opacity, not layout properties.
- Stagger lists by 30–60 ms per item, capped at about 8 items.
- No animation on actions triggered by the keyboard, such as shortcuts or typing.
- Always honour `prefers-reduced-motion`: replace movement with a fade or nothing.
- Every animation needs a reason: guide attention, show cause and effect, or confirm an action.
