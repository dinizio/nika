---
name: motion-and-interaction-craft
description: Designs, implements, and reviews UI animations, micro-interactions, spring physics, and gesture transitions from scratch. Covers frequency/purpose gating, cheapest-tool selection (CSS transitions, @starting-style, WAAPI, Motion), custom easing curves, durations (<300ms), interruptibility, GPU-only properties, pointer/reduced-motion gating, and Before/After/Why motion reviews. Use when adding motion, building transitions, tuning springs or gestures, or reviewing animation code. Not for Material Design 3 MotionScheme (use material-design-systems), design tokens/Tailwind setup (use ui-architecture-and-design-systems), or full-page UX audits (use ux-review-and-polish).
---

# Motion & Interaction Craft

## Objective

Create responsive, GPU-friendly, interruptible UI motion that respects `prefers-reduced-motion` and uses the simplest suitable animation primitive.

## Activation conditions

- **Use when:** adding UI animations, transitions, spring physics, gesture interactions, or reviewing animation code.
- **Do NOT use when:** configuring Material Design 3 `MotionScheme`, Tailwind/design tokens, or running full-page UX audits.

Build interfaces where motion feels physically plausible, responsive, and earned. Make the call, state the reasoning in one line, and write the code: never present motion options as a menu.

## Hard Rules

1. **Run the sequence in order.** Frequency and purpose gate everything; "this shouldn't animate" is a valid, high-value outcome.
2. **No approximated values.** Use the exact curves, durations, and spring configs below; never invent `cubic-bezier(0.4, 0, 0.2, 1)`.
3. **Extend existing tokens.** If `--ease-out` or a duration scale already exists in the codebase, use it instead of forking a parallel system.
4. **Ship a11y with the animation.** `prefers-reduced-motion` and `@media (hover: hover) and (pointer: fine)` are never follow-ups.
5. **Cheapest tool that works.** Don't install a motion library for a fade; don't hand-roll complex accessible primitives (drawers, command menus, toasts) when a UI library provides focus management.

## Decision Sequence

### 1. Should this animate at all?

| Frequency | Decision |
|---|---|
| 100+ times/day (keyboard shortcuts, command palette) | **No animation. Ever.** Stop here. |
| Tens of times/day (hover effects, list navigation) | Near-imperceptible only - fast and subtle, or nothing |
| Occasional (modals, drawers, toasts) | Standard animation |
| Rare / first-time (onboarding, success, celebration) | Delight budget lives here |

### 2. What is the purpose?

Name it in one word: **Feedback**, **Spatial consistency**, **State indication**, **Preventing a jarring change**, **Explanation** (marketing/onboarding only), or **Delight** (rare/first-time only). Data the user is actively reading or acting on must not move for style.

### 3. Pick the cheapest tool that works

| Need | Tool |
|---|---|
| Hover, press, color, class/attribute state toggle | **CSS transition** |
| Entry animation on mount, no JS state | **CSS `@starting-style`** (or `data-mounted` fallback) |
| Predetermined motion that must stay smooth during load | **CSS `@keyframes`** (runs off main thread) |
| Programmatic control with CSS performance, no library | **WAAPI** (`element.animate()`) |
| Springs, layout animations, exit animations, gestures | **Motion** (`motion.dev`) |

### 4. Properties & GPU Rules

- **Animate `transform`, `opacity`, and `clip-path` only.** Never `width`, `height`, `margin`, `padding`, `top`, or `left` (`height` tolerated only for accordions where no transform equivalent exists).
- **Never `scale(0)`.** Start from `scale(0.9–0.97)` + `opacity: 0`.
- **Origin-aware popovers:** Set `transform-origin: var(--transform-origin)` on popovers, dropdowns, menus, and tooltips (modals stay `center`).
- **Use `%` in `translate()`** (`translateY(100%)`) rather than hardcoded pixels.
- **Motion 14.2+:** `x`/`y`/`scale`/`rotate` are hardware-accelerated; on older versions use `transform: "translateX(...)"`.
- **No parent CSS variables during drag:** Set `element.style.transform` directly instead of updating a parent `--swipe-amount` variable (which recalculates styles for all children).

### 5. Easing, Durations & Springs

**Never use `ease-in` on UI**: it delays the moment the user is watching.

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);     /* entering, exiting, default UI */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1); /* moving / morphing on screen */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);  /* iOS-like drawer curve */
/* Use `ease` for hover/color changes, `linear` for constant motion (marquee/progress). */
```

- **Durations (keep UI under 300ms):** Press `100–160ms` · Tooltips/popovers `125–200ms` · Dropdowns/selects `150–250ms` · Modals/drawers `200–500ms`.
- **Springs** (for drag with momentum, interruptible gestures, or alive elements):
  - `{ type: "spring", duration: 0.5, bounce: 0.2 }` (Apple-style; keep bounce `0.1–0.3`, or `0` for utilitarian UI)
  - `{ type: "spring", mass: 1, stiffness: 100, damping: 10 }` (traditional physics)

### 6. Interruption, Exit & Gestures

- **Transitions over keyframes** for rapidly triggered UI (toasts, toggles) so interrupted motion retargets instead of restarting from zero.
- **Exit the way it entered** for symmetric spatial continuity.
- **Gestures:** Dismiss on velocity (`Math.abs(distance) / elapsedMs > 0.11`) as well as distance threshold; apply boundary damping/friction; capture pointer events; ignore secondary touches mid-drag.

### 7. Component Micro-Interaction Craft

- **Press feedback:** `transform: scale(0.97)` (`0.95–0.98`) on `:active` with `transition: transform 160ms var(--ease-out)`.
- **Instant subsequent tooltips:** Delay the first tooltip, then set `transition-duration: 0ms` (`[data-instant]`) for adjacent tooltips while one is open.
- **Blur to bridge crossfades:** Add subtle `filter: blur(2px)` (never `>20px`) when swapping states if pure opacity looks disjointed.
- **Asymmetric timing:** Slow/deliberate on destructive user hold (`clip-path: inset(0 0 0 0)` over `2s linear`), snappy on release (`200ms ease-out`).
- **Stagger:** `30–80ms` per item; never block interaction.

### 8. Reduced Motion & Pointer Gating

```css
@media (prefers-reduced-motion: reduce) {
  .element { animation: fade 0.2s ease; } /* keep opacity/color, drop transform motion */
}
@media (hover: hover) and (pointer: fine) {
  .element:hover { transform: scale(1.05); } /* avoid sticky touch hovers */
}
```

## Conditional References (Load on Demand)

- **Component implementations** (button press, dropdown, tooltip, modal, drawer, toast, accordion, stagger, hold-to-confirm, tab indicator, scroll reveal, drag-to-dismiss): read [references/animation-recipes.md](references/animation-recipes.md).
- **Reviewing UI motion / pre-ship check** (`| Before | After | Why |` format and Never Ship blockers): read [references/motion-review-checklist.md](references/motion-review-checklist.md).

## Web Research

Scale research to task complexity; skip searches for standard CSS transitions, and delegate deep library/browser-support investigations to **Researcher** → **Designer** before coding.

- **Investigate before acting:** Browser support for modern CSS motion primitives (`@starting-style`, `linear()`, `view-transition`, scroll-driven animations), current Motion (`motion.dev`) API changes, and hardware-accelerated property behavior.
- **Authoritative sources:** `developer.mozilla.org`, `web.dev`, `motion.dev/docs`, `w3.org/TR/css-transitions-2/`, and recognized design-engineering articles (e.g., `emilkowal.ski`).
- **Query formulation & examples:** Target exact CSS/JS primitive + browser support or performance behavior:
  - `site:developer.mozilla.org "@starting-style" browser compatibility`
  - `site:motion.dev spring duration bounce hardware accelerated properties`
  - `"prefers-reduced-motion" CSS view-transitions best practices web.dev`
- **Verify & apply:** Check MDN compatibility tables and library release notes for version-specific APIs, apply only verified browser-safe fallbacks, and never invent easing/API options.

## Related skills

- [ux-review-and-polish](../ux-review-and-polish/SKILL.md): broader UX critique and polish audits.
- [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md): semantic HTML and reduced-motion accessibility.
- Web stacks: [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
