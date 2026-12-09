# Design system: Ledgerly

The single source of visual truth. Every screen uses these values through the token file `public/styles.css`. Change a value here and in the token file together.

## Mode

Product: calm, consistent, dense where it helps.

## Colour

Recorded as found during setup. `--muted` on `--bg` does not yet pass WCAG AA (4.5:1 for body text); fixing it is a known follow-up.

| Token | Light | Use |
| --- | --- | --- |
| `--bg` | `#ffffff` | Page background |
| `--ink` | `#1d1d1f` | Body text |
| `--muted` | `#a3a3a3` | Hints and secondary text |
| `--accent` | `#0b5cad` | Primary actions, links |
| `--accent-ink` | `#ffffff` | Text on the accent |

## Type

| Role | Family | Weights | Licence |
| --- | --- | --- | --- |
| Text | System UI stack | 400, 600 | Ships with the OS |

16px base. Body line length 60–75 characters.

## Space, shape, depth

- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48, 64
- **Radius:** `--radius` 8px
- **Shadows:** none
- **Layout grid:** single column, 28rem max

## Motion

None yet. Respect `prefers-reduced-motion` when adding any.

## Components

Plain HTML elements styled by `public/styles.css`.
