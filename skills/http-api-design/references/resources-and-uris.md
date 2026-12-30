# Resource Modeling, URI Topology, Filtering & Pagination

## 1. REST Architectural Foundations & Maturity Target

Roy Fielding's REST constraints ensure independent client/server evolution, horizontal scalability, and intermediary visibility:

1. **Client-Server Separation**: Decouples client UI state from server domain invariants and persistence.
2. **Statelessness**: Every request carries full authentication and context (`Authorization: Bearer <token>`). The server stores zero session state in local memory.
3. **Cacheability**: Responses declare freshness explicitly (`Cache-Control`, `ETag`) per RFC 9111.
4. **Uniform Interface**:
   - *Resource identification* via stable URIs.
   - *Manipulation through representations* (JSON payloads + metadata headers).
   - *Self-descriptive messages* (`Content-Type`, `Accept`, status codes).
   - *Hypermedia (HATEOAS)* when dynamic state transitions are embedded.
5. **Layered System**: Clients interact identically whether speaking directly to the origin server or through an API Gateway, CDN, or reverse proxy.

### Richardson Maturity Model Target
- **Level 2 (Standard Default)**: Noun-based resource URIs + semantic HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`) + canonical status codes + OpenAPI 3.1 contract.
- **Level 3 (Selective HATEOAS)**: Embed `_links` on complex stateful aggregate responses where server-driven workflow discovery simplifies client logic. Avoid bloating high-volume collection responses with repetitive `_links` when an OpenAPI 3.1 contract already defines URI templates.

## 2. Domain-Aligned Resource & URI Conventions

Map **DDD aggregate roots** to primary collection resources, not 1:1 database join tables.

- **Plural nouns for collections**: `/v1/orders`, `/v1/customers`, `/v1/loan-applications`.
- **Lowercase `kebab-case`**: Separate multi-word path segments with hyphens (`/v1/payment-methods`, `/v1/shipping-addresses`). Use `camelCase` for query parameters and JSON keys (`?createdAfter=...`).
- **No verbs in CRUD paths & no file extensions**: Use HTTP methods for CRUD actions and `Accept: application/json` for content negotiation.
- **Maximum 2 levels of nesting**:
  - Root collection: `/v1/orders`
  - Resource instance: `/v1/orders/{orderId}`
  - Sub-collection: `/v1/orders/{orderId}/items`
  - Beyond 2 levels, promote the child to a top-level resource or filter by query parameter (`/v1/order-items?orderId={orderId}`).

```text
GOOD:  GET  /v1/purchase-orders/992/line-items
BAD:   GET  /v1/getPurchaseOrderLineItems?id=992    (RPC verb in URI)
BAD:   POST /v1/purchase_order/delete/992           (verb + snake_case)
BAD:   GET  /v1/enterprises/1/regions/2/orders/992  (deep nesting > 2 levels)
```

## 3. Domain State Transitions as Sub-Resources

In Domain-Driven Design, business transitions (`approve`, `cancel`, `disburse`, `refund`) enforce rich invariants and require specific command inputs (e.g., cancellation reason, approver notes). Rather than exposing anemic `PATCH /v1/orders/{id}` requests that overwrite a raw `"status"` string, model domain transitions as **sub-resource command endpoints** (singular noun or action noun):

```text
POST /v1/loan-applications/{id}/approval
POST /v1/loan-applications/{id}/disbursement
POST /v1/orders/{id}/cancellation
POST /v1/payments/{id}/refunds
```

Reserve `PATCH /v1/loan-applications/{id}` for editing mutable draft attributes (e.g. updating `termMonths` while the application is still in `DRAFT`).

## 4. Filtering, Sorting, Sparse Fieldsets & `POST /search`

- **Exact & range filtering**: `GET /v1/orders?status=PENDING&currency=USD&createdAfter=2026-01-01T00:00:00Z`
- **Sorting**: `GET /v1/orders?sort=-createdAt,totalAmount` (`-` prefix indicates descending order).
- **Sparse fieldsets (payload reduction)**: `GET /v1/customers?fields=id,fullName,email`
- **Reject unknown query parameters**: Return `400 Bad Request` on unrecognized filter names (e.g., `?stauts=PAID`) instead of silently ignoring typos and returning unfiltered data.

### Sensitive or Complex Queries (`POST /v1/<resources>/search`)
Query parameters appear in access logs, browser history, and proxy traces, and face ~2 KB URL length limits. When filtering by **PII** (SSN, tax ID, email, phone) or deeply nested boolean filters, expose a read-only search sub-resource:

```http
POST /v1/customers/search HTTP/1.1
Content-Type: application/json

{
  "email": "alice@example.com",
  "documentNumber": "74829102",
  "limit": 25
}
```
Return `200 OK` with the standard paginated collection schema and `Cache-Control: no-store`.

## 5. Pagination: Keyset / Cursor vs Offset

Every collection endpoint must enforce defensive limits (`default_limit = 25`, `max_limit = 100`). Unbounded list endpoints are forbidden.

### Keyset / Cursor Pagination (Recommended Default)
Uses a deterministic, indexed tie-breaker key (`(created_at DESC, id DESC)`) encoded into an opaque URL-safe Base64 `cursor` token:

```http
GET /v1/orders?limit=25&cursor=eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTI1VDEwOjE1OjAwWiIsImlkIjoiYWJjLTEyMyJ9
```

Backed by an $O(1)$ index seek in SQL:
```sql
SELECT id, customer_id, status, total_amount, currency, created_at
FROM orders
WHERE (created_at, id) < ($1, $2)
ORDER BY created_at DESC, id DESC
LIMIT 26; -- fetch limit + 1 to detect hasMore without COUNT(*)
```

Response envelope (avoid running expensive `COUNT(*)` totals on large tables):
```json
{
  "items": [ ... ],
  "pagination": {
    "limit": 25,
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTI1VDA5OjU4OjExWiIsImlkIjoiYWJjLTA5OCJ9",
    "hasMore": true
  }
}
```

### Offset Pagination (`?page=2&limit=25` or `?offset=25&limit=25`)
Use only for small back-office tables (< 10,000 rows) that require numbered page jumps. `OFFSET N` scans and discards $N$ rows ($O(N)$ degradation) and suffers from skipped/duplicate rows when concurrent inserts occur.
