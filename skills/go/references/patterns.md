# Go Patterns: Interfaces, Errors, Context, HTTP Lifecycle & Persistence

## 1. Implicit interfaces

- **Accept interfaces, return structs.** Constructors return concrete types (`*postgres.Store`, `*Service`).
- **Define interfaces in the consumer package**, not the producer ([CodeReviewComments#interfaces](https://go.dev/wiki/CodeReviewComments#interfaces)).
- **Wait until needed.** One struct + one consumer with no test boundary needs zero interface.
- **Keep them small (1–3 methods).** Prefer `OrderFinder` + `OrderSaver` over a 15-method `OrderRepository`.

```go
// Producer returns concrete type:
func NewStore(db *sql.DB) *Store { return &Store{db: db} }

// Consumer declares only what it calls:
type orderStore interface {
	FindByID(ctx context.Context, id string) (orders.Order, error)
	Save(ctx context.Context, o orders.Order) error
}
```

When intentionally asserting conformance to a known contract, use a zero-cost compile-time check ([Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/src/interface-compliance.md)):

```go
var _ http.Handler = (*Server)(nil)
```

## 2. Errors as values

| Need | Idiomatic form |
|---|---|
| Closed, known condition | Sentinel: `var ErrNotFound = errors.New("order not found")` |
| Structured details for callers | Typed error struct implementing `Error() string` |
| Add context, preserve cause | Wrap with `%w`: `fmt.Errorf("confirm order %s: %w", id, err)` |
| Hide driver/vendor details | Translate at the boundary (do not leak `pgconn.PgError`) |

- Match with `errors.Is` / `errors.As`: never string-compare `err.Error()` or use `==` on wrapped errors.
- Handle an error **once**: either log it *or* wrap-and-return it, never both.
- Never ignore errors (`_`) on writes, `Close()`, `Commit()`, `Rollback()` (ignore only `sql.ErrTxDone` on deferred rollback), or JSON encoding. Always check `rows.Err()` after `rows.Next()`.
- Empty slices on list queries mean success (zero results), not an error.
- Never `panic()` for recoverable validation, domain, or I/O failures.
- Translate at boundaries: `sql.ErrNoRows` → `orders.ErrNotFound`; unique violations → `orders.ErrConflict`; HTTP maps known errors to `4xx` and unexpected errors to a safe `500` without leaking `err.Error()` or credentials.

## 3. `context.Context` discipline

- First parameter on every function performing I/O, RPC, DB queries, or cancellable work. Omit on pure domain calculations.
- Never store `context.Context` inside a struct.
- Never call `context.Background()` / `context.TODO()` in inner layers; derive from `r.Context()` or the process shutdown context.
- Respect `context.Canceled` / `context.DeadlineExceeded` instead of alerting on client cancellations as `500`.

## 4. HTTP lifecycle: Mat Ryer's `run()` pattern

Keep `main()` tiny and pass dependencies explicitly to `run()` so startup is testable and free of `os.Exit`/`log.Fatal` deep in the stack ([Grafana Labs](https://grafana.com/blog/how-i-write-http-services-in-go-after-13-years/)).

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func main() {
	ctx := context.Background()
	if err := run(ctx, os.Getenv, os.Stderr); err != nil {
		fmt.Fprintf(os.Stderr, "%s\n", err)
		os.Exit(1)
	}
}

func run(
	ctx context.Context,
	getenv func(string) string,
	stderr io.Writer,
) error {
	ctx, cancel := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer cancel()

	logger := slog.New(slog.NewJSONHandler(stderr, nil))
	addr := getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}

	handler := newServer(logger)

	srv := &http.Server{
		Addr:              addr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		logger.Info("listening", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- fmt.Errorf("listen and serve: %w", err)
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		return fmt.Errorf("shutdown http server: %w", err)
	}
	return nil
}
```

- Always set `http.Server` timeouts (default `&http.Server{}` has none).
- Unwind resources in order: `srv.Shutdown`, drain workers, then `defer`-close DB pools and telemetry.
- Return `http.Handler` from `newServer(...)` for direct `httptest` usage.
- Go 1.22+ `net/http.ServeMux` handles method/path wildcards (`"GET /orders/{id}"`). If using Gin/Chi, keep `*gin.Context` at the HTTP edge only.
- Keep request/response structs local to handlers; bound bodies with `http.MaxBytesReader`; keep middleware (auth, request ID, logging, recovery, timeouts, CORS) free of business logic.
- Use `log/slog` at HTTP/worker/infra boundaries (never inject loggers into pure domain structs); never log secrets or tokens.

## 5. Persistence and `WithinTx`

Avoid magic ORMs and generic `Repository[T]` ([ThreeDotsLabs](https://threedots.tech/post/repository-pattern-in-go/)). Keep `database/sql` + `pgx/v5` or `sqlc`, row structs, scanning, and driver error translation inside the adapter. Never leak `*sql.DB`, `*sql.Tx`, `pgx.Tx`, or `sqlc.Queries` into domain or use-case signatures.

- Separate **creation** (assigns ID/initial state, enforces rules) from **reconstitution** (hydrates historical rows without emitting creation events).
- Always check `defer rows.Close()`, `rows.Err()`, `res.RowsAffected()` on conditional writes, `tx.Commit()`, and `tx.Rollback()` (ignoring only `sql.ErrTxDone`).

```go
type Transactor interface {
	WithinTx(ctx context.Context, fn func(ctx context.Context, repos TxRepos) error) error
}

func (s *Store) WithinTx(ctx context.Context, fn func(context.Context, TxRepos) error) (err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer func() {
		if rbErr := tx.Rollback(); rbErr != nil && !errors.Is(rbErr, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("rollback tx: %w", rbErr))
		}
	}()

	if err := fn(ctx, TxRepos{
		Orders: &Store{q: s.q.WithTx(tx)},
		Outbox: &OutboxStore{q: s.q.WithTx(tx)},
	}); err != nil {
		return err
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit tx: %w", err)
	}
	return nil
}
```

- Pass transaction-bound repos explicitly via `TxRepos`, not hidden in `context.WithValue`.
- Keep remote HTTP calls, emails, and broker publishes **outside** DB transactions.
- **Optimistic concurrency:** `UPDATE ... SET version = version + 1 WHERE id = $1 AND version = $2`; return conflict when `RowsAffected() == 0`.
- **Transactional outbox:** only when reliable async cross-module/service delivery requires at-least-once guarantees. Write state + outbox row in the same `WithinTx`; make consumers idempotent.
