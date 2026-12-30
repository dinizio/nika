# Concurrency, Atomic Idempotency, Caching, Rate Limiting & Performance

## 1. Optimistic Concurrency: Strong `ETag` & `If-Match` (RFC 9110)

When multiple actors or processes can update the same mutable resource (e.g., editing a draft loan application, updating inventory thresholds, modifying account settings), prevent the **lost-update problem** using HTTP conditional requests (`ETag` + `If-Match`).

### Critical RFC 9110 section 8.8.3 & section 13.1.1 Rule: Strong vs Weak ETags
- **Strong ETag (`ETag: "v1"` or `ETag: "e92a83f1c"`)**: Quoted opaque string **without** a `W/` prefix. Required for `If-Match` mutations.
- **Weak ETag (`ETag: W/"33a-k98"`)**: Uppercase `W/` prefix **outside** the quotes. Per **RFC 9110 section 13.1.1**, `If-Match` evaluates preconditions using the **strong comparison function**, under which weak ETags **never match**! Sending a weak ETag in `If-Match` guarantees `412 Precondition Failed`. Use weak ETags only for `If-None-Match` (`GET`/`HEAD`) cache validation.

### Concurrency Flow
1. **`GET` returns current strong `ETag`** (typically derived from the aggregate's integer `version` column in the database, e.g., `ETag: "3"`):
   ```http
   HTTP/1.1 200 OK
   ETag: "3"
   ```
2. **Client sends `If-Match: "3"` on `PUT` / `PATCH` / `DELETE`**:
   ```http
   PATCH /v1/loan-applications/0195b3a0-7c10-7000-8000-000000009901 HTTP/1.1
   If-Match: "3"
   Content-Type: application/merge-patch+json
   ```
3. **Atomic database check**:
   ```sql
   UPDATE loan_applications
   SET term_months = $1, version = version + 1, updated_at = CURRENT_TIMESTAMP
   WHERE id = $2 AND version = $3;
   ```
   - If `0` rows updated (and the row exists): return **`412 Precondition Failed`**.
   - If the endpoint requires `If-Match` and the client omitted the header: return **`428 Precondition Required`**.

*(Scope pragmatically: require `If-Match` on shared/collaborative mutable resources where lost updates matter; do not force `If-Match` onto append-only creations or naturally idempotent single-writer endpoints where it adds friction without safety.)*

---

## 2. Atomic `Idempotency-Key` for Critical `POST` Operations

Because `POST` is not idempotent, network timeouts force clients to retry without knowing whether the first attempt succeeded. Support `Idempotency-Key: <UUID>` (`draft-ietf-httpapi-idempotency-key-header`) on critical creations and domain transitions (payments, order placement, approvals, disbursements).

### Atomic Transaction Protocol (Zero Crash Window)

The idempotency completion state **must commit in the exact same database transaction** as the business write. If the server committed the business transaction first and updated `idempotency_keys` in a separate step, a crash between those two steps would leave the key uncommitted or `IN_FLIGHT`, causing a retry to double-charge or stay permanently stuck.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant API as API Server
    participant DB as PostgreSQL

    Client->>API: POST /v1/payments (Idempotency-Key: 9b1deb4d-...)
    API->>DB: INSERT INTO idempotency_keys (key, principal_id, request_hash, status='IN_FLIGHT') ON CONFLICT DO NOTHING
    alt Row Inserted (First Attempt)
        API->>DB: BEGIN
        API->>DB: INSERT INTO payments (...)
        API->>DB: UPDATE idempotency_keys SET status='COMPLETED', http_status=201, response_body=... WHERE key=$1
        API->>DB: COMMIT (Payment + COMPLETED status commit atomically!)
        API-->>Client: 201 Created
    else Conflict (Duplicate Key)
        API->>DB: SELECT status, request_hash, http_status, response_body FROM idempotency_keys WHERE key=$1
        alt request_hash != incoming_hash
            API-->>Client: 422 Unprocessable Content (Key reused with different payload)
        else status == 'IN_FLIGHT'
            API-->>Client: 409 Conflict (Original request still executing; retry shortly)
        else status == 'COMPLETED'
            API-->>Client: 201 Created (Replay stored http_status and response_body)
        end
    end
```

---

## 3. HTTP Caching (`Cache-Control` - RFC 9111)

- **Sensitive data & all mutations (`POST`, `PUT`, `PATCH`, `DELETE`)**:
  ```http
  Cache-Control: no-store
  ```
  Per RFC 9111 section 5.2.2.5, `no-store` alone instructs all private and shared caches never to store the response (combining `private, no-cache, no-store, must-revalidate` is redundant noise). Never return `max-age` on a `PATCH` or `POST` response.
- **User-specific cacheable `GET` with revalidation**:
  ```http
  Cache-Control: private, max-age=60
  ETag: "3"
  ```
  Clients send `If-None-Match: "3"` (or `W/"..."`) on subsequent reads and receive a bodyless `304 Not Modified` when unchanged.
- **Public catalog / reference `GET`**:
  ```http
  Cache-Control: public, max-age=300, stale-while-revalidate=60
  ```

---

## 4. Rate Limiting & Payload Efficiency

- **Rate limiting headers**: On throttled endpoints, return `429 Too Many Requests` with `Retry-After: <seconds>` and standard IETF rate-limit headers:
  ```http
  HTTP/1.1 429 Too Many Requests
  Retry-After: 15
  RateLimit-Policy: 100;w=60
  RateLimit: limit=100, remaining=0, reset=15
  Content-Type: application/problem+json
  ```
- **Transport compression**: Enable `br` (Brotli), `zstd`, or `gzip` via `Accept-Encoding` / `Content-Encoding` at the gateway or server for responses > 1 KB.
