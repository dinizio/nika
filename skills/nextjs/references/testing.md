# Testing Strategy

Tests verify behavior across layers without coupling to internal implementation details.

## Where Tests Live

Co-locate unit, integration, and component tests inside each feature folder (`features/<name>/*.test.ts(x)`). Keep end-to-end Playwright specs at the repository root (`tests/e2e/*.spec.ts`).

```text
features/<name>/
  schemas.test.ts          # Pure unit tests for Zod schemas and domain rules
  data-access.test.ts      # Integration tests against a real test database
  actions.test.ts          # Server Action tests (mocked data-access or real DB)
  components/*.test.tsx    # Client component tests with Testing Library

tests/e2e/
  <flow>.spec.ts           # Playwright E2E tests (async Server Components, full flows)
```

---

## Specialized Testing Guides

- [Unit, Functional, and Contract Testing](testing-unit-and-functional.md) -- Vitest, Testing Library, `msw`, test databases, property-based/fuzz testing, contract checks, and mutation testing.
- [E2E, Performance, and Quality Gates](testing-e2e-and-quality.md) -- Playwright acceptance/regression/smoke, static analysis, lint, coverage, visual/usability checks, performance, benchmarking, and CI cadence.
- [Security Testing and Threat Modeling](testing-security.md) -- STRIDE threat modeling, App Router penetration checks, and formal verification.

---

## When to Use Which Test Type

| Test Type | When to Use | Tool | Frequency | Guide |
| --- | --- | --- | --- | --- |
| Unit Tests | Verify a single function, Zod schema, or domain rule in isolation | Vitest, pure functions, `vi.mock` | Every commit, PR | [unit-and-functional](testing-unit-and-functional.md) |
| Functional Tests | Verify a feature workflow (action + validation + data access) produces the right outcome | Vitest + real test DB or `msw` | Every PR | [unit-and-functional](testing-unit-and-functional.md) |
| Component Tests | Verify a `'use client'` component renders and handles user events | Vitest + `@testing-library/react` | Every PR | [unit-and-functional](testing-unit-and-functional.md) |
| Fuzz Tests | Throw malformed, unexpected, or random payloads at parsers, webhooks, and Route Handlers | `fast-check` / fuzzers | Nightly or pre-release | [unit-and-functional](testing-unit-and-functional.md) |
| Property-Based Tests | Prove mathematical or domain invariants hold across generated input spaces | `fast-check` in Vitest | PR or nightly (schemas, money, auth) | [unit-and-functional](testing-unit-and-functional.md) |
| Contract Tests | Ensure producer and consumer agree on Route Handler, webhook, or DTO shapes | Zod shared schemas, Pact | Every PR across boundaries | [unit-and-functional](testing-unit-and-functional.md) |
| Mutation Tests | Verify tests catch injected bugs in critical logic (auth, billing, permissions) | `@stryker-mutator/core` | Weekly | [unit-and-functional](testing-unit-and-functional.md) |
| Static Analysis | Verify types, imports, and module boundaries are sound | `tsc --noEmit`, ESLint | Pre-commit, PR | [e2e-and-quality](testing-e2e-and-quality.md) |
| Lint Tests | Enforce formatting and static code quality rules | `eslint`, `prettier --check` | Pre-commit, PR | [e2e-and-quality](testing-e2e-and-quality.md) |
| Coverage Tests | Identify untested branches in business logic and `data-access.ts` | `vitest --coverage` | PR (70-80% threshold) | [e2e-and-quality](testing-e2e-and-quality.md) |
| Acceptance Tests | Verify user stories end-to-end against business criteria | Playwright E2E specs | Every PR (smoke subset) | [e2e-and-quality](testing-e2e-and-quality.md) |
| Regression Tests | Ensure existing features and fixed bugs keep working after changes | Vitest + Playwright full suite | Every PR / pre-merge | [e2e-and-quality](testing-e2e-and-quality.md) |
| Smoke Tests | Confirm a deployed app is alive and serving critical routes | Playwright / `curl` on `/api/health` | Post-deploy | [e2e-and-quality](testing-e2e-and-quality.md) |
| UI/UX Tests | Catch unintended layout, CSS, or responsive regressions | Playwright `toHaveScreenshot()` | Nightly | [e2e-and-quality](testing-e2e-and-quality.md) |
| Usability Tests | Verify real-user workflows, keyboard navigation, and accessibility | `axe-core`, Clarity/Hotjar, manual audit | Periodic / pre-release | [e2e-and-quality](testing-e2e-and-quality.md) |
| Performance Tests | Check Core Web Vitals budgets and endpoint latency under load | Lighthouse CI, `k6` | Nightly / pre-release | [e2e-and-quality](testing-e2e-and-quality.md) |
| Benchmark Tests | Measure throughput or latency of hot functions and queries | `vitest bench` | On demand when optimizing | [e2e-and-quality](testing-e2e-and-quality.md) |
| Penetration Tests | Test for auth bypass, IDOR, XSS/SQLi, and leaked secrets | `bun audit`, OWASP ZAP, manual checks | Periodic / pre-release | [security](testing-security.md) |
| Threat Modeling | Identify trust boundaries, assets, and attack surfaces early | STRIDE review of actions, routes, DTOs | Feature design | [security](testing-security.md) |
| Formal Verification | Prove state machine or concurrency invariants mathematically | TLA+ / Alloy | Extreme-risk flows only | [security](testing-security.md) |

---

## AI Testing Guardrails

**Core rule:** A passing test is only valid if it verifies expected behavior from requirements or contracts, fails on real defects, and stays deterministic.

**Agent rule:** Never allow the same agent to generate tests, alter expectations to make them pass, and self-approve without independent review.

### Forbidden Anti-Patterns

| Anti-Pattern | Rule |
| --- | --- |
| Overmocking / Mocked Integration Tests | Never mock Prisma/Drizzle in `data-access.test.ts`; test DB-backed boundaries against a real test database. |
| Tautological & Assert-Nothing Tests | Never test mock wiring or omit meaningful assertions (`expect(res).toBeDefined()` alone is invalid). |
| Happy-Path-Only & Missing Negative Tests | Always test auth (`401`/`403`), Zod validation failures, rate/size limits, and dependency errors. |
| Coverage Gaming | High line coverage (e.g., 95%) with a low mutation score is worthless; pair coverage with selective mutation testing. |
| Self-Fulfilling Tests | Never copy buggy runtime behavior into expectations (e.g., asserting `200` when the contract requires `403`). |
| Test Modification to Pass | Never delete assertions, add `.skip()`, or replace real integration tests with mocks just to turn a suite green. |
| Hardcoded Credentials | Never embed real tokens, API keys, or production secrets in test files or fixtures. |
| Swallowed Errors | Never wrap assertions in broad `try/catch` blocks that hide failures or skip error checks. |
| Flaky Tests | Never rely on real wall-clock timers, sleep delays, shared mutable state, or non-deterministic ordering. |
| Snapshot Abuse | Never use large snapshots for components, payloads, or routes in place of explicit behavioral assertions. |
| Implementation Coupling | Never assert private helpers, internal call counts, or query structure when observable behavior defines the contract. |
| Test Duplication | Never copy-paste near-identical test blocks; use `it.each` / parameterized cases for input variants. |
