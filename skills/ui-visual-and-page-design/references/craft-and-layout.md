# Page Craft & Layout Architecture

Concrete typographic, color, surface, layout, and hero-posture rules for crafted web pages.

## 1. Typography

- **Families:** At most 2 families (display + body, or 1 family for both). A 3rd is an **outlier** with exactly one role (wordmark, headline figure, or code/tabular figures).
- **Weights:** At most 3 weights across the page, picked as extremes (`300` beside `800`, or `400` beside `700`).
- **Display:** Tracking `-0.02` to `-0.04em` (`0` to `-0.015em` on condensed/heavy); `line-height` `1.0` to `1.15` (never `< 1.0` on wrapping uppercase heads). One weight, one style, one color per head-never italicize or accent a single word inside a roman heading; use line breaks or size steps for emphasis.
- **Measure & wrapping:** Set `ch` measure on heading elements (`h1` ~20ch, `h2` ~30ch, `h3` ~40ch) and `45–75ch` on body prose (`16px` min, `line-height` `1.5–1.65`). Apply `text-wrap: balance` on headings, `text-wrap: pretty` on body, `font-display: swap`, `font-synthesis: none`, and `tabular-nums` on comparing figures.
- **Labels, captions, nav links, tags:** Body face one step smaller, sentence/lowercase, untracked (`<= 0.03em`). Reserve monospace for code, figures, or measurements.

## 2. Color & Surfaces (OKLCH)

- **Four layers:** Paper (light: L `92–98`, chroma `0.005–0.015`; dark: L `12–18`, chroma `0.008–0.015`), Ink (L `16–24` on light; L `88–96` on dark), 5–9 tinted neutrals (`0.005–0.018` chroma), and one accent (`0.12–0.22` chroma) with a paired `--color-accent-ink`. Never use pure `#000`/`#fff` outside tokens.
- **Contrast:** `4.5:1` (or APCA Lc 60) for body text; `3:1` (Lc 45) for large text, icons, focus rings, and field edges. Every dark surface rule must swap its text token in the same rule.
- **Surface ladder:** Whitespace → Hairline (`1px --color-rule`) → Tinted well (no border) → Card (border OR shadow, never both; never white cards on tinted pages or cards inside cards). Vary rungs between sections.
- **Depth & clipping:** One subtle shadow at most (`0 1px 2px oklch(20% 0.01 <hue> / 0.05)`). Use `overflow-x: clip` on `html`/`body` (never `hidden` or `100vw`) so `sticky` works. Concentric radii: `inner = outer - padding` (`>= 2px`).

## 3. Canvas, Section Mass & Compositions

- **Container:** Cap at `1360–1520px` (e.g., `1440px` with `64px` gutters = `1312px` content) centered on a 12-column grid (`32px` gap) so gutters grow at `1920px` while measure and column counts hold. Image-bearing grid tracks use `minmax(0, 1fr)`; display heads use `overflow-wrap: break-word; min-width: 0`.
- **Section rhythm:** Vary section gaps (`120px`, `144px`, `176px`). Keep ~80 words per 900px viewport (`<= 450` visible words total). Never repeat the same composition in neighboring sections.
- **Section mass:** Below the hero, a section body should span `>= 9–10` columns or carry real mass (`>= 300px` visual, 3–4 items across, 3+ row list/table, or `--text-section` statement). Section heads (`h2`) should be `>= 40px` at 1440 (`--text-section: 52px`, `--text-display: 84px`).
- **Compositions:** Alternate across **Split** (5/7 or 4/8), **Showcase** (12-col visual), **Grid** (3–4 across, no orphan last item), **Bento** (mixed spans), **Rows** (hairline-parted), **Table**, **Figures** (`tabular-nums` real stats), **Steps** (real `<ol>`), **Statement**, **Band** (full-bleed paper shift), **Form**, **Rail** (horizontal snap), **Pinned** (sticky visual), **Switcher** (segmented control), **Index**, **Schedule**, and **Offer**.
- **Opening sections without eyebrows:** Avoid inert small tracked-caps labels above headings. Open with whitespace, a self-announcing heading, a bold inline lead-in, a drop cap, a rule/numeral at scale, a `<figcaption>`, or a paper change.

## 4. Hero Postures (1280×800 & 1440×900)

The hero headline (`<= 7` words / 50 chars), one-sentence subcopy (`<= 12` words), primary action, and focal visual must all be visible at `1280×800` without scrolling, and fill one screen (`dvh`/`svh`, never `vh`) at `1440×900`.

| Posture | Height | Composition |
|---|---|---|
| **Settled** | Fills screen under nav | Centered vertically; 6-col text beside 6-col visual |
| **Stage** | Fills screen under nav | 5-col text beside 7-col visual (60–75% height, may bleed outer edge) |
| **Banner** | 50–60% screen | First section peeks above the fold (docs, references, utilities) |
| **Ledge** | Fills screen | Tall open field above, headline resting at base |
| **Corridor** | Fills screen | Single centered column (`<= 44ch`), larger display head |
| **Poster** | `92–100dvh` | Full-bleed photo/canvas, text on calmest region |
| **Counter** | Fills screen under nav | The action IS the visual (booking, buy box, subscribe) |
| **Index** | Fills screen under nav | The content list IS the visual (menu, lineup, issues) |

## 5. Responsive & Controls Finish

- **Controls:** One filled primary button style per page; secondary actions outlined or typographic. Marketing controls `44–52px` tall (app UI `32–40px` with `44px` hit target). Inputs match adjacent button height, keep constant border width, use `outline` for `:focus-visible` (instant, `>= 3:1` contrast, never animated), and reserve `min-height: 1lh` for helper text.
- **Responsive:** Under `60rem`, stack splits (text then visual), unpin sticky pairs, collapse sidebars into menus/disclosures, and keep `>= 16px` body text and `16px` phone gutters. Verify zero horizontal overflow from `320px` to `1920px`.
