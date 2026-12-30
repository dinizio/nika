---
name: ux-review-and-polish
description: Critiques, audits, polishes, simplifies, hardens, and refines existing frontend interfaces across web and native iOS/Android. Handles UX heuristic critique, technical/a11y/perf audits, Web Interface Guidelines compliance (file:line review), hierarchy, typography, color, UX copy clarity, edge-case hardening, onboarding/empty states, and design-system documentation (DESIGN.md, PRODUCT.md). Use when asked to review, critique, audit, polish, simplify, or refine an existing UI. Not for building new landing pages or visual identity from scratch (use ui-visual-and-page-design), design token/Tailwind/shadcn setup (use ui-architecture-and-design-systems), animation architecture from scratch (use motion-and-interaction-craft), base HTML/WCAG base (use web-accessibility-and-semantics), or Material Design 3 (use material-design-systems).
---

# UX Review & Polish

## Objective

Audit, critique, and refine existing web and native interfaces with evidence-backed `file:line` findings and production-ready polish.

## Activation conditions

- **Use when:** reviewing, critiquing, auditing, simplifying, hardening, or polishing an existing UI across web or native platforms.
- **Do NOT use when:** creating a new visual identity from scratch, setting up Tailwind/shadcn tokens, designing motion systems from scratch, fixing pure HTML/WCAG base, or implementing Material Design 3 specs.

Critique, audit, and refine interfaces to production craft across web and native iOS/Android. Finish the job completely (except assets the user must provide), scale ambition to the surface's mode, and verify rendered results at shipping sizes.

## 1. Workflow

1. **Read project context:** Inspect existing `PRODUCT.md`, `DESIGN.md`, tokens, CSS, and components directly.
2. **Load playbook:** Load the matching command or mode reference from the tables below: or [references/new-work.md](references/new-work.md) for visual-world replacement.
3. **Load quality floor before editing:** Read [references/craft-floor.md](references/craft-floor.md) immediately before any UI edit (skip for planning-only tasks).

## 2. Design Rules & Surface Modes

- **The brief wins:** Honor pinned aesthetics, fonts, and palettes even if they conflict with generic warnings.
- **Refinement preserves; redesign replaces:** Refinement keeps incumbent identity, behavior, and copy. Redesign keeps product truth and function but treats the old look as anti-reference: choose a new world in [references/new-work.md](references/new-work.md) and replace `DESIGN.md` rather than splitting the difference.
- **Modes (choose per surface, not per product):**
  - **Persuade** (landing, marketing, pricing): Bold, distinct, earns attention and action ([references/mode-persuade.md](references/mode-persuade.md)).
  - **Operate** (dashboards, apps, forms, settings): Scanability, consistency, and native ergonomics outrank expression ([references/operate.md](references/operate.md) / [references/mode-operate.md](references/mode-operate.md)).
  - **Read** (docs, articles, guides): Structure for comprehension and reading comfort ([references/mode-read.md](references/mode-read.md)).
  - **Experience** (portfolios, galleries, showcases): Let the artifact lead; interface recedes.

## 3. Conditional References (Load Only What You Need)

### Review, Audit & Guidelines

| Task | Reference |
|---|---|
| Heuristic UX design review & scoring | [references/critique.md](references/critique.md) |
| Technical audit (a11y, perf, responsive) - web / native | [references/audit.md](references/audit.md) / [references/audit.native.md](references/audit.native.md) |
| Web Interface Guidelines compliance (`file:line` output) | [references/web-interface-guidelines.md](references/web-interface-guidelines.md) |
| Component-level review | [references/component-review.md](references/component-review.md) |
| Final pre-ship quality pass | [references/polish.md](references/polish.md) |

### Refinement & Craft Playbooks

| Task | Reference |
|---|---|
| Simplify complexity (`distill`) / clarify UX copy (`clarify`) | [references/distill.md](references/distill.md) / [references/clarify.md](references/clarify.md) |
| Production edge cases, errors, i18n (`harden`) / first-run & empty states (`onboard`) | [references/harden.md](references/harden.md) / [references/onboard.md](references/onboard.md) |
| Amplify bland UI (`bolder`) / calm noisy UI (`quieter`) | [references/bolder.md](references/bolder.md) / [references/quieter.md](references/quieter.md) |
| Typography (`typeset`) / spacing & rhythm (`layout`) / strategic color (`colorize`) | [references/typeset.md](references/typeset.md) / [references/layout.md](references/layout.md) / [references/colorize.md](references/colorize.md) |
| Motion polish (`animate`) / memorable touches (`delight`) / push conventions (`overdrive`) | [references/animate.md](references/animate.md) / [references/delight.md](references/delight.md) / [references/overdrive.md](references/overdrive.md) |
| Responsive adaptation (`adapt`) / UI performance (`optimize`) | [references/adapt.md](references/adapt.md) ([references/adapt.native.md](references/adapt.native.md)) / [references/optimize.md](references/optimize.md) |
| Native iOS / Android ergonomics & data visualization | [references/ios.md](references/ios.md) / [references/android.md](references/android.md) / [references/visualize.md](references/visualize.md) |
| Planning (`shape`), `PRODUCT.md` (`init`), `DESIGN.md` (`document`), token extraction (`extract`), routing | [references/shape.md](references/shape.md), [references/init.md](references/init.md), [references/document.md](references/document.md), [references/extract.md](references/extract.md), [references/region-map.md](references/region-map.md), [references/routing.md](references/routing.md) |

## Web Research

Scale research to audit scope; rely on local code inspection first, and delegate deep platform/guideline verification to **Researcher** → **Designer** before recommending major UX changes.

- **Investigate before acting:** Current Web Interface Guidelines, platform HIG updates (iOS/Android), UX heuristic benchmarks, and performance/CLS/INP thresholds.
- **Authoritative sources:** `nngroup.com`, `web.dev` (Core Web Vitals), `developer.apple.com/design/human-interface-guidelines`, `developer.android.com/design`, and `w3.org/WAI`.
- **Query formulation & examples:** Combine platform/surface + heuristic or metric:
  - `site:nngroup.com form error validation inline UX guidelines`
  - `site:web.dev INP interaction to next paint optimization UI`
  - `site:developer.apple.com/design/human-interface-guidelines sheets navigation touch target`
- **Verify & apply:** Cross-check guideline currency against current platform HIG/web specs, ground audit findings in verified `file:line` evidence + current standards, and never fabricate heuristic rules.

## Related skills

- Delegate specialist deep-dives instead of duplicating rules: [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md), [motion-and-interaction-craft](../motion-and-interaction-craft/SKILL.md), [ui-visual-and-page-design](../ui-visual-and-page-design/SKILL.md), [material-design-systems](../material-design-systems/SKILL.md).
- Frontend/mobile stacks: [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [flutter](../flutter/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
