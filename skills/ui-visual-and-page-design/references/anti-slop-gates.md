# Anti-Slop Gates & Pre-Ship Sweep

Use these gates before shipping any new page or visual redesign. **Floor** gates are non-waivable; **Reflex** gates catch common AI defaults and require either a fix or an explicit brief-grounded reason.

## Floor Gates (Non-Waivable)

1. **Token discipline:** All colors and `font-family` declarations live in `:root` / theme tokens; no literal hexes or `#000`/`#fff` outside tokens.
2. **Banned gradients & effects:** No purple-to-blue, purple-to-pink, or cyan-on-dark gradients (including `background-clip: text`).
3. **No nested cards:** Never place a card inside a card.
4. **Type integrity:** Never italicize a single word inside a roman heading; never set uppercase wrapping display heads with `line-height < 1.0`; never use tracked-caps eyebrows (`<= 15px`, uppercase/small-caps, `letter-spacing > 0.03em`) above headings.
5. **Layout & overflow:** Size heroes in `dvh`/`svh` (never `vh`); set `overflow-x: clip` on `html` and `body` (never `hidden` or `100vw`); use `minmax(0, 1fr)` on image-bearing grid tracks and `overflow-wrap: break-word; min-width: 0` on display heads; cap container width at `1920px`.
6. **Above-the-fold hero:** Headline, one-sentence subcopy, primary action, and focal visual must fit inside `1280×800` without scrolling. Keep `~80` words per 900px screen.
7. **Honest material:** Never invent metrics, testimonials, logos, or case-study counts; never draw fake browser/OS window chrome; never print fake form success ("Sent!") when no endpoint exists.
8. **Punctuation & copy:** No middle-dot meta strings (`A · B · C`), no glued arrows (`Learn more →`), no decorative status dots, no em/en dashes in UI copy, no placeholder names (`Jane Doe`, `Acme`, `Nexus`) or AI buzzwords (`seamless`, `supercharge`, `elevate`, `effortless`, `next-generation`, `world-class`).
9. **Motion & accessibility:** Never `transition: all` or animate `width`/`height`/`top`/`left`; instant `:focus-visible` ring (`>= 3:1`); `prefers-reduced-motion: reduce` fallback; content visible with JS disabled (`.js .reveal` or `@starting-style`); no emoji as UI icons; `autoplay muted loop playsinline` on background video; `fetchpriority="high"` (never `loading="lazy"`) on LCP image.

## Reflex Gates (Fix Unless Justified by Brief)

- **Color:** Avoid zero-chroma neutrals when an anchor hue exists; keep accent under 5% of viewport; avoid aurora/mesh/orb glows behind text; avoid Tailwind default swatches (`indigo-500`, `slate-900`) when building custom palettes.
- **Type:** Avoid `Inter`/`Roboto`/`Open Sans`/`Poppins`/`Lato` as display faces (unless pinned by brief or Material Design); keep prose `45–75ch`; don't use monospace as costume for non-code/non-figure labels.
- **Structure:** Avoid the 3-equal-column icon-above-heading card grid; avoid `hero -> 3 features -> CTA -> footer` template symmetry; avoid identical gaps/dividers between every section; avoid ending non-newsletter pages with a stock email sign-up.
- **Visuals:** Avoid drawn SVG illustrations (`>= 120px` decorative scenes) or empty gradient placeholder boxes-use real product captures, photography, or type at scale; keep photos to `<= 1/3` of page height below the hero.

## Finish Checks

- Curly quotes and true `…`; `tabular-nums` on comparative figures.
- One filled-primary button recipe per page; no orphan items on the last row of a wrapping grid; no single-word paragraph orphans.
- Browser surfaces (`::selection`, `caret-color`, `scrollbar-color`) themed to match palette.
- Document has `lang`, `<title>`, meta description, sequential heading levels, and `width`/`height` on every `<img>`.
