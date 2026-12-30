# E2E, Performance & Quality Gates

## 1. End-to-End, Acceptance, Smoke & Accessibility (Playwright)

Keep all Playwright tests under `/e2e/` at the repository root:

- **E2E & Regression:** Test critical user journeys (list, create, edit, auth flow) against the built app (SSR server + test/mock API). Fail the test if `page.on('pageerror')` or `console.error` reports hydration mismatches (`NG0500`) or uncaught exceptions.
- **Smoke (`@smoke`):** Fast post-build/post-deploy check verifying HTTP 200 and expected SSR HTML content on public routes (`/home`, `/about`, `/learning/courses`).
- **Acceptance (Conditional):** Map `/e2e/acceptance/*.spec.ts` to user story acceptance criteria when formal traceability is needed.
- **Accessibility:** Combine static template checks (`@angular-eslint/template/accessibility` in `eslint.config.js`) with `@axe-core/playwright` (`new AxeBuilder({ page }).analyze()`) on key routes.
- **Visual Regression (Conditional):** Use `expect(page).toHaveScreenshot()` only for stable design-system views in a consistent Linux/Docker CI environment.
- **Usability & UI/UX:** Evaluated via manual design/heuristic reviews and user sessions-do not attempt to fake these in CI.

---

## 2. Static Analysis, Linting & Coverage

Run on every PR before merging:

- **Typecheck (Static Analysis):** `npx tsc --noEmit` with `"strict": true` and `"strictTemplates": true`.
- **Linting & Formatting:** `npx ng lint` + `npx prettier --check .` enforcing:
  - Max 250 lines per file.
  - All banned APIs, `@ts-ignore`, explicit `any`, circular dependencies, and DDD boundary rules ([guardrails-and-linting.md](guardrails-and-linting.md)).
- **Coverage:** `npx ng test --watch=false --coverage` (`@vitest/coverage-v8`). Enforce ≥80% branch/line coverage on `domain/` and `application/`. Do not chase 100% coverage on thin template wiring.

---

## 3. Performance & Benchmarking

- **Bundle Budgets:** Configure strict `budgets` in `angular.json` (e.g., `initial` warning at `500kB`, error at `1MB`; `anyComponentStyle` warning at `4kB`, error at `8kB`).
- **Lighthouse CI (`@lhci/cli`):** Run against the SSR server in PRs to `main` or nightly to guard LCP, CLS, TTFB, and accessibility scores.
- **Benchmark Tests (Opt-in):** Use `vitest bench` (`*.bench.ts`) only when optimizing hot pure functions in `domain/services/`.

---

## 4. Recommended CI/CD Cadence

| Stage | Trigger | Checks |
|---|---|---|
| **Fast Gate** | Every PR | `prettier --check`, `ng lint`, `tsc --noEmit`, Vitest unit/component/integration + coverage, `ng build` (with `budgets`) |
| **Full Verification** | PR to `main` / Merge | Playwright E2E + `@axe-core/playwright` + SSR smoke check + Lighthouse CI |
| **Scheduled / Release** | Nightly / Pre-release | `npm audit`, OWASP ZAP baseline (if auth enabled), optional visual regression / Stryker on `domain/` |
