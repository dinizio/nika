# Dependencies and Tooling

## Version Policy

Always install the **latest stable** versions using `cargo add <pkg>` and `cargo add --dev <pkg>`. Do not pin or copy stale dependency versions into documentation or templates; let `Cargo.lock` lock exact reproducible builds in the repository.

```bash
# Runtime
cargo add dioxus --features fullstack,router
cargo add serde --features derive

# Optional server-only runtime crates (wire to your "server" feature in Cargo.toml)
cargo add sqlx --optional --features runtime-tokio,postgres
cargo add tokio --optional --features full
cargo add reqwest --optional --features json

# Dev / Test
cargo add --dev tokio --features macros,rt-multi-thread
cargo add --dev pretty_assertions dioxus-ssr proptest criterion insta
```

## Runtime Dependencies

- `dioxus` (features: `fullstack`, `router`): UI components, routing, SSR, and `#[server]` RPC bridge.
- `serde` (features: `derive`): serialization for `#[server]` payloads, domain DTOs, and config.
- Optional behind `server` feature (`[features] server = ["dioxus/server", "dep:sqlx", "dep:tokio", "dep:reqwest"]`):
  - `sqlx`: compile-time checked async SQL and migrations.
  - `tokio`: async runtime for the fullstack server.
  - `reqwest`: outbound HTTP client for third-party APIs and webhooks.

## Dev Dependencies

- `tokio`: async test runtime (`#[tokio::test]`).
- `pretty_assertions`: readable colored diffs on test failures.
- `dioxus-ssr`: headless RSX-to-HTML rendering for component and regression tests.
- `proptest`: property-based testing for domain invariants and parsers.
- `criterion`: statistical micro-benchmarking for hot Rust functions and queries.
- `insta`: snapshot testing for `dioxus-ssr` HTML output and serialized responses.

## System and CI Binaries

Install in developer environments or CI images:

- `cargo-nextest`: fast parallel test runner with per-test process isolation.
- `cargo-clippy` (`rustup component add clippy`): lint gate (`-D warnings`).
- `rustfmt` (`rustup component add rustfmt`): formatting gate (`cargo fmt --check`).
- `cargo-audit`: RustSec vulnerability scanner.
- `cargo-deny`: license, advisory, and crate-source policy checker.
- `cargo-llvm-cov`: source-based code coverage for unit and integration tests.
- `cargo-mutants`: selective mutation testing to verify assertion strength.
- `cargo-fuzz`: libFuzzer integration for parser and input-boundary fuzzing.
- `Kani` / `Prusti`: formal verification tools for tiny, extreme-risk invariants.
- `Playwright` + `@axe-core/playwright`: browser E2E, visual screenshot, and accessibility testing.
- `k6`: scriptable HTTP and endpoint load testing.
