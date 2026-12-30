# Functional, Boundary, and Lifecycle Test Methods

Covers **Unit**, **Functional**, **Component**, **Contract**, **Acceptance**, **Regression**, and **Smoke** tests.

## 1. Unit Tests
- **Scope:** single pure function, value object, state transition, or cohesive module rule with zero external I/O.
- **Rules:** deterministic clock/IDs, Arrange → Act → Assert, assert observable outcomes and unchanged state on rejection.
- **Avoid:** mocking pure domain objects or testing trivial getters/setters.

## 2. Functional Tests
- **Scope:** end-to-end behavior of a feature or API scenario against business rules (e.g., `POST /orders` creating an order and returning `201` with expected payload).
- **Rules:** cover happy path, invalid input (`400`/`422`), authn/authz (`401`/`403`), missing/conflict (`404`/`409`), and safe error output (`500`).

## 3. Component Tests
- **Scope:** one deployable/logical component (UI widget, React/Angular component, service slice, or DB repository adapter) tested against realistic local boundaries (`httptest`, Testcontainers, Testing Library, `testWidgets`).
- **Rules:** prefer real databases/rendered trees over mocking the component's own internals.

## 4. Contract Tests
- **Scope:** verify that API providers and consumers still agree on request/response schemas, status codes, headers, and event payloads (OpenAPI 3.1 validation, Pact, JSON Schema, consumer-driven tests).
- **Rules:** run in CI on both provider and consumer changes; version breaking changes explicitly.

## 5. Acceptance Tests
- **Scope:** validate that critical user/business workflows satisfy stakeholder acceptance criteria (e.g., checkout, onboarding, billing compliance).
- **Rules:** keep few, high-value, and focused on real user outcomes: avoid duplicating hundreds of unit cases at the E2E/acceptance layer.

## 6. Regression Tests
- **Scope:** prevent previously fixed bugs or broken contracts from reappearing.
- **Rules:** write the failing regression test *before* applying the fix; keep the test name tied to the invariant/behavior, not just a ticket number.

## 7. Smoke Tests
- **Scope:** ultra-fast post-deploy sanity check (health/readiness probe, DB ping, auth check, one critical read/write path).
- **Rules:** run automatically after deployment to gate traffic shift or trigger rollback; keep execution under ~60 seconds.

## Typical Stack Mapping

| Stack | Unit / Component | Functional / Acceptance | Contract |
|---|---|---|---|
| Go | `go test -race`, `httptest` | `//go:build integration` + Testcontainers | OpenAPI schema check |
| Java/Spring | JUnit 5, AssertJ, `@WebMvcTest` | `@DataJpaTest` + Testcontainers | Spring Cloud Contract / OpenAPI |
| Next.js / Angular | Vitest, Testing Library | Playwright | Zod / OpenAPI schema check |
| Flutter | `flutter_test` | `integration_test` | Schema/DTO decode tests |
| Rust/Dioxus | `cargo test` | Fullstack integration / Playwright | `serde` / OpenAPI schema check |
