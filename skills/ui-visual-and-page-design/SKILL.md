---
name: ui-visual-and-page-design
description: Designs distinctive, non-templated web UIs, application screens, and high-converting landing/marketing pages. Covers aesthetic direction, anti-slop calibration, typography & palette planning, UX copywriting, application UI structure (tables/lists over card sprawl), conversion landing page strategy & SEO/AEO, and hero-first craft/gate verification. Use when designing new pages, marketing sites, or product UIs from scratch or reshaping visual identity. Not for design token pipelines/Tailwind/shadcn setup (use ui-architecture-and-design-systems), motion physics (use motion-and-interaction-craft), end-to-end UX audits of existing UIs (use ux-review-and-polish), HTML/WCAG base (use web-accessibility-and-semantics), or Material Design 3 (use material-design-systems).
---

# UI Visual & Page Design

## Objective

Produce brief-specific, distinctive visual identity, typography, layout, and conversion-focused page designs rather than generic template defaults.

## Activation conditions

- **Use when:** designing new pages, marketing/landing sites, or product UIs from scratch, or reshaping visual identity.
- **Do NOT use when:** configuring token pipelines/Tailwind/shadcn, writing motion physics, auditing existing UIs, fixing HTML/WCAG base, or building Material Design 3 UIs.

Make deliberate, brief-specific choices about palette, typography, layout, and copy so every interface looks intentionally designed rather than generated from model defaults. Where the user's brief pins a direction, the brief always wins.

## 1. Visual Direction & Anti-Default Calibration

- **Ground in the subject:** Pin one concrete subject, its audience, and the page's single job. Draw palette, typography, and layout vernacular from the subject's real world.
- **Avoid convergent AI defaults** when the brief leaves an axis free:
  1. Warm cream (`#F4F1EA`) + high-contrast serif display + terracotta accent.
  2. Near-black background + single acid-green or vermilion accent.
  3. Broadsheet hairlines + zero border-radius + dense newspaper columns.
- **Two-pass workflow:**
  1. **Plan:** Define a compact token system: 4–6 named hex/OKLCH colors, 2+ type roles (characterful display + complementary body + optional utility/mono), a layout concept, and one **Signature** element that embodies the brief.
  2. **Critique & build:** Review the plan against the brief; if any choice reads as a generic default for that category, revise it before writing code. Spend boldness in one place (the Signature) and keep everything around it disciplined.
- **Structure is information:** Use numbering (`01 / 02`), dividers, and labels only when they encode real sequence or structure: never as empty decoration.

## 2. UX Copywriting

- **Write from the user's side:** Name things by what people control, not system internals ("Notifications", not "Webhook config").
- **Active voice & consistency:** Controls state what happens ("Save changes", not "Submit") and keep the same verb across the flow ("Publish" → "Published").
- **Specificity over hype:** Plain verbs, sentence case, real numbers; ban filler ("revolutionize", "supercharge", "seamless", "world-class", "cutting-edge").
- **Errors & empty states:** Explain what happened and how to fix it in plain language: no apologies, no vagueness; empty screens invite the next action.

## 3. Conditional References (Load by Surface Type)

| Surface / Need | Reference |
|---|---|
| **Application UI** (dashboards, tables, toolbars, Lucide icons, stack/reuse first, no marketing bloat) | [references/application-ui.md](references/application-ui.md) |
| **Landing & marketing pages** (intake, layout A–D, conversion copy, SEO/AEO, tagline reveal, strict visual system) | [references/landing-page-system.md](references/landing-page-system.md) |
| **Page craft & layout architecture** (OKLCH layers, surface ladder, 12-col canvas, 17 compositions, 8 hero postures) | [references/craft-and-layout.md](references/craft-and-layout.md) |
| **Anti-slop gates & pre-ship sweep** (non-waivable Floor rules, Reflex checks, Finish checklist) | [references/anti-slop-gates.md](references/anti-slop-gates.md) |

## Web Research

Scale research to the brief; skip redundant searches when direction is pinned, and delegate broad domain/competitor benchmarking to **Researcher** → **Designer** before building.

- **Investigate before acting:** Domain visual vernacular, real typography pairings, conversion/landing benchmarks, and current SEO/structured-data (JSON-LD) or Core Web Vitals guidance.
- **Authoritative sources:** Official web/SEO specs (`developers.google.com/search`, `schema.org`, `web.dev`), recognized typography/design engineering publications (`fonts.google.com`, `practicaltypography.com`), and real production product sites in the target domain.
- **Query formulation & examples:** Pair domain + surface + concrete craft/conversion need:
  - `"B2B developer tool" landing page visual hierarchy case study`
  - `site:developers.google.com/search structured data SoftwareApplication JSON-LD`
  - `editorial typography pairing display sans serif web specimen`
- **Verify & apply:** Contrast multiple real references rather than copying one template, verify font availability/licensing and schema specs directly, and ground palette/layout decisions in verified domain examples.

## Related skills

- Web stacks: [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
- Adjacent design skills: [ui-architecture-and-design-systems](../ui-architecture-and-design-systems/SKILL.md), [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md), [ux-review-and-polish](../ux-review-and-polish/SKILL.md).
