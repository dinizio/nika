---
name: http-api-design
description: Designs RESTful HTTP APIs and OpenAPI 3.1 contracts - resource-oriented URIs, domain state transitions, RFC 9110 method semantics and status codes, RFC 9457 Problem Details error schemas, keyset/cursor pagination, strong ETag and If-Match optimistic concurrency, atomic Idempotency-Key deduplication, RFC 9111 Cache-Control, rate limiting, and backward-compatible versioning. Use when defining endpoints, status codes, error formats, or OpenAPI 3.1 specs. Excludes language-specific HTTP server code (use stack skills) and database DDL (use data-design).
---

# RESTful HTTP API Design

## Objective

Design consistent, standards-compliant RESTful HTTP APIs and OpenAPI 3.1 contracts grounded in RFC 9110, RFC 9111, and RFC 9457.

## Activation conditions

- **Use when:** designing REST endpoints, choosing HTTP methods/status codes, standardizing Problem Details errors, planning pagination/concurrency/idempotency/caching, or authoring OpenAPI 3.1 specs.
- **Do NOT use when:** implementing server handlers in a specific language (use `go`, `java-spring`, `nextjs`, or `rust-dioxus`) or designing SQL schemas (use [data-design](../data-design/SKILL.md)).

Baseline stack: HTTP/1.1, HTTP/2 & HTTP/3 (IETF RFC 9110 Semantics, RFC 9111 Caching), JSON (RFC 8259), RFC 9457 Problem Details (obsoleting RFC 7807), and OpenAPI 3.1 (JSON Schema Draft 2020-12).

Design APIs around **domain resources and explicit business capabilities**, not raw database tables or RPC method tunnels. Default to **Richardson Maturity Model Level 2** with a strict OpenAPI 3.1 contract; add HATEOAS (`_links`, Level 3) selectively when state-driven hypermedia discovery genuinely benefits clients.

## Core rules

1. **Noun-based `kebab-case` URIs & explicit domain transitions**:
   - Collection and instance paths use lowercase plural nouns in `kebab-case` (`/v1/loan-applications`, `/v1/orders/{id}/items`), nested at most **2 levels** deep.
   - Model non-CRUD domain transitions and commands as explicit sub-resources (`POST /v1/loan-applications/{id}/approval`, `POST /v1/orders/{id}/cancellation`) rather than anemic status-field patching or RPC verbs (`/approveLoan`).
2. **Strict RFC 9110 method semantics**:
   - `GET` and `HEAD` are **safe** (read-only, zero state mutation).
   - `GET`, `HEAD`, `PUT`, `DELETE`, and `OPTIONS` are **idempotent**.
   - `PUT` replaces the target resource representation completely; `PATCH` applies a partial modification (using `application/merge-patch+json` [RFC 7386], `application/json-patch+json` [RFC 6902], or a documented partial-update schema).
3. **Canonical status codes**:
   - Never return `200 OK` with an error flag in the body.
   - Use `201 Created` (with `Location` header) for synchronous creations, `202 Accepted` (with `Location` status URI and `Retry-After`) for asynchronous work, and `204 No Content` for empty-body deletions/actions.
   - Distinguish `400 Bad Request` (malformed syntax/unknown parameter), `401 Unauthorized` (unauthenticated), `403 Forbidden` (unauthorized), `404 Not Found`, `409 Conflict` (state/uniqueness conflict), `412 Precondition Failed` (`If-Match` mismatch), `422 Unprocessable Content` (domain/semantic rule violation), and `429 Too Many Requests`.
4. **RFC 9457 Problem Details (`application/problem+json`)**:
   - All 4xx and 5xx responses must return `Content-Type: application/problem+json` with `type`, `title`, `status`, `detail`, `instance`, and a structured `errors` (or `invalid-params`) extension array for field violations. Never leak stack traces or SQL names.
5. **Exact financial & temporal representation**:
   - Represent money using a **decimal string** (`"25000.00"` validated by regex) or **integer minor units** (`2500000` cents) paired with an ISO-4217 `currency` code (`"USD"`). Never use IEEE-754 floating-point numbers for money.
   - Format timestamps in UTC RFC 3339 (`"2026-08-25T10:30:00Z"`).
6. **Strong `ETag` & `If-Match` optimistic concurrency**:
   - Expose strong `ETag` headers (`ETag: "v1"` or `ETag: "e92a83f1c"`) and require `If-Match` on mutable resources susceptible to lost updates.
   - **Never use weak ETags (`W/"..."`) with `If-Match`**: per RFC 9110 section 13.1.1, `If-Match` uses strong comparison, so weak ETags always fail with `412 Precondition Failed`. Weak ETags are only valid for conditional reads (`If-None-Match`).
7. **Atomic `Idempotency-Key` for critical `POST` operations**:
   - Support `Idempotency-Key: <UUID>` (`draft-ietf-httpapi-idempotency-key-header`) on non-idempotent creations/commands (payments, orders, state transitions). Persist the completed status and response snapshot **in the same database transaction** as the business write.
8. **Defensive pagination & safe filtering**:
   - Enforce `default_limit` (e.g. `20`-`50`) and `max_limit` (e.g. `100`) on every collection endpoint. Prefer **keyset/cursor pagination** (`?cursor=...&limit=25`) over `OFFSET` for large or mutating datasets.
   - When filter criteria contain sensitive PII or complex boolean predicates, expose `POST /v1/<resources>/search` so secrets are not logged in URL query strings.
9. **Explicit `Cache-Control`, rate limiting & evolution**:
   - Use `Cache-Control: no-store` on sensitive/dynamic endpoints and all mutation responses (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Evolve schemas additively; bump `/v1/` -> `/v2/` only for breaking changes and emit `Deprecation` (RFC 9745) and `Sunset` (RFC 8594) headers during transitions.

## Reference guide

Load the reference matching your current design step:

| Topic | Reference |
|---|---|
| REST constraints, URI design, sub-resource domain actions, filtering, `POST /search`, and keyset pagination | [references/resources-and-uris.md](references/resources-and-uris.md) |
| RFC 9110 HTTP methods, `PATCH` strategies, canonical status codes, and `202 Accepted` async polling | [references/methods-and-status-codes.md](references/methods-and-status-codes.md) |
| RFC 9457 Problem Details schema, validation extension arrays, and security error boundaries | [references/errors-and-problem-details.md](references/errors-and-problem-details.md) |
| Strong `ETag`/`If-Match` concurrency, atomic `Idempotency-Key`, RFC 9111 `Cache-Control`, rate limits & compression | [references/concurrency-idempotency-and-caching.md](references/concurrency-idempotency-and-caching.md) |
| Versioning, `Deprecation`/`Sunset`, financial types, worked OpenAPI 3.1 contract, and pre-production checklist | [references/openapi-and-versioning.md](references/openapi-and-versioning.md) |

## Related skills

- **Official specs:** [RFC 9110 (HTTP Semantics)](https://www.rfc-editor.org/rfc/rfc9110), [RFC 9111 (HTTP Caching)](https://www.rfc-editor.org/rfc/rfc9111), [RFC 9457 (Problem Details)](https://www.rfc-editor.org/rfc/rfc9457), [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0.html).
- Stack guides implementing/consuming HTTP contracts: [go](../go/SKILL.md), [java-spring](../java-spring/SKILL.md), [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [flutter](../flutter/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
- Lifecycle: [design](../design/SKILL.md), [implementation](../implementation/SKILL.md).
- [data-design](../data-design/SKILL.md): keyset pagination indexes, optimistic concurrency, and idempotency keys.
- [git-workflow](../git-workflow/SKILL.md): versioning and contract changes delivered via focused PRs.
