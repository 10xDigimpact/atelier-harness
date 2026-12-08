# Design system: {{PRODUCT_NAME}}

The single source of visual truth. Every screen uses these values through the token file `{{TOKEN_FILE_PATH}}`. Change a value here and in the token file together.

## Mode

{{MODE}} (Marketing: expressive, memorable. Product: calm, consistent, dense where it helps.)

## Colour

All text and background pairs below pass WCAG AA (4.5:1 for body text, 3:1 for large text).

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | {{BG_LIGHT}} | {{BG_DARK}} | Page background |
| `--surface` | {{SURFACE_LIGHT}} | {{SURFACE_DARK}} | Cards, panels |
| `--border` | {{BORDER_LIGHT}} | {{BORDER_DARK}} | Dividers, inputs |
| `--text` | {{TEXT_LIGHT}} | {{TEXT_DARK}} | Body text |
| `--text-muted` | {{MUTED_LIGHT}} | {{MUTED_DARK}} | Secondary text |
| `--accent` | {{ACCENT_LIGHT}} | {{ACCENT_DARK}} | Primary actions, links |
| `--success` / `--warning` / `--danger` | {{STATUS_LIGHT}} | {{STATUS_DARK}} | Status only |

## Type

| Role | Family | Weights | Licence |
| --- | --- | --- | --- |
| Display | {{DISPLAY_FONT}} | {{DISPLAY_WEIGHTS}} | {{DISPLAY_LICENCE}} |
| Text | {{TEXT_FONT}} | {{TEXT_WEIGHTS}} | {{TEXT_LICENCE}} |

Scale ratio {{TYPE_RATIO}} from a {{BASE_SIZE}} base. Body line length 60–75 characters.

## Space, shape, depth

- **Spacing scale:** {{SPACING_SCALE}} (e.g. 4, 8, 12, 16, 24, 32, 48, 64, 96)
- **Radius:** {{RADIUS}}
- **Shadows:** {{SHADOWS}}
- **Layout grid:** {{GRID}}

## Motion

- Durations: {{MOTION_FAST}} for small UI, {{MOTION_BASE}} default, {{MOTION_SLOW}} for page transitions.
- Easing: ease-out for entrances, ease-in for exits.
- Respect `prefers-reduced-motion`.

## Components

Base: {{COMPONENT_BASE}} (e.g. shadcn/ui themed by these tokens). List any house components and where they live:

{{HOUSE_COMPONENTS}}
