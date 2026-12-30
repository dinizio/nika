---
name: ui-architecture-and-design-systems
description: Architects scalable design systems, token hierarchies, theming infrastructure, and component libraries. Covers primitive/semantic/component tokens, CSS custom properties, light/dark & multi-brand theming, Figma/Style Dictionary pipelines, Tailwind CSS v4 (@theme, OKLCH), shadcn/ui (components.json, registries, presets, Base vs Radix), and scalable React composition patterns (compound components, React 19). Use when creating design tokens, building or refactoring component libraries, configuring Tailwind v4 or shadcn/ui, or fixing boolean prop proliferation. Not for visual aesthetic direction or marketing copy (use ui-visual-and-page-design), motion physics (use motion-and-interaction-craft), UX audits (use ux-review-and-polish), base HTML/WCAG semantics (use web-accessibility-and-semantics), or Material Design 3 (use material-design-systems).
---

# UI Architecture & Design Systems

## Objective

Build scalable, multi-theme design token architectures and composable component libraries grounded in W3C Design Tokens, Tailwind v4, and shadcn/ui standards.

## Activation conditions

- **Use when:** designing token hierarchies, theming pipelines, Tailwind v4/shadcn/ui setups, or refactoring component APIs.
- **Do NOT use when:** setting visual identity/marketing copy, tuning motion physics, running UX audits, fixing raw HTML/WCAG semantics, or building Material Design 3 apps.

Build maintainable, multi-theme UI foundations using semantic token hierarchies, composable component APIs, and stack-specific primitives.

## Core Principles

1. **Three-tier token hierarchy:** `Primitive` (raw values, e.g. `--color-gray-900`) → `Semantic` (purpose, e.g. `--text-primary`, `--surface-elevated`) → `Component` (specific, e.g. `--button-bg`). Name tokens by purpose, never visual appearance.
2. **Components consume semantic tokens only:** Never hardcode hex/OKLCH literals or raw utility colors inside components; every token must adapt across light/dark and brand themes.
3. **Compose over boolean flags:** Avoid boolean prop proliferation (`isCompact`, `showHeader`, `withFooter`). Use compound components, shared context (`{ state, actions, meta }`), slots, and explicit variants.
4. **Reuse existing primitives first:** Check installed shared components and registries before building custom UI from scratch.
5. **Treat tokens as versioned APIs:** Use semver, deprecate gradually, and automate Figma-to-code sync (e.g., Style Dictionary) in CI/CD.

## Quick Start: Token Layer

```typescript
const tokens = {
  primitive: { gray: { 50: "#fafafa", 900: "#171717" }, blue: { 500: "#3b82f6" } },
  semantic: {
    light: { "text-primary": "var(--color-gray-900)", "surface-default": "#ffffff" },
    dark:  { "text-primary": "var(--color-gray-50)",  "surface-default": "var(--color-gray-900)" },
  },
};
```

## Conditional References (Load Only for Active Stack)

| Stack / Task | Reference |
|---|---|
| Token pipelines, Style Dictionary, multi-brand theming, polymorphic/headless patterns | [references/design-system-details.md](references/design-system-details.md) |
| **Tailwind CSS v4** (`@theme`, `@custom-variant dark`, OKLCH, v3→v4 migration, CVA) | [references/tailwind-v4.md](references/tailwind-v4.md) |
| **React composition** (compound components, state lifting, React 19 `use()` / no `forwardRef`) | [references/react-composition.md](references/react-composition.md) |
| **shadcn/ui** (`components.json`, CLI workflow, registries, presets, updating components) | [references/shadcn.md](references/shadcn.md) |
| shadcn/ui: Base UI (`render`) vs Radix (`asChild`) | [references/shadcn-base-vs-radix.md](references/shadcn-base-vs-radix.md) |
| shadcn/ui: Forms (`FieldGroup`, `Field`, `InputGroup`, `ToggleGroup`) | [references/shadcn-forms.md](references/shadcn-forms.md) |
| shadcn/ui: Component composition & overlays | [references/shadcn-composition.md](references/shadcn-composition.md) |
| shadcn/ui: Chat UI (`MessageScroller`, `Message`, `Bubble`, `Attachment`) | [references/shadcn-chat.md](references/shadcn-chat.md) |
| shadcn/ui: Icons (`data-icon`, object props, sizing) | [references/shadcn-icons.md](references/shadcn-icons.md) |
| shadcn/ui: Styling (`gap-*`, `size-*`, `truncate`, `cn()`, semantic colors) | [references/shadcn-styling.md](references/shadcn-styling.md) |

## Common Pitfalls

- **Token sprawl & circular refs:** Mixing camelCase/kebab-case or skipping the semantic tier.
- **Missing dark/high-contrast adaptation:** Hardcoded values or tokens defined only in dark mode.
- **Registry drift (shadcn):** Importing uninstalled components, guessing registries, or overwriting local edits without `--dry-run` / `--diff`.

## Web Research

Scale research to task complexity; skip redundant lookups for settled local patterns, and delegate deep multi-source comparisons to **Researcher** → **Designer** before implementing.

- **Investigate before acting:** Current API/CLI syntax for the target stack (Tailwind CSS v4 `@theme` directives, shadcn/ui CLI/registry schemas, W3C Design Tokens spec, React 19 composition APIs), breaking changes, and real component library examples.
- **Authoritative sources:** Official docs (`tailwindcss.com`, `ui.shadcn.com`, `react.dev`, `tr.designtokens.org`, `styledictionary.com`) and official GitHub repos/release notes.
- **Query formulation & examples:** Combine product + version + exact feature/API:
  - `"tailwindcss v4" "@theme" custom-variant dark oklch`
  - `site:ui.shadcn.com components.json registry preset CLI`
  - `"W3C Design Tokens" format specification alias semantic tokens`
- **Verify & apply:** Cross-check release dates and changelog notes to avoid deprecated v3/legacy patterns, inspect actual repo examples before adopting a pattern, and never cite unverified APIs or registry URLs.

## Related skills

- [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md): CSS variable base, contrast, and semantic HTML.
- Web stacks: [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
