# Go Architecture: Compiler Rules vs. Optional Layouts

Go does **not** prescribe a software architecture ([go.dev/doc/modules/layout](https://go.dev/doc/modules/layout)). Separate hard toolchain rules from optional community patterns so simple programs stay simple.

## 1. Compiler & toolchain rules (non-negotiable)

Go optimizes for fast builds, explicit dependencies, and reader clarity: no inheritance, no headers, unused imports/vars are compile errors, and no magical DI containers.

1. **One directory = one package; case-based visibility.** Encapsulation is at the package boundary (`Exported` vs `unexported`), not the class or file. Keep related types and helpers together so invariants stay unexported.
2. **Import cycles are compile errors.** The compiler enforces a DAG. Global horizontal layers (`handlers/` → `services/` → `repositories/` → `models/`) fight the DAG and force scattershot feature edits plus a bloated `models/` bag.
3. **Implicit (structural) interfaces.** No `implements` keyword. Producers return concrete structs; consumers declare narrow interfaces only when needed.
4. **`internal/` is the only compiler-enforced boundary.** Since Go 1.5 (Go 1.4 for `GOROOT`), packages under `.../internal/...` can only be imported by code rooted at `internal/`'s parent directory. **`pkg/` has zero special meaning** to the Go toolchain (Russ Cox, `golang-standards/project-layout#117`). Put private code in `internal/`, public library packages at the module root, and `cmd/<app>/` only for binaries.

## 2. Package naming & proverbs

From [go.dev/blog/package-names](https://go.dev/blog/package-names) and the [Google Go Style Guide](https://google.github.io/styleguide/go/decisions.html):

- **Short, lowercase, single-word names**: no `snake_case` or `mixedCaps` (`httpapi`, not `http_api`).
- **Name for what the package *provides*, not what it *contains*:** `billing`, `orders`, `postgres`, `clock`. Ban `util`, `utils`, `common`, `helper`, `helpers`, `misc`, `base`, `types`, `model`, `models`, `shared`.
- **Avoid stutter:** `orders.ID` and `orders.Service`, not `orders.OrderID` or `orders.OrderService`.
- **Copy before coupling:** *"A little copying is better than a little dependency."* Do not create `common` to share 10 lines; either copy them or name a real concept (`money`, `slug`).
- **Other guiding proverbs** ([go-proverbs.github.io](https://go-proverbs.github.io/)): *Clear is better than clever.* *Make the zero value useful.* *The bigger the interface, the weaker the abstraction.* *Errors are values.* *Reflection is never clear.*

## 3. Optional community layouts (structure follows code)

Start as flat as possible. Move down this menu only when the current file or dependency graph genuinely hurts:

| Shape | When to use | Typical layout |
|---|---|---|
| **Flat package** | CLI, tool, or small single-purpose service | `go.mod`, `main.go`, `client.go`, `client_test.go` |
| **Small service** | One cohesive HTTP or worker service | `cmd/api/main.go` + `internal/<name>/{server.go,orders.go,orders_test.go,postgres.go}` |
| **Domain-grouped monolith** *(optional)* | Multiple business domains ([Package-Oriented Design](https://www.ardanlabs.com/blog/2017/02/package-oriented-design.html)) | `internal/<domain>/` + `internal/platform/<capability>/` (technical infra only: `postgres`, `logger`, `telemetry`, `httpserver`) |
| **Vertical slices** *(optional)* | One domain with many independent use cases ([Vertical Slice Architecture](https://www.jimmybogard.com/vertical-slice-architecture/)) | `internal/orders/{orders.go,confirm/,cancel/,list/}` - each slice holds `handler.go`, `service.go`, `*_test.go`; read slices skip fake aggregates |
| **Selective sublayers** *(optional)* | One module with heavy invariants/integrations | `internal/billing/{domain/,app/,infra/,http.go}` - keep sibling CRUD modules flat in the same repo |

At multi-domain scale, each domain owns its data, invariants, and routes. No sibling-domain private imports; communicate via minimal published APIs, consumer-owned interfaces, or domain events.

## 4. Boundary checks & file sizing

Top-level `internal/` stops *external* modules, not `internal/orders` importing `internal/billing/infra/postgres`. Enforce internal boundaries with `go list -json ./internal/...` in a test (or `depguard` in `golangci-lint`):
1. `internal/*/domain` never imports `infra`, `net/http`, `database/sql`, `pgx`, or web frameworks.
2. Sibling modules never import another module's `infra/` package.
3. `internal/platform/` never imports any business domain module.

Size files by cohesion, not arbitrary line limits: a cohesive 300-line `invoice.go` beats six 40-line fragments.

## 5. Layout anti-patterns to reject

| Anti-pattern | Replacement |
|---|---|
| `golang-standards/project-layout` (`pkg/`, empty `configs/`, `init/`, `build/`) | `cmd/`, `internal/`, and only directories with real code |
| Global `handlers/`, `models/`, `services/`, `repositories/` | Domain grouping under `internal/`, then vertical slices |
| Global `util/`, `common/`, `helper/`, `types/`, `shared/` | Focused capability packages (`money`, `platform/postgres`) |
| Monolithic `bootstrap/container.go` or God `Config` | Explicit per-module wiring with only the deps each module needs |
| `domain/`/`app/`/`infra/` on trivial CRUD | Flat package (`service.go`, `store.go`, `http.go`) |
| One struct/interface per file | Cohesive files grouping related types and behaviors |

## 6. Official & primary references

- **Organizing a Go module:** https://go.dev/doc/modules/layout
- **Package names:** https://go.dev/blog/package-names
- **Go Code Review Comments:** https://go.dev/wiki/CodeReviewComments
- **Google Go Style Guide (Decisions):** https://google.github.io/styleguide/go/decisions.html
- **Uber Go Style Guide (Interface Compliance):** https://github.com/uber-go/guide/blob/master/src/interface-compliance.md
- **Effective Go:** https://go.dev/doc/effective_go
- **Go 1.13 Errors:** https://go.dev/blog/go1.13-errors
- **Errors are values (Rob Pike):** https://go.dev/blog/errors-are-values
- **Go Proverbs:** https://go-proverbs.github.io/
- **Russ Cox on `golang-standards/project-layout` (#117):** https://github.com/golang-standards/project-layout/issues/117
- **Go `testing` package:** https://pkg.go.dev/testing
- **Go Race Detector:** https://go.dev/doc/articles/race_detector
- **Go Fuzzing:** https://go.dev/doc/security/fuzz/
- **Mat Ryer: HTTP services in Go after 13 years:** https://grafana.com/blog/how-i-write-http-services-in-go-after-13-years/
- **Bill Kennedy: Package Oriented Design:** https://www.ardanlabs.com/blog/2017/02/package-oriented-design.html
- **Jimmy Bogard: Vertical Slice Architecture:** https://www.jimmybogard.com/vertical-slice-architecture/
- **Encore: Go Project Structure:** https://encore.dev/articles/go-project-structure
- **ThreeDotsLabs: Microservices or Monolith:** https://threedots.tech/post/microservices-or-monolith-its-detail/
- **ThreeDotsLabs: Repository pattern in Go:** https://threedots.tech/post/repository-pattern-in-go/
- **ThreeDotsLabs: Database transactions in Go:** https://threedots.tech/post/database-transactions-in-go/
