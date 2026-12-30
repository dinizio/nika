---
name: angular
description: Implements, structures, reviews, and tests standalone, signals-first Angular 19+ applications - covering components, forms, zoneless change detection, inject(), SSR/hydration, HTTP gateways, optional DDD modeling for complex client domains, and integrated Vitest + Playwright testing. Use whenever building, scaffolding, reviewing, or testing an Angular/TypeScript app. Excludes visual identity/aesthetic direction, Tailwind/shadcn token setup, and pure WCAG base audits (use software-design skills).
---

# Angular Engineering and Testing

## Objective

Build, review, and test maintainable standalone, signals-first Angular 19+ features using official Angular patterns first, adding optional DDD sublayers only when complex client domain logic justifies them.

## Activation conditions

- **Use when:** building, scaffolding, reviewing, or testing Angular 19+ standalone components, Signals, forms, HTTP gateways, SSR/hydration, or Playwright/Vitest tests.
- **Do NOT use when:** building React/Next.js, Flutter, or backend APIs, or doing pure visual/a11y/design-token work (use `software-design` skills).

Baseline stack: Angular 19+, standalone components, `inject()`, Signals, zoneless change detection, built-in control flow syntax, and Vitest + Playwright for verification.

Naming principle is mandatory across the whole context: **Descriptive/Role-based Naming** or **Explicit Transformation Naming**.

Keep business ownership explicit, dependencies inward, and UI thin. Standalone components, signals, and functional dependency injection form the foundation; tactical DDD patterns protect real client-side invariants.

## Core rules

1. **Max 250 lines per file:** No `.ts` or `.html` file in the Angular project may exceed **250 lines**. Split large stores, pages, components, services, and spec files into cohesive helpers or subcomponents before crossing the limit.
2. Completely avoid creating DTO classes (use TypeScript `type`/`interface`).
3. Completely avoid mapper classes (use OpenAPI contracts directly; transform via pure functions only when UI shape differs significantly).
4. Appropriately documented responses in Swagger/OpenAPI must be consumed as contracts in frontend.
5. Do not use fake API in runtime flow; consume real API endpoints.
6. Components and providers are **standalone** by default (no `NgModule`).
7. Use the `inject()` function for dependency injection instead of constructor parameter injection - in services, guards, resolvers, and components alike.
8. Use the built-in control flow syntax (`@if`, `@for`, `@switch`) in templates; do not use legacy `*ngIf`/`*ngFor`/`*ngSwitch` directives.
9. Prefer **Signals** for state (`signal`, `computed`, `linkedSignal`, `input()`, `output()`); keep `Observable`s at the gateway/HTTP boundary and bridge with `toSignal`/`toObservable` or `firstValueFrom` when needed. **Never** use `effect()` to synchronize state.
10. Pin your Angular baseline explicitly and target zoneless change detection:

    | Version | Recommended API |
    | :--- | :--- |
    | Angular 19 (transition) | `provideExperimentalZonelessChangeDetection()` from `@angular/core` |
    | Angular 20 (stable) | `provideZonelessChangeDetection()` |
    | Angular 21+ (zoneless by default) | no provider required; verify `provideZoneChangeDetection` is not used |

    New bounded contexts should target zoneless; avoid `Zone.js`-implicit change detection in new code.
11. **No backend-style Repositories:** In frontend, remote HTTP communication is modeled with **Infrastructure Gateways**; in-memory reactive state is modeled with **Application Stores/Services** using Signals.
12. **Presentation layer split:** Routed orchestrators live in `presentation/pages/` (`*.page.ts`); reusable dumb components live in `presentation/components/` (`*.component.ts`).
13. **Immutable Domain Models:** No class-based Java Beans with private fields and empty getters/setters. Domain entities, commands, and queries are immutable TypeScript types (`Readonly<T>`).
14. **Asynchronous Safety:** Never navigate (`router.navigate()`) before async mutations resolve; manage `idle`, `loading`, `success`, and `error` states deterministically.
15. **Strict Code Guardrails & Linting:** Enforce the 3-tier API rules (Banned / Restricted / Legacy), DDD boundary bans, and SSR safety rules in [references/guardrails-and-linting.md](references/guardrails-and-linting.md) via ESLint and CI.

## Build order

Follow this order - load each reference only when you reach that step; don't front-load all of them.

| # | Step | Reference |
|---|------|-----------|
| 1 | Value objects (Branded types, validated primitives) | [references/value-objects.md](references/value-objects.md) |
| 2 | Enums/union types | - (plain TS union types, no reference needed) |
| 3 | Commands & Queries (Immutable types) | [references/commands-and-queries.md](references/commands-and-queries.md) |
| 4 | Domain services (Pure domain operations) | [references/domain-services.md](references/domain-services.md) |
| 5 | Entities/Aggregates (Immutable models) | - (reuse shared frontend core folder for ID/audit fields when available) |
| 6 | Domain events | [references/events.md](references/events.md) |
| 7 | Infrastructure gateways (Real API, no repositories) | [references/infrastructure-gateways.md](references/infrastructure-gateways.md) |
| 8 | Application services & Signal stores | [references/application-services.md](references/application-services.md) |
| 9 | Infrastructure contracts (OpenAPI types) | [references/rest-resources.md](references/rest-resources.md) |
| 10 | Presentation pages (Smart routed orchestrators) | [references/pages-and-orchestration.md](references/pages-and-orchestration.md) |
| 11 | Presentation components & forms | [references/components-and-forms.md](references/components-and-forms.md) |
| 12 | Route configuration, guards & interceptors | - (functional `CanActivateFn`/`HttpInterceptorFn`, lazy `loadComponent`/`loadChildren`) |

If the context needs to talk to another bounded context, add the **ACL layer** - see [references/acl-cross-context.md](references/acl-cross-context.md). Never let contexts call each other directly.

## Platform, Guardrails & Quality Guides

Load these guides as needed for SSR, enforcement, and verification:

- **SSR, Hydration & Hybrid Rendering:** [references/ssr-and-hydration.md](references/ssr-and-hydration.md): `@angular/ssr`, `RenderMode`, `TransferState`, runtime env vars, SEO, CSP, and keeping `domain/` pure.
- **Guardrails & ESLint Enforcement:** [references/guardrails-and-linting.md](references/guardrails-and-linting.md): 250-line file limit, banned/restricted/legacy API tables, DDD/SSR bans, and ESLint rules.
- **Testing & Quality Strategy:** [references/testing.md](references/testing.md): test placement, core vs. opt-in vs. over-engineering matrix, and AI testing guardrails.
- **Unit, Component & Integration Testing:** [references/testing-unit-and-functional.md](references/testing-unit-and-functional.md): Vitest for `domain/`, `application/`, `infrastructure/`, `presentation/`, and opt-in contract/property/mutation tests.
- **E2E, Performance & CI/CD Gates:** [references/testing-e2e-and-quality.md](references/testing-e2e-and-quality.md): Playwright E2E/smoke/a11y, `tsc --noEmit`, ESLint, coverage, Lighthouse CI, and CI cadence.
- **Security & Threat Modeling:** [references/testing-security.md](references/testing-security.md): lightweight STRIDE, XSS/SSRF/CSP checks, token hygiene, and security checklist.

## Official references & related skills

- **Angular Docs (Signals, Standalone, Testing, SSR, Style Guide):** https://angular.dev/
- **TypeScript Handbook:** https://www.typescriptlang.org/docs/handbook/
- **Vitest:** https://vitest.dev/
- **Playwright:** https://playwright.dev/

### Related skills
- [http-api-design](../http-api-design/SKILL.md): REST semantics, RFC 9457 Problem Details, pagination, idempotency, OpenAPI 3.1.
- [software-testing-qa](../software-testing-qa/SKILL.md): 20 testing & QA methods (including Stryker mutation, UI/UX, performance, threat modeling).
- [git-workflow](../git-workflow/SKILL.md): branch, commit, push, and PR workflow.
- [ddd](../ddd/SKILL.md): optional strategic/tactical domain modeling for complex frontend domains.
- Lifecycle: [implementation](../implementation/SKILL.md), [testing](../testing/SKILL.md).
- UI & Design: [ui-visual-and-page-design](../ui-visual-and-page-design/SKILL.md), [ui-architecture-and-design-systems](../ui-architecture-and-design-systems/SKILL.md), [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md), [ux-review-and-polish](../ux-review-and-polish/SKILL.md).

## Architectural references

- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* - strategic design and tactical patterns.
- Manfred Steyer, *Enterprise Angular: DDD and Microfrontends* - strategic domain slicing and context mapping in frontend architectures.
- Angular Official Documentation (`angular.dev`) - standalone components, signal-based reactivity, zoneless change detection, `@angular/ssr`, Vitest, and functional interceptors.
- TypeScript Handbook - branded types, discriminated unions, and compile-time immutability contracts.
