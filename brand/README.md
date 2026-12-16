# Brand

The Atelier Harness logo, icon and colours (v1). The full guide, with lockups and clear space, is the brand PDF kept by the maintainers.

## The mark

- **The A:** an easel frame. It stands for the atelier, and it's the first letter.
- **The strap:** the easel ledge doubles as the harness, holding the work.
- **The weave:** the strap runs over one leg and under the other, like process threaded through the build.

Below 48 px the weave closes up: the strap sits solid over both legs and the strokes thicken (`svg/favicon/favicon-16.svg`).

## Colour

| Name | Hex | Use |
| --- | --- | --- |
| Cream | `#F4ECDD` | Ground |
| Ink | `#161A20` | Frame, text |
| Rust | `#A8431F` | Strap on cream |
| Coral | `#F0765A` | Strap on ink only |

## Which file to use

| Use | File |
| --- | --- |
| Primary app icon (cream tile) | `png/icon/icon-cream-1024.png`, square version `png/icon/icon-cream-square-1024.png` |
| Claude plugin directory listing | `.claude-plugin/icon.png` (the cream square) |
| Dark or one-colour tiles | `png/icon/icon-ink-*.png`, `png/icon/icon-rust-*.png` |
| Logo on light backgrounds | `svg/logo/logo-horizontal-color.svg` |
| Logo on dark backgrounds | `svg/logo/logo-horizontal-reversed.svg` |
| One colour | `svg/logo/*-ink.svg`, `svg/logo/*-cream.svg` |
| Stacked logo | `svg/logo/logo-stacked-*.svg` |
| Favicon on the docs site and browser tabs (the brand icon, weave and all) | `svg/icon/icon-cream.svg`, `png/favicon/icon-{32,48}.png` |
| Closed-weave favicon, for places that show it at 16 px only | `svg/favicon/favicon.svg`, `png/favicon/favicon-{16,32,48}.png` |
| GitHub social preview (1280×640) | `png/social/github-social-preview.png` |
| README banner (1600×720, shown at 800) | `png/banner/readme-banner.png` |
| Announcement posts on X, LinkedIn and others (1200×675) | `png/banner/social-banner.png` |

## Rules

- **Clear space:** one strap width all round.
- **Minimum sizes:** mark 16 px, horizontal logo 96 px wide, print 8 mm.
- **Coral** goes only on ink. On cream, the strap is rust.
- The lettering in every logo is outlined, so it needs no font.

## The banners

Both banners come from `src/banner.html`, in the site's fonts. After changing it, build the site once (`node site/build.mjs`) for the fonts, then run `node scripts/build-banner.mjs`. It fails if any text runs past the edge.
