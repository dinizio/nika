---
name: web-accessibility-and-semantics
description: Builds and audits web interfaces on a correct HTML5, CSS, and WCAG 2.2 / WAI-ARIA base - semantic landmarks, heading hierarchy, native elements, box model, Flexbox/Grid layout, specificity/BEM/ITCSS, custom property theming, accessible forms, and keyboard/focus management. Use when writing or reviewing HTML/CSS structure, fixing divitis or heading skips, choosing Flexbox vs Grid, resolving specificity conflicts, implementing accessible forms or modals, or auditing WCAG/ARIA compliance. Not for visual aesthetics or copywriting (use ui-visual-and-page-design), Tailwind/shadcn/design-system architecture (use ui-architecture-and-design-systems), or end-to-end UX polish (use ux-review-and-polish).
---

# Web Accessibility & Semantics

## Objective

Build and audit web markup and CSS on a standards-compliant HTML5, CSS, and WCAG 2.2 / WAI-ARIA base so semantics, keyboard navigation, and accessibility work natively.

## Activation conditions

- **Use when:** writing or auditing semantic HTML, landmarks, heading order, Flexbox/Grid layout, CSS specificity, custom property theming, accessible forms/modals, or WCAG 2.2 / ARIA compliance.
- **Do NOT use when:** setting visual aesthetics/marketing copy, architecting Tailwind/shadcn token systems, or running end-to-end UX polish reviews.

Meaning lives in the markup, not in class names. The browser derives both the render tree and the **accessibility tree** from HTML; screen readers, search engines, reader mode, and automation consume that second tree. Accessibility is a property of the structure written first, not a pass at the end.

## Core Rules

1. Use the element that means the thing. A `<div>` with `onclick` is never acceptable when `<button>` exists.
2. **First rule of ARIA:** If a native element does the job, use it. Never add a role a native element already exposes.
3. One `<main>` and one `<h1>` per document. Never skip heading levels: size is CSS's job.
4. Set `box-sizing: border-box` globally and declare `lang` on `<html>`. Non-negotiable first lines.
5. Grid for two-axis page layout, Flexbox for single-axis components. Use `gap`, not margins between siblings.
6. Components consume **semantic** custom properties only, never primitives. No literal colors outside the token layer.
7. Every input has an associated `<label>`. A `placeholder` is never a label.
8. Never remove the focus indicator. `:focus-visible` with `>= 3:1` contrast, always.
9. Never convey state or error by color alone: pair with text and `aria-invalid` / `aria-describedby`.
10. Automated tools catch roughly a third of accessibility defects. Test with keyboard and screen reader before claiming done.

## Build Order (Load References on Demand)

Load only the reference matching the current step:

| # | Step | Reference |
|---|---|---|
| 1 | Landmarks, document structure, heading hierarchy | [references/document-structure.md](references/document-structure.md) |
| 2 | Native elements instead of reinvented ones | [references/native-elements.md](references/native-elements.md) |
| 3 | Layout: box model, Flexbox vs Grid, CSS architecture | [references/css-layout.md](references/css-layout.md) |
| 4 | Theming: custom properties, semantic layers, light/dark | [references/theming.md](references/theming.md) |
| 5 | Forms: labelling, input types, validation, errors | [references/forms.md](references/forms.md) |
| 6 | Accessibility pass: POUR, accessibility tree, ARIA roles/states | [references/accessibility.md](references/accessibility.md) |
| 7 | Focus management and keyboard operation | [references/focus-and-keyboard.md](references/focus-and-keyboard.md) |
| 8 | Pre-ship accessibility audit | [references/audit.md](references/audit.md) |

Worked examples: [references/worked-example.md](references/worked-example.md) (semantic HTML) and [references/worked-example-css.md](references/worked-example-css.md) (tokenized, themed, BEM CSS).

## Common Mistakes

- **Divitis:** `<div class="header">` instead of `<header>`, leaving the accessibility tree with no landmarks.
- **Structural misuse:** Heading levels chosen for font size; multiple/nested `<main>`; `<section>` without a heading.
- **Broken ARIA:** `role="button"` on a `<div>` without keyboard handling/focus; redundant ARIA on native elements.
- **Focus & keyboard:** `outline: none` without replacement; modals that neither trap nor return focus; positive `tabindex`.
- **Layout:** Fighting widths without `border-box`; Grid for a single row; Flexbox for 2D page layout; `!important` specificity wars; absolute positioning as layout.
- **Theming:** Literal colors in component CSS; variables defined only inside `@media (prefers-color-scheme: dark)`; transparent `body` background; pure `#000`/`#fff` glare in dark mode.
- **Forms & media:** `placeholder` as label; validation firing on every keystroke; rejecting spaces in phone numbers; submit failing to move focus; decorative images with `alt` text or informative images with `alt=""`.

## Web Research

Scale research to the widget or standard in question; skip searches for basic semantic HTML, and delegate complex ARIA/WCAG edge cases to **Researcher** → **Designer** before implementing.

- **Investigate before acting:** Exact WCAG 2.2 success criteria, WAI-ARIA Authoring Practices (APG) keyboard/focus patterns for complex widgets, and modern native HTML elements (`<dialog>`, `popover`, `<datalist>`).
- **Authoritative sources:** `w3.org/TR/WCAG22/`, `w3.org/WAI/ARIA/apg/`, `html.spec.whatwg.org`, and `developer.mozilla.org`.
- **Query formulation & examples:** Specify pattern/element + standard:
  - `site:w3.org/WAI/ARIA/apg/ patterns combobox keyboard interaction`
  - `"WCAG 2.2" "Focus Appearance" OR "Target Size" success criterion`
  - `site:developer.mozilla.org HTML dialog element focus management accessibility`
- **Verify & apply:** Prefer native HTML specs over custom ARIA when MDN/WHATWG confirm browser/AT support, verify WCAG 2.2 criteria directly, and never invent ARIA roles or keyboard contracts.

## Related skills

- Web stacks: [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
- Adjacent design skills: [ui-architecture-and-design-systems](../ui-architecture-and-design-systems/SKILL.md), [material-design-systems](../material-design-systems/SKILL.md).
