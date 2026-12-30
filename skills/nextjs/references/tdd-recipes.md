# Next.js TDD Recipes (Vitest, RTL, MSW & Playwright)

**When to use:** Layer-by-layer testing recipes for Next.js App Router (both feature-based and optional DDD contexts): covering domain model, commands/queries, application services, adapters, Client/Server Components, Server Actions, Route Handlers, mocking/data strategy, integration/E2E, commands, coverage, and checklists.

---

## 1. Domain Model, Commands & Queries

- **Domain Model (`domain/`, or pure business helpers in `features/<name>/`)**: Test without Next.js or infrastructure. Use **real** value objects, entities, and aggregates (never mock them). Cover valid/invalid creation, null/blank/malformed/boundary values, entity identity, aggregate invariants, valid/invalid state transitions, emitted domain events, and pure domain service policies. Skip trivial getters/setters/decorators.
- **Commands**: Valid creation, required fields, invalid IDs/strings/numbers/dates, business rule validation, immutability.
- **Queries**: Valid criteria, optional filters, pagination limits, invalid IDs/search terms, empty and non-empty results, read-only behavior.

---

## 2. Application Services & Infrastructure Adapters

- **Application services**: Mock external collaborators (repositories, gateways, outbound services). Cover:
  - Successful command and query flows, not-found cases, input/business-rule failures, external errors.
  - Persistence is **not** called on failure: `expect(repository.save).not.toHaveBeenCalled()`.
  - Query operations do not mutate state. Do not unit test transaction/framework internals.
- **Repositories & gateways**:
  - Do not unit test an adapter that merely delegates to an unchanged library API.
  - Test custom mapping, query, serialization, and error-handling logic.
  - Use integration tests against a disposable test DB for real queries, mappings, and migrations; use **MSW** for external HTTP integrations. Never connect tests to production DBs/APIs.

---

## 3. Components (Client & Server)

- **Client Components (`Vitest + React Testing Library + jsdom`)**:
  - Test observable behavior: content rendering, user interactions (`userEvent`), loading/success/empty/error states, validation messages, accessibility roles/labels/keyboard navigation, and action/callback invocation.
  - Prefer accessible queries: `screen.getByRole()`, `screen.getByLabelText()`, `screen.getByText()`. Do not assert internal React state or exact component trees.
- **Server Components**:
  - Assert rendered output for success, empty, and error states; verify parameters passed to application services/loaders.
  - Test `loading.tsx` / `error.tsx` route boundaries. Do not assert Next.js internals. Use integration/E2E when behavior depends on routing, caching, or the real server runtime.

---

## 4. Server Actions & Route Handlers

- **Server Actions**: Test as boundary adapters: input parsing & Zod validation, command creation, use-case invocation, success return values, domain/application errors, authorization failures, and cache revalidation (`revalidateTag` / `revalidatePath`).
  - Mock only required Next.js modules: `next/server`, `next/cache`, `next/headers` (remember `cookies()` is **async since Next 15**: do not confuse it with `NextRequest#cookies`), and third-party HTTP clients.
- **Route Handlers (`app/**/route.ts`)**: Test path/query params, headers, valid/invalid bodies, status codes and response bodies, authn/authz failures, not-found/conflict/unexpected errors, and delegation to the right use case. Use mocked services for unit tests; real boundary for integration tests.

---

## 5. Mocking & Test Data Strategy

- Mock only dependencies outside the unit under test (repositories, gateways, external services; Next.js modules only when testing an adapter that calls them).
- Keep value objects, commands, queries, entities, aggregates, and the class under test **real**.
- Prefer **MSW** over mocking `fetch` in every test. Avoid broad mocks that hide the behavior under test.
- Use simple, deterministic, scenario-named values and builders/factories for complex aggregates. Keep scenario data local; avoid unseeded randomness, shared mutable fixtures, and production seed data.

---

## 6. Integration, E2E & Execution Commands

- **Integration tests**: Real collaboration against disposable infrastructure: repository + test DB, Route Handler + application service, Server Action + Zod + use case, DB transactions/mappings, adapter + MSW.
- **Playwright E2E**: Critical user journeys only (navigation, protected routes, auth flows, form submission, RSC rendering, loading/empty/error pages, mutation outcomes after cache revalidation). Run against a production build:
  ```bash
  bun run build && bunx playwright test
  ```
- **Commands**:
  ```bash
  bun run test
  bun run test:unit
  bun run test:integration
  bun run test:e2e
  bun run test:coverage
  bunx vitest run path/to/file.test.ts
  bunx playwright test path/to/file.spec.ts
  ```

---

## 7. Coverage, Sequence, Pitfalls & Checklist

- **Coverage priority**: High on domain rules, value objects/aggregates, and application services; medium-high on Server Actions and Route Handlers; meaningful states/interactions on components; integration coverage for custom adapter logic; critical journeys in E2E. Run `vitest --coverage` in CI; do not chase 100% blindly or disable failing tests.
- **Recommended sequence**: (1) Value Objects → (2) Commands & Queries → (3) Entities & Aggregates → (4) Domain Services → (5) Application Services → (6) Repositories & Adapters → (7) Server Actions → (8) Route Handlers → (9) Client & Server Components → (10) Playwright E2E → (11) Coverage & CI.
- **Pitfalls to avoid**: DB/API in unit tests; mocking domain models; happy-path-only tests; asserting implementation details or framework internals; test order dependence; E2E for logic testable lower down; ignoring failing tests.
- **Checklist**:
  - [ ] Domain invariants, transitions, events, and boundaries tested with real objects.
  - [ ] Application services cover success/failure, `save` not called on failure, queries read-only.
  - [ ] Client Components use accessible RTL queries + `userEvent`; Server Components cover success/empty/error.
  - [ ] Server Actions & Route Handlers validate input, enforce auth, delegate, check status/revalidation.
  - [ ] AAA structure, behavioral names, deterministic/independent execution, MSW for HTTP, coverage in CI.
