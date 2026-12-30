# Rigor, Static Analysis, Coverage, and Property-Based Methods

Covers **Fuzz**, **Property-Based**, **Formal Verification**, **Static Analysis**, **Lint**, **Coverage**, and **Mutation** tests.

## 8. Fuzz Tests
- **Scope:** feed randomized/mutated inputs into parsers, decoders, validators, serializers, and public APIs to uncover panics, crashes, hangs, or invalid states.
- **Rules:** save failing crash seeds as permanent regression tests; run short seeded budgets in PRs and longer runs on schedule.
- **Tools:** Go `testing.F`, Rust `cargo-fuzz`/libFuzzer, Jazzer (JVM), fast-check/jsfuzz.

## 9. Property-Based Tests
- **Scope:** assert universal invariants across hundreds/thousands of generated inputs (e.g., `decode(encode(x)) == x`, idempotency `f(f(x)) == f(x)`, sorting preserves length/elements, tax rounding never produces negative totals).
- **Rules:** shrink failing cases automatically and keep discovered edge cases deterministic.
- **Tools:** `rapid`/`gopter` (Go), `jqwik` (Java), `fast-check` (TS), `proptest` (Rust).

## 10. Formal Verification
- **Scope:** mathematically prove state-machine invariants, concurrency safety, or protocol correctness across *all* reachable states.
- **When justified:** distributed consensus, payment ledgers, locking/concurrency protocols, security-critical kernels: **not** everyday CRUD.
- **Tools:** TLA+, Alloy, Quint, Lean, Kani (Rust), Dafny.

## 11. Static Analysis
- **Scope:** detect bugs without executing code (type errors, nil/null derefs, unreachable code, resource leaks, taint/security flaws, data-flow issues).
- **Tools:** `go vet` + `staticcheck` + `gosec` (Go), `tsc --strict` (TS), SpotBugs/Error Prone/Semgrep (Java), `clippy` (Rust), `dart analyze` (Flutter).

## 12. Lint Tests
- **Scope:** enforce fast, consistent formatting, naming, and known foot-gun rules on every PR.
- **Rules:** keep auto-fixable style rules automated; fail CI on high-signal correctness rules, not noisy stylistic bike-shedding.
- **Tools:** `gofmt`/`golangci-lint`, ESLint/Biome, Checkstyle/Spotless, `rustfmt`, `dart format`.

## 13. Coverage Tests
- **Scope:** measure line/branch/statement execution to locate **untested risky paths**.
- **Rules:** treat coverage as a diagnostic lens, never a vanity target (100% line coverage with weak assertions still misses bugs). Inspect diffs for uncovered error/auth/boundary branches.

## 14. Mutation Tests
- **Scope:** inject small synthetic faults (mutants) into production code and check whether existing tests fail (kill the mutant).
- **Deep dive:** see [mutation-testing.md](mutation-testing.md).
- **Tools:** PITest (Java), Stryker (JS/TS), `cargo-mutants` (Rust), `go-mutesting` / `gremlins` (Go).
