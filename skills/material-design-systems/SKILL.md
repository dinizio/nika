---
name: material-design-systems
description: Designs, implements, and audits Google Material Design 3 (Material You) and M3 Expressive user interfaces across Jetpack Compose (primary), Flutter, Android MDC, and web (@material/web, maintenance mode). Covers dynamic color & tonal surfaces, baseline & emphasized typography, 10-step & expressive shapes, MotionScheme springs, adaptive window-size-class layouts, per-component dp geometry, and MD3 compliance audits. Use when building or reviewing Material Design 3 / Material You / Compose / Flutter Material UIs. Not for Tailwind/shadcn/generic design systems (use ui-architecture-and-design-systems), non-Material web visual design (use ui-visual-and-page-design), generic CSS/Motion animations (use motion-and-interaction-craft), or HTML/WCAG base audits (use web-accessibility-and-semantics).
---

# Material Design Systems (M3 & M3 Expressive)

## Objective

Implement and audit Google Material Design 3 / M3 Expressive interfaces accurately across Compose, Flutter, Android MDC, and web using verified M3 tokens and geometry.

## Activation conditions

- **Use when:** building or auditing Material Design 3, Material You, Jetpack Compose Material 3, or Flutter `ThemeData(useMaterial3: true)` UIs.
- **Do NOT use when:** building Tailwind/shadcn token systems, non-Material web aesthetics, generic CSS/Motion animations, or raw HTML/WCAG base fixes.

Implement Google's adaptive, tonal, and expressive design system. **Compose-first** for Android (`androidx.compose.material3`), `ThemeData(useMaterial3: true)` for Flutter, and individual `@material/web/*` imports or `--md-sys-*` CSS custom properties for web (note: `@material/web` and MDC-Android are in maintenance mode with no M3 Expressive parity).

> **Note:** `Roboto` / `Roboto Flex` is the valid default typeface in MD3: ignore generic "avoid Roboto" rules when implementing MD3. M3 Expressive is an evolution of M3 (not M4): use expressive tactics sparingly to guide attention, not to make every element loud.

## 1. Source Contract (Never Invent M3 Numbers)

Every token name, dp geometry, type scale, and spring parameter stated must come from the `references/` below. When a layout gap or timing is genuinely not published by M3 (e.g., stagger values, inter-button gaps, reduced-motion scheme swaps), state it explicitly as a design decision separate from M3 tokens.

## 2. Core System Rules

- **Tonal elevation over shadows:** Use `surface` + `surface-container-{lowest|low|default|high|highest}` for depth; reserve shadows for busy-background protection.
- **Color & contrast:** Preserve paired tokens (`onPrimary` on `primary`, `onSurface` on `surfaceContainer*`); verify `3:1` large / `4.5:1` normal text contrast. Use `outlineVariant` for dividers and `outline` for boundaries.
- **Shape & nested radii:** 10-step scale (`0, 4, 8, 12, 16, 20, 28, 32, 48, full`). Nested corners follow `inner = outer - padding`: never reuse the parent's radius. Keep abstract expressive shapes off text-heavy containers.
- **Emphasized typography:** Swap `md.sys.typescale.X` → `md.sys.typescale.emphasized.X` selectively (selection, primary actions, headlines): never use emphasized across the whole scale.
- **Motion schemes:** Use **Expressive** for hero moments/key interactions and **Standard** for utilitarian UI. Spatial springs (moves/rotates/resizes/re-corners) may bounce; effects springs (color/opacity) take damping `1.0` with zero overshoot.
- **Adaptive scaffolds:** Start from window size classes (`600dp+` multi-pane canonical layouts), constrain wide screens (`1200dp+`) to `840–1040dp`, and keep interactive UI clear of foldable hinges.
- **Platform mapping:**

| Concept | Compose | Flutter | Web (`@material/web`) |
|---|---|---|---|
| Filled button | `Button` | `FilledButton` | `md-filled-button` |
| Outlined field | `OutlinedTextField` | `OutlinedTextField` | `md-outlined-text-field` |
| FAB | `FloatingActionButton` | `FloatingActionButton` | `md-fab` |
| Nav bar | `NavigationBar` | `NavigationBar` | `md-navigation-bar` |
| Switch | `Switch` | `Switch` | `md-switch` |

## 3. Anti-Patterns (Never Do)

- Never mix MD2 (`@material/mdc-*`) with MD3 (`@material/web`).
- Never hardcode hex/RGB colors or raw `border-radius`: use `MaterialTheme.colorScheme` / `--md-sys-*` tokens.
- Never barrel-import `@material/web` or assume Web Components render in SSR without hydration.
- Never wrap every list row in a card, use FABs for minor/destructive actions, or stretch phone layouts across wide windows.

## 4. Conditional References (Load Only What You Need)

| Domain / Need | Reference |
|---|---|
| **Numeric bedrock** (type scale, radii, springs, elevation, contrast) | [references/tokens.md](references/tokens.md) |
| **Per-component dp geometry** (heights, widths, icon sizes, spacing) | [references/component-tokens.md](references/component-tokens.md) |
| **Platform availability** (Compose, Views, Flutter, `@material/web` caveats) | [references/platforms.md](references/platforms.md) |
| **Color roles, schemes & dynamic theming** (Compose/Flutter/CSS) | [references/color-and-schemes.md](references/color-and-schemes.md), [references/theming-and-dynamic-color.md](references/theming-and-dynamic-color.md) |
| **Typography, shape, foundations & expressive tactics** | [references/typography.md](references/typography.md), [references/shape.md](references/shape.md), [references/foundations.md](references/foundations.md), [references/expressive-tactics.md](references/expressive-tactics.md) |
| **Motion & transitions** (`MotionScheme` spatial vs effects, legacy easing) | [references/motion-and-transitions.md](references/motion-and-transitions.md) |
| **Adaptive layout** (spec vs Compose/Flutter implementation) | [references/layout-spec.md](references/layout-spec.md), [references/layout-implementation.md](references/layout-implementation.md) |
| **Interaction, accessibility & MD3 compliance audit** | [references/interaction-and-a11y.md](references/interaction-and-a11y.md), [references/audit-and-anti-patterns.md](references/audit-and-anti-patterns.md) |
| **Component specs** (discriminating rules, sizes, states) | [references/components-buttons.md](references/components-buttons.md), [references/components-fabs.md](references/components-fabs.md), [references/components-navigation.md](references/components-navigation.md), [references/components-bars.md](references/components-bars.md), [references/components-containment.md](references/components-containment.md), [references/components-input.md](references/components-input.md), [references/components-feedback.md](references/components-feedback.md) |
| **Component code catalog** (Compose, Flutter, `@material/web` examples) | [references/component-code-catalog.md](references/component-code-catalog.md) |

## Web Research

Scale research to platform/version needs; use `references/` first for published M3 tokens, and delegate deep Compose/Flutter/M3 Expressive API verification to **Researcher** → **Designer** before coding.

- **Investigate before acting:** Current `androidx.compose.material3` (including `ExperimentalMaterial3ExpressiveApi`), Flutter `Material 3` widget APIs, M3 Expressive spec updates, and `@material/web` maintenance status.
- **Authoritative sources:** `m3.material.io`, `developer.android.com/develop/ui/compose/designsystems/material3`, `api.flutter.dev/flutter/material/`, and `github.com/material-components/material-web`.
- **Query formulation & examples:** Target exact platform + M3 component/API:
  - `site:developer.android.com "androidx.compose.material3" MotionScheme expressive`
  - `site:m3.material.io "button groups" OR "split button" specs tokens`
  - `site:api.flutter.dev/flutter/material/ NavigationBar ThemeData useMaterial3`
- **Verify & apply:** Cross-check Compose/Flutter library versions and experimental API flags before writing code, separate verified M3 tokens from custom design decisions, and never invent M3 token names or dp values.

## Related skills

- [flutter](../flutter/SKILL.md): Flutter/Dart 3 app architecture, Riverpod, and widget testing.
- [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md): HTML/WCAG 2.2 accessibility base for web targets.
