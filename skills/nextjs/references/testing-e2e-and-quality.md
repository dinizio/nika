# E2E Testing, Performance, and Quality Gates

End-to-end tests, visual checks, performance gates, and static analysis complement feature-level unit and integration tests.

---

## 1. Acceptance, Regression, and Smoke Tests

Keep end-to-end tests in `tests/e2e/*.spec.ts` using Playwright. Async Server Components, routing, cookies, and full request/response lifecycles require a real browser and running Next.js server.

### When to Use Each

- **Acceptance (PR smoke subset)**: Verify critical user flows end-to-end on every PR (login -> create resource -> reload -> verify persistence). Keep the PR subset small (3-5 flows) so feedback stays fast.
- **Full Regression**: Run the complete `tests/e2e/` suite before release or nightly to catch edge cases across secondary features and role permissions.
- **Smoke (Post-deploy)**: Run immediately after deployment against the live or staging environment: app startup + `GET /api/health` + 2-3 critical read/write flows.

### Example: Playwright Acceptance Test

```ts
// tests/e2e/items-flow.spec.ts
import { expect, test } from "@playwright/test";

test("user creates an item and sees it after reload", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@example.com");
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL("/items");
  await page.getByLabel("Title").fill("Quarterly report");
  await page.getByRole("button", { name: "Create" }).click();

  await expect(page.getByText("Quarterly report")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Quarterly report")).toBeVisible();
});
```

### Example: Post-Deploy Smoke Check

```ts
// tests/e2e/smoke.spec.ts
import { expect, test } from "@playwright/test";

test("health endpoint and home page respond", async ({ request, page }) => {
  const res = await request.get("/api/health");
  expect(res.ok()).toBe(true);

  await page.goto("/");
  await expect(page).toHaveTitle(/.+/);
});
```

---

## 2. UI/UX and Visual Regression

Use Playwright `toHaveScreenshot()` to detect unintended layout shifts, broken CSS, or missing assets.

### When to Use

- Key landing pages and authenticated dashboard shells.
- Shared design-system components and responsive breakpoints (desktop + mobile).
- Mask dynamic regions (timestamps, avatars, charts) so snapshots stay deterministic.

Run visual regression **nightly** (or behind an explicit label) rather than blocking every PR on minor font-rendering or anti-aliasing differences across OS runners.

```ts
// tests/e2e/visual.spec.ts
import { expect, test } from "@playwright/test";

test("dashboard shell matches baseline", async ({ page }) => {
  await page.goto("/items");
  await expect(page).toHaveScreenshot("items-dashboard.png", {
    fullPage: true,
    mask: [page.getByTestId("last-updated")],
  });
});
```

---

## 3. Usability Testing

Automated tests verify correctness, not whether users understand or can navigate the interface. Combine automated accessibility checks with manual audits and real-user feedback.

### When to Use

- Automated accessibility checks with `@axe-core/playwright` on key pages and interactive states to catch WCAG violations, missing labels, and contrast issues.
- Manual keyboard-navigation and screen-reader audits on critical forms, dialogs, and navigation flows.
- Periodic moderated or unmoderated task validation with real users when introducing new workflows or navigation changes.
- Session recordings and heatmaps (for example Microsoft Clarity or Hotjar) plus funnel analytics on key conversion or onboarding flows.
- Review drop-off steps, rage clicks, and form-abandonment points before scheduling UI refactors.

```ts
// tests/e2e/accessibility.spec.ts
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("items page has no detectable accessibility violations", async ({ page }) => {
  await page.goto("/items");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
```

---

## 4. Performance and Benchmarking

### Performance (Lighthouse CI and k6)

Run performance checks **nightly** or **pre-release**:

- **Lighthouse CI**: Measure Core Web Vitals (`LCP`, `INP`, `CLS`) and accessibility/SEO budgets on key routes against a production build (`next build && next start`).
- **k6**: Load test hot Route Handlers, Server Actions, and database-backed pages to uncover connection-pool exhaustion, N+1 queries, or slow indexes under concurrent traffic.

```js
// tests/perf/items-load.js (k6)
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 20,
  duration: "30s",
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE_URL}/api/health`);
  check(res, { "status is 200": (r) => r.status === 200 });
  sleep(1);
}
```

### Benchmarking (`vitest bench`)

Use `vitest bench` when optimizing hot pure functions, parsers, serialization, or heavy query builders -- not as a routine PR gate. Compare before/after numbers on the same machine.

```ts
// features/items/format.bench.ts
import { bench, describe } from "vitest";
import { buildItemSummary } from "./format";

const sampleItems = Array.from({ length: 500 }, (_, i) => ({
  id: `item-${i}`,
  title: `Item ${i}`,
  amountCents: i * 100,
}));

describe("buildItemSummary", () => {
  bench("summarizes 500 items", () => {
    buildItemSummary(sampleItems);
  });
});
```

---

## 5. Static Analysis, Lint, and Coverage

### Static Analysis and Formatting

- **TypeScript**: Enable `"strict": true` in `tsconfig.json` and run `tsc --noEmit` in CI.
- **ESLint**: Extend `eslint-config-next` (including Core Web Vitals and React hooks rules).
- **Prettier**: Enforce consistent formatting across TS, TSX, JSON, and Markdown.
- **Pre-commit**: Wire `husky` + `lint-staged` so staged files are formatted and linted before commit; re-verify full `tsc --noEmit` and `eslint` in CI.

### Test Coverage

Run Vitest coverage (`vitest run --coverage`) on feature business logic (`schemas.ts`, domain helpers, `actions.ts`) and `data-access.ts`:

- Coverage measures executed lines, not defect detection; pair coverage thresholds with selective mutation testing (`@stryker-mutator/core`) on critical logic.
- Enforce a **70-80% threshold** in CI on core feature logic and data access.
- Do **not** chase 100% coverage on thin glue code, Next.js page/layout wrappers, or generated types.

---

## 6. CI Cadence

Run checks at the cadence that balances fast feedback with thoroughness:

- **Pre-commit**: `lint-staged` (Prettier + ESLint on staged files).
- **Every Commit (local or fast CI)**: `tsc --noEmit`, unit tests (no DB).
- **Every PR**: Full lint + typecheck, unit tests, DB integration tests (`data-access.test.ts`), coverage check (70-80% on core logic), and PR smoke E2E subset.
- **Nightly**: Full Playwright E2E regression, `toHaveScreenshot()` visual regression, Lighthouse CI, and `k6` load tests.
- **Post-deploy**: Smoke tests (`GET /api/health` + 2-3 critical flows) against the deployed environment.
- **Test integrity**: Forbid `.skip()`, `.only()`, weakened assertions, or hardcoded real credentials in PRs and CI.

---

## 7. Checklist

- [ ] `tests/e2e/*.spec.ts` covers critical acceptance flows (login -> mutate -> reload -> verify).
- [ ] Smoke suite checks `/api/health` and 2-3 core flows immediately after deploy.
- [ ] Visual snapshots (`toHaveScreenshot()`) mask dynamic content and run nightly.
- [ ] Automated accessibility checks (`@axe-core/playwright`), manual keyboard audits, and usability funnels/session recordings cover key flows.
- [ ] Lighthouse CI tracks `LCP`, `INP`, and `CLS` on production builds nightly or pre-release.
- [ ] `k6` load tests validate Route Handlers and DB queries under concurrency.
- [ ] `vitest bench` is used on demand when optimizing hot functions or heavy queries.
- [ ] `tsconfig.json` has `strict: true`; ESLint (`eslint-config-next`) and Prettier run in `husky` + `lint-staged` and CI.
- [ ] Vitest coverage enforces 70-80% on business logic and `data-access.ts` without chasing 100% on glue code, paired with selective mutation testing on critical logic.
- [ ] Test suites contain no `.skip()`, `.only()`, weakened assertions, or hardcoded real credentials.
