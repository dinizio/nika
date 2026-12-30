# Unit, Component & Integration Testing

Use **Vitest** (`ng test` in Angular 21+) as the default runner. Keep every `*.spec.ts` file under **250 lines**.

## 1. Domain Unit Tests (Zero `TestBed`)

Test `domain/model/` and `domain/services/` as pure TypeScript functions-no `TestBed`, no DOM, no Angular DI:

- **Value Objects:** Test valid construction, boundary values, and rejection of invalid inputs.
- **Entities & Domain Services:** Test invariants, state transitions, and immutability (`Readonly<T>`).
- **Fuzz & Property-Based (Opt-in):** Only add `fast-check` (`fc.assert(fc.property(...))`) when a domain has non-trivial parsers, date/money math, or complex invariants. Skip for simple CRUD.

---

## 2. Application Store Tests (Functional / Unit)

Test `application/*.store.ts` with `TestBed` providing **in-memory fake gateways** (or `vi.fn()` returning `of(...)` / `throwError(...)`):

- Verify initial signal state (`idle`, empty lists).
- Verify loading → success transitions and computed views (`computed()`).
- Verify error handling (`error()` signal populated, loading reset to `false`, no unhandled rejections).
- Verify async safety: navigation or follow-up actions happen only after `firstValueFrom` resolves.

---

## 3. Infrastructure Integration Tests

Test `infrastructure/gateways/*.gateway.ts`, functional `HttpInterceptorFn`, and `CanActivateFn` guards using `provideHttpClient()` + `provideHttpClientTesting()`:

- Assert exact HTTP method, URL, headers (e.g., `Authorization` from `iamInterceptor`), and request body via `HttpTestingController`.
- Simulate `200`, `400`, `401`, `404`, `500` and verify error mapping.
- **SSR / Platform tests:** Test `TokenStorage` and error handlers under both browser and server platforms (`{ provide: PLATFORM_ID, useValue: 'server' }`) to guarantee zero `ReferenceError` on Node.js.
- **Contract Tests (Conditional):** When integrating with an external backend, validate gateway responses against OpenAPI schemas (e.g., `openapi-typescript` / Zod contract checks) in `infrastructure/contracts/*.spec.ts`.

---

## 4. Component & Page Tests

Test `presentation/components/` and `presentation/pages/` with `TestBed`:

- Always declare explicit imports/providers-**never** `NO_ERRORS_SCHEMA`.
- Set signal inputs via `fixture.componentRef.setInput('name', value)` and subscribe to `output()` events.
- Use `@angular/cdk/testing` (`TestbedHarnessEnvironment`) and Material Harnesses (`MatButtonHarness`, `MatTableHarness`, etc.) for Angular Material interactions instead of brittle CSS selectors.
- For `*.page.ts`, stub the Signal Store with controlled signals and verify orchestration (loading spinner, error banner, form submission -> store command).

---

## 5. Mutation Testing (Opt-in Only)

- Tool: `@stryker-mutator/core` with Vitest runner.
- Scope **strictly** to `src/app/*/domain/**/*.ts` (never run across UI components or templates).
- Run manually or in a weekly job-never as a blocking PR check.
