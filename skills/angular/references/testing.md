# Testing Strategy (Angular DDD)

Tests verify behavior across bounded-context layers without coupling to internal implementation details. Target **Vitest** (Angular 21+ default; migrate away from deprecated Karma/Jasmine) for unit/component/integration tests and **Playwright** for end-to-end verification.

## Where Tests Live

Co-locate `*.spec.ts` files next to the unit under test inside each bounded context. Keep end-to-end Playwright specs at the repository root (`e2e/`).

```text
src/app/<context>/
  domain/
    model/valueobjects/*.value-object.spec.ts   # Pure unit tests (no TestBed)
    services/*.spec.ts                          # Pure domain service tests
  application/
    *.store.spec.ts                             # Signal store tests (fake/mocked gateways)
  infrastructure/
    gateways/*.gateway.spec.ts                  # Integration tests (HttpTestingController)
  presentation/
    components/*/*.component.spec.ts            # Component tests (TestBed + Harnesses)
    pages/*/*.page.spec.ts                      # Page orchestration tests

e2e/
  <flow>.spec.ts                                # Playwright E2E, smoke, a11y, acceptance
```

---

## Specialized Testing Guides

- [Unit, Component & Integration Testing](testing-unit-and-functional.md): Vitest for `domain/`, `application/`, `infrastructure/`, `presentation/`, and opt-in contract/property/mutation tests.
- [E2E, Performance & Quality Gates](testing-e2e-and-quality.md): Playwright E2E/smoke/a11y, `tsc --noEmit`, ESLint, coverage, Lighthouse CI, and CI/CD cadence.
- [Security Testing & Threat Modeling](testing-security.md): lightweight STRIDE, XSS/SSRF/CSP checks, token hygiene, and security checklist.

---

## When to Use Which Test Type

Distinguish **Core (required)** from **Conditional / Opt-in** to avoid over-engineering:

| Test Type | Tier | When to Use | Tool | Frequency |
|---|---|---|---|---|
| **Static Analysis** | Core | Verify strict types, templates, and DDD layer boundaries | `tsc --noEmit`, ESLint | Every commit, PR |
| **Linting** | Core | Enforce formatting, 250-line limit, and banned APIs | `eslint`, `prettier --check` | Every commit, PR |
| **Unit Tests** | Core | Pure VOs, entities, domain services, and Signal stores | Vitest (no DOM / no `TestBed` for domain) | Every commit, PR |
| **Component Tests** | Core | Standalone `input()`/`output()`, `@if`/`@for`, Material Harnesses | Vitest + `TestBed` | Every PR |
| **Integration Tests** | Core | Gateways, interceptors, guards, `TransferState`, SSR render | Vitest + `HttpTestingController` | Every PR |
| **Coverage** | Core | Track untested branches in `domain/` and `application/` | `@vitest/coverage-v8` (≥80% domain/app) | Every PR |
| **End-to-End Tests** | Core | Critical user journeys against real/mock server + SSR hydration | Playwright | Every PR / merge |
| **Smoke Tests** | Core | Confirm SSR/SPA serves HTTP 200 and renders without console errors | Playwright `@smoke` / `curl` | Post-build / deploy |
| **Accessibility Tests** | Core | WCAG checks in templates and rendered DOM | `angular-eslint` + `@axe-core/playwright` | Every PR |
| **Regression Tests** | Core | Full automated Vitest + Playwright suite on every change | Vitest + Playwright | Every PR |
| **Performance Tests** | Core | Bundle size limits and Core Web Vitals on SSR | Angular `budgets` + Lighthouse CI | PR to `main` / nightly |
| **Threat Modeling** | Core | Identify XSS, SSRF, auth, and token risks per context | Lightweight STRIDE (`docs/threat-model.md`) | Feature design / auth changes |
| **Functional Tests** | Conditional | Full store + gateway + router workflow verification | Vitest / Playwright | Complex workflows |
| **Acceptance Tests** | Conditional | Map E2E scenarios directly to user stories | Playwright | PR to `main` / release |
| **Contract Tests** | Conditional | Validate `infrastructure/contracts/` against backend OpenAPI | OpenAPI/Zod schema check or Pact | When backend API evolves |
| **Visual Regression** | Conditional | Catch unintended CSS/layout shifts on key views | Playwright `toHaveScreenshot()` | Opt-in / nightly |
| **Penetration Tests** | Conditional | Automated vulnerability scan on staging SSR | OWASP ZAP baseline / `npm audit` | Nightly / pre-release |
| **Mutation Tests** | Opt-in | Verify test strength on complex `domain/` logic | `@stryker-mutator/core` | Manual / weekly (never PR gate) |
| **Fuzz / Property-Based** | Opt-in | Test complex VO parsers or pricing/math invariants | `fast-check` | Only if rich domain parsers exist |
| **Benchmark Tests** | Opt-in | Measure hot pure-function throughput | `vitest bench` | On demand when optimizing |
| **Formal Verification** | Avoid | Mathematical proofs (TLA+/Alloy) - disproportionate for CRUD | TS branded types & discriminated unions | Out of scope |
| **UI/UX & Usability** | Manual | Heuristic review and real-user testing | Human review / user sessions | Periodic (not CI-automated) |

---

## AI Testing Guardrails

**Core rule:** A passing test is only valid if it verifies expected behavior from requirements or OpenAPI contracts, fails on real defects, and stays deterministic.

### Forbidden Anti-Patterns

- **Never use `NO_ERRORS_SCHEMA` or `CUSTOM_ELEMENTS_SCHEMA`** to silence missing component/provider imports.
- **Never mock `HttpClient` internals** in gateway integration tests; use `provideHttpClientTesting()` + `HttpTestingController`.
- **Never write tautological tests** (`expect(component).toBeTruthy()` alone without behavioral assertions).
- **Never test only happy paths:** cover validation failures, `401`/`403`/`500` HTTP errors, and empty/loading states.
- **Never use `.skip()` or weaken assertions** to make a failing suite pass.
- **Never use `setTimeout` / real timers** in tests; use `vi.useFakeTimers()` or signal/promise flushing.
- **Never hardcode real secrets** in test fixtures.
- **Never couple tests to private fields**; assert public signals, outputs, DOM state, or HTTP requests.
