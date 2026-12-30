---
name: go
description: Designs, implements, audits, refactors, and tests idiomatic Go services, CLIs, and packages grounded in Go compiler rules and official guides (go.dev/doc/modules/layout, package-names, CodeReviewComments, Google/Uber Go Style Guides). Use when choosing Go package layout, implicit interface boundaries, error/context contracts, HTTP lifecycle (run()), persistence/transactions, or Go testing (table-driven, fakes, httptest, Testcontainers, -race, fuzzing, synctest). Excludes non-Go services, cargo-cult project-layout templates (pkg/, empty dirs), and forced Java/C# enterprise layering.
compatibility: Go 1.24–1.27+ (stdlib net/http, log/slog, testing; testing/synctest experimental in 1.24, stable in 1.25+; compatible with Gin, Chi, or stdlib ServeMux)
metadata:
  architecture: idiomatic-go-progressive
  language: go
---

# Idiomatic Go Engineering

## Objective

Build, audit, and test Go software starting from what the compiler enforces and the standard library provides. Add architectural structure only when real complexity or coupling forces it.

## Activation conditions

- **Use when:** starting, structuring, implementing, auditing, refactoring, or testing a Go service, modular monolith, CLI, or package; deciding package layout, interfaces, errors, context, HTTP lifecycle, persistence, concurrency, or tests.
- **Do NOT use when:** writing non-Go services, forcing Java/C# layering (`controllers/`, `services/`, `repositories/`, `models/`), or applying `golang-standards/project-layout` templates (`pkg/`, empty `configs/`, `init/`, `build/`).

## Rules

| Rule | Summary |
|---|---|
| Compiler over templates | `go.mod` at root; `internal/` is the only compiler-enforced boundary; `pkg/` has no toolchain meaning. Start flat; add `cmd/`, domain grouping, vertical slices, or local `domain/`/`app/`/`infra/` only where complexity demands it. |
| Package naming | Short, lowercase, single-word names for what a package *provides* (`orders`, `billing`, `postgres`). No stutter (`order.ID`, not `order.OrderID`). Ban `util`, `utils`, `common`, `helper`, `types`, `model`, `models`, `shared`. |
| Acyclic graph | Import cycles are compile errors. Group by domain or vertical slice, never global horizontal layers (`handlers/` → `services/` → `repositories/` → `models/`). Keep `internal/platform/` strictly technical. |
| Implicit interfaces | Accept interfaces, return structs. Define small (1–3 method) interfaces in the **consuming** package only when polymorphism or a test boundary requires them. |
| Errors as values | Return explicit `error`; wrap with `%w` when callers inspect cause; match with `errors.Is`/`errors.As`. Never swallow errors (`_`), never `panic()` for recoverable flow, and always check `Close()`, `Commit()`, `Rollback()` (ignore only `sql.ErrTxDone`), and `rows.Err()`. |
| Explicit `context.Context` | First parameter across I/O boundaries. Never store in structs; never call `context.Background()` in inner layers. |
| `run()` lifecycle | Long-lived services call `run(ctx, getenv, stderr) error` from a tiny `main()`, wire deps explicitly, set `http.Server` timeouts, and shut down gracefully via `signal.NotifyContext`. Trivial CLIs stay in `main()`. |
| Boring & cohesive | No uncontrolled `go func()`, no channels for simple calls, no `init()` side effects, no `defer` in loops, and no arbitrary file-splitting line caps. |
| Go-native tests | Co-locate `*_test.go`, test real domain values with small hand-written fakes at real boundaries, use `httptest` and `//go:build integration` for real DBs, and always pass `-race`. |

## References

| Topic | Load |
|---|---|
| Compiler rules vs. optional layouts, package naming, boundaries, official URLs | [references/architecture.md](references/architecture.md) |
| Interfaces, errors, `context.Context`, `run()` HTTP lifecycle, `WithinTx` persistence | [references/patterns.md](references/patterns.md) |
| Table-driven tests, fakes, `httptest`, Testcontainers, `-race`, fuzzing, `synctest`, AI anti-patterns | [references/testing.md](references/testing.md) |

## Audit mode

1. Inspect imports (`go list -f '{{.ImportPath}} -> {{.Imports}}' ./...`) for cycles, global layers, and forbidden cross-module imports.
2. Flag anti-patterns with `path:line` and concrete impact (junk-drawer packages, producer-owned bloated interfaces, `pkg/` cargo cult, God `Config`, swallowed errors, leaked DB/HTTP types, goroutine leaks).
3. Recommend the lowest sufficient layout and an incremental migration backed by characterization tests. Report findings only on audit-only requests.

## Verification

```bash
go fmt ./...
go vet ./...
go test -race ./...
go test -race -tags=integration -count=1 ./...   # when DB/HTTP integration changes
staticcheck ./...                                 # when installed
```

## Related skills

- [http-api-design](../http-api-design/SKILL.md): REST semantics, RFC 9457 Problem Details, pagination, idempotency, OpenAPI 3.1.
- [data-design](../data-design/SKILL.md): relational schema design, indexing, zero-downtime migrations.
- [software-testing-qa](../software-testing-qa/SKILL.md): 20 testing & QA methods (fuzz, property, benchmark, mutation, threat modeling, etc.).
- [git-workflow](../git-workflow/SKILL.md): branch, commit, push, and PR conventions.
- [ddd](../ddd/SKILL.md): optional strategic/tactical domain modeling for complex business domains only.
- Lifecycle: [design](../design/SKILL.md), [implementation](../implementation/SKILL.md), [testing](../testing/SKILL.md).
