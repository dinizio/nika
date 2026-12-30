# Landing Page Design

Win one intent: **one offer → one audience → one primary action.** When a user's explicit prompt conflicts with a rule below, the user wins.

## Part A: Strategy & Structure

1. **Intake (ask missing items in one batch; assume & state if unknown, never stall):**
   - Primary action (trial, demo, buy, waitlist), exact offer, conversion event.
   - ICP, core problem, top 3 objections, traffic source, visitor prior knowledge.
   - Proof (logos, testimonials, metrics, demo/GIFs), risk reversal (guarantee/trial), brand voice & direction.
2. **Page Structure & Build Order (build section by section):**
   - **Above the fold:** Outcome+audience headline, clarifying subheadline, 1 primary CTA (verb + what they get; never "Learn more"/"Submit"), 1 proof signal, hero visual.
   - **Mid page:** Problem→solution, 3–5 outcome-driven benefits, 3-step how-it-works, tagline reveal section (see B5), social proof.
   - **Bottom:** FAQ (6–12 Qs), risk reversal, final CTA matching top.
3. **Layout Selection (pick & justify):**
   - **A. Classic hero + sections** (understandable from screenshot) | **B. Long-form story** (educate/overcome skepticism) | **C. Minimal conversion** (high-intent/waitlist) | **D. Comparison** ("X vs Y" SEO intent).
4. **Conversion, Copy & SEO:**
   - Match ad/source message; never put competing CTAs above the fold; pair proof directly beside claims; use specific numbers over vague verbs ("Cut reporting from 4h to 15m").
   - Headlines: `{Outcome} without {pain}` / `The {category} for {audience}` / `Ship {result} in {time}`. Sentence case for headings/buttons.
   - `noindex` time-bound/ad-only pages; `index` evergreen pages with title, meta description, internal links, and plain Q&A FAQ (+ FAQ schema) for AEO.

## Part B: Visual System

- **Typography:** Use `Geist`, `Manrope`, `Geist Mono` (code/numbers only), or `Poppins`. Never use `Inter`, `Roboto`, `Arial`, `Open Sans`, `Helvetica`, italics, or weight `900`. One primary typeface per site.
  - Snap all sizes to Tailwind's default scale (`text-xs` through `text-9xl`) and define reusable semantic classes (`heading-1` `60/60 Semibold` … `heading-6` `20/28 Semibold`; `title-1..5` Medium; `body-1..6` `16/24` & `14/20`; `button-lg/md/sm/xsm` Semibold; `caption-1..5`).
  - Copy hygiene: no hyphens inside prose/headings/labels; `text-wrap: balance` on headings, `text-wrap: pretty` on body.
- **Spacing & Radii:** Use only `0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96` px (main buttons: `8px` vertical, `12px` horizontal). Use Tailwind radii; for nested shapes with gap `< 32px`, set `inner = outer - gap` (if `> 2px`).
- **Surfaces & Hero:** Never apply a border to only one side of a card. Never use background gradients-dark surfaces use `#000000`, `#181818`, `#1F1F1F`, `#272727`, `#313131`, `#131209`.
  - Hero heading/subheading max-width `680px` with meaningful line breaks. Text gradient allowed only on hero headings (`#FFFFFF → #9B9B9B` dark; `#000000 → #666666` light).
- **Icons:** Use Phosphor, Solar, or Iconamoon (never Material Icons/Symbols).
- **Motion:** Use `cubic-bezier(0.22, 1, 0.36, 1)` (`duration-500` layout/position; `duration-300` hover). Animate only `transform`/`opacity`. Floating translucent nav bar; full-height mobile drawer with 60ms staggered links (capped at 400ms). Scroll reveals (`32px` rise, `600–800ms`, once) via `IntersectionObserver` (never unthrottled `scroll` listeners). Respect `prefers-reduced-motion`.
- **Tagline Reveal:** Dedicated mid-page large-type section (`Heading 1–3`, >=2 lines, max-w `680px`) where words transition individually from ~30% opacity to full color in reading order on scroll (instant under `prefers-reduced-motion`).
- **Content Realism:** Draft real copy, varied realistic numbers, and industry-authentic names. Never invent real product stats/prices/testimonials-use `{{placeholder}}` when missing. Ban filler ("revolutionize", "supercharge", "cutting edge", "effortless", "harness the power", "world class").
- **States & Ship Check:** Include hover, active (`scale(0.98)`), focus ring, skeleton loading, composed empty state, inline errors, no `#` dead links, semantic HTML, skip-to-content, favicon, OG/meta tags, 404, legal links, and verify zero horizontal overflow at `390px`.

## Output Order

Before writing code, output: (1) Page outline, (2) Hero copy, (3) 3–5 Benefits, (4) 3-step How it works, (5) FAQ, (6) SEO/AEO plan, (7) Layout choice (A–D). Then build section by section.
