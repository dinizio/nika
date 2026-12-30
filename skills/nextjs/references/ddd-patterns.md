# Optional DDD Patterns for Complex Next.js / BFF Domains

**When to use:** Only when a frontend/BFF bounded context has genuine multi-step domain logic, complex local invariants, or explicit remote-backend anti-corruption boundaries. For standard CRUD/App Router features, stick to the core feature-based layout in [../SKILL.md](../SKILL.md).

Examples target Next.js 16 and React 19.3; verify project versions.

---

## 1. Choose the Model First

- **REMOTE FEATURE** (`application/` + `infrastructure/` + `interfaces/`): When an external backend (e.g., Spring) owns authoritative invariants, persistence, and ID generation. Do **not** duplicate backend aggregates in TypeScript.
- **RICH CLIENT DOMAIN** (`domain/` + `application/` + `infrastructure/` + `interfaces/`): Only when the frontend actually manipulates a local aggregate with real invariants and state transitions (e.g., an offline draft).

```txt
src/
  app/<feature>/                 # Thin routing shell: page, loading, error, not-found
  contexts/<feature>/
    domain/                      # Optional: rich client domain only (no React/Next/Zod/IO)
      errors/ model/ repositories/
    application/
      commands/ queries/ models/ ports/ errors/
      internal/{commandservices,queryservices}/
    infrastructure/
      http/contracts/            # Generated OpenAPI transport types (never leak inward)
      http/ queries/ acl/        # import 'server-only'
    interfaces/
      schemas/ actions/ components/
      server/{composition,authorization,reads,observability,request-context,diagnostic-policy}.ts
```

**Dependency rules:**
- `domain/` imports nothing from React, Next.js, Zod, or transport.
- `application/` imports only `domain/` (if present) and consumer-owned `application/ports/`; never `infrastructure/`, React, or Next.js.
- `infrastructure/` implements `application/ports/` and is marked `import 'server-only'`.
- `interfaces/server/composition.ts` is the server edge composition root that wires concrete adapters to handlers. Avoid barrel exports that erase server/client boundaries.

---

## 2. Optional Rich Client Domain

- Entities enforce invariants through private constructors + static factories (`Product.create(id, name)`) and intention-revealing methods (`rename(newName)`), throwing `BusinessError`.
- Introduce a `domain/repositories/` port only when modeling local aggregate persistence (not remote CRUD lookups).
- Domain services hold pure multi-concept policies; domain events require real consumers and delivery rules.

---

## 3. Application Layer & Three Error Families

- **Commands & Queries**: Immutable `Readonly<{ ... }>` types in `application/commands/` and `application/queries/`. Pass Zod-validated `parsed.data` directly when structurally compatible (no copy-only mapper classes).
- **Consumer-owned ports (ISP)**: Narrow `ProductWriter` / `ProductReader` interfaces in `application/ports/`. Inject adapters per provider rather than switching on provider names inside handlers.
- **Remote create flow**: Forward the full command to the backend writer; do not add speculative preliminary existence lookups (they cannot guarantee consistency).
- **Three error families** (server-internal; never serialized raw to clients):
  - `BusinessError`: local domain invariant violations.
  - `ApplicationError`: use-case eligibility failures and mapped backend business/authz rejections (e.g., `CATEGORY_NOT_AVAILABLE`, `FORBIDDEN`).
  - `TechnicalError`: network, timeout, protocol, or malformed-response failures preserving `Error.cause` (never raw headers/bodies). Use `null`/`false` only when absence is explicitly part of the port contract: never encode errors as sentinels like `0`.

---

## 4. Infrastructure, ACL & Edge Composition

- Default to native `fetch` with `cache: 'no-store'` for protected server requests and `signal: AbortSignal.timeout(5000)`. Keep OpenAPI types in `infrastructure/http/contracts/` and validate untrusted JSON at runtime with type guards or schemas.
- Map documented HTTP statuses explicitly (`403` → `ApplicationError('FORBIDDEN')`, `409`/`422` → documented rejection code, unexpected non-2xx → `TechnicalError('UNAVAILABLE')`, invalid JSON/shape → `TechnicalError('INVALID_RESPONSE')`).
- **Optional Query ACL** (`application/ports/category-catalog.ts` + `infrastructure/acl/`): Only for UX feedback (e.g., indicating a saved selection is no longer selectable), never as a command precheck.
- **Server composition (`composition.ts`)**: Per-request factory scoped to the verified actor/tenant and trusted backend headers (no mutable global singletons). Allowlist credential headers and exclude client-supplied `X-Request-Id` variants.
- **Authorization (`authorization.ts`)**: Verify session and resource/tenant permission in every loader, Server Action, and Route Handler (backend must also authorize).
- **Request-scoped correlation (`request-context.ts`)**: Generate `randomUUID()` at the edge by default (or accept only validated, opaque IDs from a trusted upstream ingress that strips client headers). Pass `requestContext.requestId` explicitly into adapters and logs; correlation is diagnostic only, never auth or idempotency.

---

## 5. Reads, Mutations, Forms, Validation & Observability

- **Reads & caching**: Call composed query services directly from Server Components or `reads.ts` (never loopback HTTP to your own Route Handler). Await Next.js 16 async `params`/`searchParams`. Stream slow reads with `loading.tsx`/`Suspense`. Protected reads stay uncached by default; `use cache` / `cacheLife` / `cacheTag` live at the edge only for deliberately shareable public data (or with full identity/tenant/filter key + invalidation policy).
- **Server Actions (`'use server'`)**: Treat every exported action as remotely callable: create request context → `requireActor()` + authorize → Zod `safeParse` → compose & invoke service → map `ApplicationError` to stable user copy → log `TechnicalError`/unknown via `recordSafely()` (sanitized diagnostics, bounded stack/causes, no raw `error.message`/PII/tokens, sink failures must not alter outcome) → `revalidatePath` / `updateTag(tag)` (read-your-writes) / `revalidateTag(tag, 'max')` (stale-while-revalidate; never swallow write success if invalidation fails) → keep `redirect()` outside business `try/catch`.
- **Forms & UI**: Client Components use `useActionState` (+ `useFormStatus` / `useOptimistic` with reconciliation) and receive serializable view models only. Keep React state minimal; derive values during render; avoid `useState(props)` copies; put shareable filters/pagination in the URL. Presentational components never call Application services or fetch directly.
- **Validation**: Three layers: Zod boundary schemas in `interfaces/schemas/` (reuse for client feedback, always re-validate on server), authoritative backend/local domain rules, and runtime provider response validation in `infrastructure/`. Add contract tests to detect schema drift against backend OpenAPI constraints.
- **Routing & Proxy**: Keep `app/` thin. Use Server Actions for app-owned mutations, Route Handlers for webhooks/external APIs/BFF endpoints, and Next.js 16 **Proxy** (renamed from Middleware, Node.js runtime) only for thin request-time redirects/rewrites/headers: never as the final authorization boundary.

---

## 6. Checklist & Pitfalls

- [ ] Explicit choice of remote feature vs. rich client domain; no speculative aggregates or empty layers.
- [ ] `domain/` framework-free; `application/` imports only inward + consumer-owned ports; `infrastructure/` `server-only`.
- [ ] OpenAPI types isolated to `infrastructure/`; runtime validation on external responses; contract tests for schema drift.
- [ ] Authz enforced server-side in every read/action/route; protected reads/caches cannot leak across users/tenants.
- [ ] Correlation ID generated/validated at edge and forwarded to adapters + sanitized error logs (`recordSafely`); no raw errors to client.
- [ ] Cache invalidation failures and telemetry failures never turn a confirmed write into a retryable failure; `redirect()` outside `try/catch`.
- [ ] Avoid: dumping grounds (`utils/`, generic `use-cases/`), commands/queries in `domain/`, loopback HTTP, sentinel IDs (`0`), UI-only auth, ceremonial DTO/mapper classes, mutable global singletons, and raw `fetch` in presentation.
