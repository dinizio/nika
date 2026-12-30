# Go Testing, Fakes, Integration & AI Anti-Pattern Hygiene

## 1. Go-native testing rules

- **Co-locate `*_test.go`** next to production code (no Java-style `src/test/` mirror).
- **Prefer black-box (`package foo_test`)** for public behavior; use white-box (`package foo`) only for unexported internals worth testing directly.
- **Standard `testing` + `t.Run`.** Use table-driven tests for equivalent input partitions, not unrelated scenarios stuffed with setup flags.
- **Built-in helpers:** `t.Helper()`, `t.Cleanup(...)`, `t.TempDir()`, `t.Setenv(...)`, `t.Parallel()` (when no mutable state is shared).
- **HTTP via `net/http/httptest`:** pass `newServer(...)` directly to `httptest.NewRecorder()` / `httptest.NewServer()`; verify happy path, malformed input, `400`/`401`/`403`/`404`/`409`/`422`, safe `500`, and cancelled `ctx`.
- **Always run with `-race`:** `go test -race ./...`.
- **Native tools where valuable:**
  - **Fuzzing (`func FuzzX(f *testing.F)`)** for parsers, validators, and invariants.
  - **`testing/synctest`** (experimental in Go 1.24, stable in 1.25+) for deterministic concurrency/timeout tests without `time.Sleep`.
  - **Architecture tests** via `go list -json` to block forbidden imports.

```go
func TestOrderConfirm(t *testing.T) {
	tests := []struct {
		name    string
		initial Status
		wantErr error
	}{
		{name: "pending becomes confirmed", initial: StatusPending},
		{name: "cancelled cannot be confirmed", initial: StatusCancelled, wantErr: ErrInvalidTransition},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			o := NewOrderWithStatus("ord-1", tc.initial)
			err := o.Confirm()
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("Confirm() error = %v, want %v", err, tc.wantErr)
			}
			if tc.wantErr != nil && o.Status() != tc.initial {
				t.Fatalf("status mutated on rejection: got %v, want %v", o.Status(), tc.initial)
			}
		})
	}
}
```

## 2. Test doubles & deterministic fixtures

| Double | Use for | Do not use for |
|---|---|---|
| Real values/structs | Domain rules, validation, parsing, pure functions | Never mock |
| Stub | Fixed scenario from an external dependency | Simulating the SUT |
| Hand-written fake | Consumer-owned store/client interface in unit tests | Claiming SQL, constraint, or tx correctness |
| Spy / recorder | Contractually required outbound effect & payload | Asserting arbitrary internal call counts |
| Mock framework | Complex strict external protocol/ordering | Every interface just because it exists |

Default to 10–20 line hand-written fakes inside `*_test.go` with value-copy semantics (clone slices/maps so SUT mutations do not corrupt fake state) and explicit failure points. Avoid `time.Now()` / `time.Sleep` in unit tests; inject a tiny `Clock` interface (`fixedClock{now}`) and use local builders (`validOrder(t)`) that override only the precondition under test.

## 3. Real DB integration tests (Testcontainers)

In-memory fakes never prove SQL syntax, constraints, unique violations, isolation levels, rollback, or optimistic locking. Test persistence adapters behind `//go:build integration` against disposable PostgreSQL (`github.com/testcontainers/testcontainers-go/modules/postgres`) running **production migrations**:

- **Round-trip:** save and reload via an independent read.
- **Error translation:** missing row, unique violation, optimistic version conflict.
- **Tx atomicity:** fail after the first write and verify via a fresh connection that nothing committed (including outbox rows).
- **Concurrency:** run two conflicting writes deliberately (`-race` alone does not test SQL isolation).
- **Cancellation:** cancelled `ctx` must not report success.
- **Isolation:** truncate/clean tables or isolate schemas per test; skip `t.Parallel()` over shared mutable tables.

## 4. CI lanes

| Lane | Command | Purpose |
|---|---|---|
| Unit + race | `go test -race -count=1 ./...` | Behavior, invariants, error contracts, data races |
| Integration | `go test -race -tags=integration -count=1 ./...` | Real migrations, SQL, transactions, HTTP (must run in CI to count) |
| Fuzz | `go test -run='^$' -fuzz=FuzzX -fuzztime=30s ./pkg` | Parsers, validators, pure invariants |
| Coverage | `go test -coverprofile=coverage.out ./...` | Spot untested critical paths (not vanity 100%) |

## 5. AI anti-patterns to block

| Anti-pattern | Risk | Idiomatic fix |
|---|---|---|
| Fire-and-forget `go func()` | Leaks, lost errors, premature return | Stay synchronous; use `errgroup.WithContext` or `sync.WaitGroup` + `ctx` when justified |
| Interface per struct (`FooService` + `fooServiceImpl`) | Boilerplate, zero flexibility | Return concrete struct; narrow consumer interface only when needed |
| Channels for sequential work | Deadlocks, obscure flow | Direct function calls and return values |
| `context.Background()` in inner layers | Breaks cancellation, timeouts, tracing | Thread `ctx` as first parameter from entry point |
| `panic()` for normal errors | Process crash on recoverable input | Return explicit `error` values |
| Swallowed errors (`_`) | Silent corruption | Check `Close`, `Commit`, `Rollback`, `rows.Err()` |
| Wrapping with `%v` instead of `%w` | Breaks `errors.Is` / `errors.As` | Use `%w` when callers inspect cause |
| Generics / `any` for one concrete type | Lost clarity or type safety | Use concrete types |
| `init()` with I/O or business logic | Hidden side effects, untestable order | Explicit wiring in `run()` / `main()` |
| `defer` inside large loops | Holds resources open until return | Extract loop body into helper or close per iteration |
| Obsolete `v := v` loop-var copy (Go 1.22+) | Pre-1.22 noise | Omit - loop variables are per-iteration |
| Assuming map iteration order | Flaky tests/output | Sort keys (`slices.Sort(keys)`) |

Comment discipline: keep standard Go doc comments on exported symbols, explain only non-obvious *why*, and ban banners (`// ====`), line-by-line narration, and AI meta-comments.
