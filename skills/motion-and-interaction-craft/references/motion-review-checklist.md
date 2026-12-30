# Motion Review & Pre-Ship Checklist

When reviewing existing UI motion or checking new animations before shipping, output a single markdown table with `| Before | After | Why |` columns for any violations found.

## Automatic Blockers (Never Ship)

| Never | Instead | Why |
|---|---|---|
| `transition: all` | Name exact properties (`transform`, `opacity`) | Animates unintended layout/paint properties |
| `transform: scale(0)` entrance | `scale(0.95)` + `opacity: 0` | Nothing in the real world appears from zero |
| `ease-in` on a UI element | `ease-out` (`--ease-out`) | `ease-in` starts slow, making UI feel sluggish |
| Built-in `ease-out` on deliberate UI | `cubic-bezier(0.23, 1, 0.32, 1)` | Built-in CSS `ease-out` is too weak |
| Animation on keyboard shortcut or 100+/day action | No animation (instant state change) | Frequent actions must feel instantaneous |
| UI duration >300ms without reason | `150–250ms` (modals/drawers `200–500ms`) | Long durations make controls feel laggy |
| `transform-origin: center` on anchored popover | `var(--transform-origin)` (modals exempt) | Popovers should scale from their trigger |
| `@keyframes` on toasts, toggles, rapid triggers | CSS `transition` | Transitions retarget mid-flight; keyframes restart |
| Animating `width`/`height`/`margin`/`padding`/`top`/`left` | `transform` / `opacity` / `clip-path` | Triggers layout and paint on every frame |
| Motion `x`/`y`/`scale` props under load (<14.2) | Upgrade to 14.2+ or use `transform` string | Hardware acceleration requires 14.2+ or `transform` |
| Parent CSS var driving child transforms during drag | Set `element.style.transform` directly | Parent CSS var recalculates styles for all children |
| Un-gated `:hover` motion | `@media (hover: hover) and (pointer: fine)` | Touch devices fire sticky false hovers on tap |
| Missing `prefers-reduced-motion` | Gentler opacity/color fade (not zero) | Preserves comprehension without vestibular motion |
| Everything entering at once | `30–80ms` stagger (never block interaction) | Simultaneous reveals overwhelm visual parsing |
