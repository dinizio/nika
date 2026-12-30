# Testing Strategy

Practical testing guide for feature-based Rust + Dioxus fullstack applications.

## Where Tests Live

- **Co-located unit and component tests**: `crates/app/src/<feature>/tests.rs` (or `#[cfg(test)] mod tests` inside `<feature>/model.rs`, `<feature>/ui.rs`, or `<feature>/server.rs`).
- **Crate integration tests**: `crates/app/tests/` for multi-feature server function flows, Axum router tests, and real database integration.
- **End-to-end tests**: `e2e/` using Playwright against a running Dioxus fullstack server.

```text
crates/app/
  src/<feature>/
    tests.rs          # unit, component, and property tests for the feature
  tests/
    auth_flow.rs      # integration tests across features / DB / HTTP
e2e/
  tests/
    checkout.spec.ts  # Playwright browser acceptance & smoke tests
```

## AI Testing Guardrails

**Core rule**: Tests exist to catch defects and prove behavior against real requirements, never to turn CI green by weakening assertions.

**Agent separation rule**: Never allow the same agent to generate tests, alter expectations to pass, and self-approve. Separate implementation from test review or use an independent verifier when fixing failing tests.

### Forbidden Anti-Patterns

| Anti-Pattern | Why It Fails | Required Fix |
| --- | --- | --- |
| Overmocking / Mocked Integration Tests | Mocks fake SQL/HTTP success while real queries or migrations break | Use `sqlx::test` / real test DB for persistence; limit HTTP mocks (`wiremock`) to external services |
| Tautological & Assert-Nothing | `assert!(true)` or asserting `result == result` never catches regressions | Assert specific domain outputs, status codes, DB state, or rendered DOM nodes |
| Happy-Path-Only & Missing Negative Tests | Leaves auth bypasses, validation gaps, and error paths untested | Require negative tests for unauthorized access, invalid input, and missing records |
| Coverage Gaming | Calling functions without meaningful assertions inflates line coverage | Pair coverage checks with behavior assertions and periodic `cargo-mutants` runs |
| Self-Fulfilling Tests | Copying buggy implementation logic into test expectations locks in bugs | Derive expected values independently from specs and domain rules |
| Test Modification to Pass / `#[ignore]` | Weakening assertions or adding `#[ignore]` hides real regressions | Fix the code under test, or track a linked issue if a test is genuinely obsolete |
| Hardcoded Credentials | Embedding real tokens or production secrets leaks credentials in git | Use ephemeral test fixtures, env vars, or generated dummy values |
| Swallowed Errors | `let _ = ...` or `.ok()` silently ignores setup or assertion failures | Propagate errors with `?` or assert `is_ok()` / `is_err()` explicitly |
| Flaky Tests | `sleep(...)`, shared mutable state, or wall-clock assumptions fail randomly | Use deterministic clocks, isolated DB transactions, and explicit readiness checks |
| Snapshot Abuse | Giant unreviewed HTML snapshots break on trivial markup edits and get blindly updated | Assert key semantic text, roles, and state transitions with targeted checks |
| Implementation Coupling | Testing private helper internals makes safe refactoring break the suite | Test through public feature APIs, server functions, and rendered component output |
| Test Duplication | Copy-pasting test setup across files slows maintenance and hides gaps | Extract small local builders/fixtures inside `tests.rs` or `tests/common/` |

## When to Use Which Test Type

| Test Type | When to Use | Tool | Priority | Guide |
| --- | --- | --- | --- | --- |
| Unit | Pure domain rules, value objects, pricing, validation, server helpers | `cargo test` / `cargo nextest` | P0 | [unit-and-functional](testing-unit-and-functional.md) |
| Functional | Server functions, Axum handlers, auth, real DB persistence | `tokio::test`, `sqlx::test`, `wiremock` | P0 | [unit-and-functional](testing-unit-and-functional.md) |
| Component | Dioxus UI rendering, conditional states, props, basic interactions | `dioxus-ssr`, `VirtualDom`, `pretty_assertions` | P0 | [unit-and-functional](testing-unit-and-functional.md) |
| Fuzz | Parsers, deserializers, untrusted payloads, critical endpoints | `cargo-fuzz` | P2 | [unit-and-functional](testing-unit-and-functional.md) |
| Property-Based | Serde round-trips, math/pricing invariants, state-machine rules | `proptest` | P1 | [unit-and-functional](testing-unit-and-functional.md) |
| Formal Verification | Critical financial, crypto, or concurrency invariants | `kani` | P3 | [unit-and-functional](testing-unit-and-functional.md) |
| Static Analysis | Type safety, borrow checks, lints, unsafe usage | `rustc`, `cargo clippy` | P0 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Mutation | Evaluating test-suite fault detection on critical domain modules | `cargo-mutants` | P2 | [unit-and-functional](testing-unit-and-functional.md) |
| Coverage | Finding untested branches after core tests pass | `cargo-llvm-cov` | P1 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Benchmark | Hot paths, serialization throughput, query/render latency | `criterion` | P2 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Contract | Server function request/response shapes and client-server serde parity | `serde_json`, integration tests | P1 | [unit-and-functional](testing-unit-and-functional.md) |
| Lint | Code style, formatting, idiomatic Rust and JS/TS checks | `cargo fmt`, `cargo clippy`, `eslint` | P0 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Acceptance | Critical user journeys end-to-end in a real browser | Playwright | P0 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Regression | Every fixed bug gets a permanent failing-then-passing test | `cargo nextest`, Playwright | P0 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Smoke | Fast post-build/post-deploy health and core route verification | Playwright, `curl` | P0 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Usability | Keyboard navigation, forms, error clarity, user task completion | Playwright + manual review | P1 | [e2e-and-quality](testing-e2e-and-quality.md) |
| UI/UX | Layout responsiveness, visual hierarchy, accessibility (`axe`) | Playwright, `@axe-core/playwright` | P1 | [e2e-and-quality](testing-e2e-and-quality.md) |
| Penetration | Auth bypass, IDOR, CSRF, XSS, injection probing on staging | OWASP ZAP, `sqlmap`, manual | P2 | [security](testing-security.md) |
| Threat Modeling | New auth flows, payments, multi-tenancy, external integrations | STRIDE checklist | P1 | [security](testing-security.md) |
| Performance | Fullstack latency, concurrency, SSR + WASM bundle budgets | `k6`, Lighthouse, `criterion` | P2 | [e2e-and-quality](testing-e2e-and-quality.md) |

## Practical Execution Order

1. **Fast local loop (every change)**: Unit + Component + Server integration + Clippy + `cargo audit`.
2. **Pre-merge / CI gate**: Coverage (`cargo-llvm-cov`) + Regression + Smoke + Acceptance (Playwright).
3. **Periodic or risk-driven**: Mutation (`cargo-mutants`), Fuzz (`cargo-fuzz`), Benchmarks (`criterion`), Performance (`k6`), and Penetration testing when justified by module risk.
