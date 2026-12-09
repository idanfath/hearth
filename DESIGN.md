# Hearth design plan

## Brief

A personal new-tab page opened dozens of times a day. Its one job: get to a
saved site or a search in a few keystrokes, then get out of the way. Quiet,
fast, personal. It must also be light: no web-font CDN, no icon library, no
images beyond favicons.

## Concept: the tiled surround

The obvious "hearth" look (cream, terracotta, a serif) is the most common
generated aesthetic, so it is ruled out. Hearth instead borrows from the
*surround* of a fireplace: glazed bottle-green tiles, set in a grid with grout
lines, trimmed in brass. The fire itself appears in exactly one place — the
search well glows like an ember while you type.

## Color

| Token | Hex | Role |
| --- | --- | --- |
| `glaze` | `#17322D` | Page background, the tile glaze |
| `glaze-deep` | `#0F2420` | Wells: search field, dialogs, menus |
| `glaze-lift` | `#20403A` | Hovered / selected tile |
| `grout` | `#2E4D46` | Grid lines between tiles, dividers |
| `bone` | `#ECE5D5` | Primary text |
| `sage` | `#9DB4AB` | Secondary text (notes, domains, hints) |
| `brass` | `#CFA54C` | Accent: focus ring, active section, `!bang` badges, logo |
| `ember` | `#F0693A` | Only the search glow and the logo flame |

Single dark theme in v1 (a new tab should not flash white at night).

## Type

One family: **Atkinson Hyperlegible Next** (variable, self-hosted, Latin
subset). Designed for legibility at small sizes, with distinctive letterforms
that give it character without a second display face.

Scale (1.25 ratio, 16px base): 12.8 / 14 / 16 / 20 / 25. Weights: 400 body,
600 titles, 750 wordmark. Sentence case everywhere; no all-caps labels, no
monospace labels.

## Layout

Single left-aligned column, max 1040px, 24px gutters (16px on phones).

```
 [arch] Hearth                                         Settings
 ┌──────────────────────────────────────────────────────────┐
 │  Search, open a site, or type ! for a shortcut           │  ← search well, ember glow while typing
 └──────────────────────────────────────────────────────────┘
   results replace the wall below while typing

 All   Work   Reading   Tools                      Add bookmark
 ┌─────────────┬─────────────┬─────────────┬─────────────┐
 │ ▣ GitHub    │ ▣ MDN       │ ▣ Figma     │ ▣ Linear    │  ← the tile wall:
 │   note …    │   mdn.org   │             │             │    1px grout lines,
 ├─────────────┼─────────────┼─────────────┼─────────────┤    no shadows, no
 │ …           │             │             │             │    floating cards
 └─────────────┴─────────────┴─────────────┴─────────────┘
```

In "All", each section is its own small wall under a plain section name.

## Principles

1. **One bold thing.** The ember glow on the search well is the memorable
   moment. Everything else is still: no entrance animations, no hover lifts.
2. **Tiles, not cards.** Bookmarks share edges in a grid with grout lines;
   hierarchy comes from the grid, not shadows.
3. **Brass means "you are here".** Focus, active section and `!bang` badges
   use brass; nothing else does.
4. **Keyboard first.** `/` focuses search, arrows move through results, Enter
   opens, Esc clears. Focus is always visible (brass ring).
5. **Weightless.** Target under 30 kB of JS+CSS gzipped, plus one font file.
6. **Plain words.** Buttons say what they do ("Add bookmark", "Save changes").
   Errors say what is wrong and how to fix it.

## Logo

A fireplace arch outlined in brass with an ember flame inside. Inline SVG,
also used as the favicon.
