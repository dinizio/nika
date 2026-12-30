# E2E, Quality, and Performance Testing

Practical verification layers for Dioxus fullstack applications beyond unit and integration tests.

## Acceptance Tests

Run Playwright specs in `e2e/*.spec.ts` against a running fullstack binary (not a mocked API) for critical user flows: sign-up/login, primary CRUD, checkout/payment, and role-gated actions.

```ts
// e2e/auth.spec.ts
import { test, expect } from "@playwright/test";

test("user signs in and sees dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("alice@example.com");
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});
```

## Regression Tests

Combine `insta` snapshot tests with `dioxus-ssr` to catch unintended HTML, attribute, or routing regressions on components without launching a browser.

```rust
#[test]
fn order_summary_renders_expected_html() {
    let html = dioxus_ssr::render_element(rsx! {
        OrderSummary { total_cents: 2500, currency: "USD" }
    });
    insta::assert_snapshot!(html);
}
```

Review snapshot diffs explicitly with `cargo insta review` instead of blindly overwriting `.snap` files.

## Smoke Tests

Run a fast post-deploy check that verifies process startup, DB connectivity, and the `/health` endpoint before routing production traffic.

```bash
curl -fsS --max-time 5 "$BASE_URL/health" | grep -q '"status":"ok"'
```

Keep `/health` unauthenticated, fast, and backed by a lightweight dependency check (e.g., `SELECT 1`).

## UI/UX and Accessibility Tests

- **Component state tests**: render empty, loading, error, and populated states with `dioxus-ssr` or headless browser mounts.
- **Visual regression**: capture Playwright screenshots (`await expect(page).toHaveScreenshot()`) on key viewports (mobile and desktop).
- **Accessibility**: run `@axe-core/playwright` on every critical route to fail CI on serious/critical WCAG violations.

```ts
// e2e/a11y.spec.ts
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("home page has no critical accessibility violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
});
```

## Usability Tests

Automated suites cannot measure comprehension or workflow friction. Run periodic manual sessions (5 users per major flow release) and review real-user feedback/session metrics on key funnels (onboarding, search, checkout) to catch confusing copy, dead ends, and layout shifts.

## Performance and Benchmark Tests

Use `criterion` for hot Rust domain functions, serialization, and query builders, and `k6` (or Artillery) for HTTP and `#[server]` endpoint load testing.

```rust
// benches/pricing.rs
use criterion::{black_box, criterion_group, criterion_main, Criterion};
use app::features::billing::calculate_total_cents;

fn bench_pricing(c: &mut Criterion) {
    c.bench_function("calculate_total_cents", |b| {
        b.iter(|| calculate_total_cents(black_box(1999), black_box(3), black_box(10)))
    });
}

criterion_group!(benches, bench_pricing);
criterion_main!(benches);
```

Run `k6` against staging to verify p95 latency and error rates under expected peak concurrency before major releases.

## Static Analysis, Lint, and Coverage

Run these gates in CI on every pull request:

```bash
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo audit
cargo deny check
cargo llvm-cov nextest --all-features --lcov --output-path lcov.info
```

- Target **70-85% line/region coverage** on domain logic and `#[server]` functions; do not chase 100% on thin UI glue.
- Pair coverage with selective mutation testing (`cargo mutants`) on core domain rules so high coverage actually reflects strong assertions.

## CI Cadence and Checklist

- **Every PR**: `fmt`, `clippy`, `nextest` (unit + integration), `insta` snapshot check, `audit`, `deny`, `llvm-cov`, and critical Playwright E2E + `@axe-core/playwright`.
- **Nightly / Pre-release**: `cargo mutants`, `criterion` benchmarks, `k6` load tests, full visual screenshot suite.
- **Post-deploy**: `/health` smoke test.

Checklist before merging:
- [ ] Zero `#[ignore]` in Rust tests and zero `.skip()` / `.only()` in Playwright specs.
- [ ] Zero weakened assertions (do not replace exact checks with `is_ok()` or loose regexes to make CI pass).
- [ ] All `insta` snapshots reviewed and committed.
- [ ] Coverage on changed domain/server modules meets 70-85% without skipping error paths.
