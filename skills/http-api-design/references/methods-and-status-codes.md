# HTTP Method Semantics, PATCH, Status Codes & Async Operations

## 1. RFC 9110 Method Safety and Idempotency

- **Safe (Read-only)**: Must not mutate server resource state (`GET`, `HEAD`, `OPTIONS`).
- **Idempotent**: Multiple identical requests produce the exact same resource state as a single request (`GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`).

| Method | RFC Reference | Safe | Idempotent | Semantics |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | RFC 9110 section 9.3.1 | Yes | Yes | Retrieve a resource or collection representation. Never mutates state. |
| `HEAD` | RFC 9110 section 9.3.2 | Yes | Yes | Identical to `GET` without the response body (inspect `ETag`, `Content-Length`). |
| `OPTIONS` | RFC 9110 section 9.3.7 | Yes | Yes | Inspect allowed methods (`Allow` header) or CORS preflight. |
| `POST` | RFC 9110 section 9.3.3 | No | No* | Create a subordinate resource, execute a domain transition sub-resource, or run `/search`. (*Make retry-safe with `Idempotency-Key`.) |
| `PUT` | RFC 9110 section 9.3.4 | No | Yes | **Complete replacement** of the target resource. Omitted mutable fields are reset/cleared. |
| `PATCH` | RFC 5789 | No | Conditional | **Partial modification** of mutable resource fields. |
| `DELETE` | RFC 9110 section 9.3.5 | No | Yes | Delete or archive target resource. Subsequent calls return `204` or `404`. |

### Pragmatic `PATCH` Semantics
1. **JSON Merge Patch (RFC 7386 - `application/merge-patch+json` or documented `application/json` partial DTO)**: Send only the fields to modify; omitted fields remain untouched, and explicit `null` clears nullable fields. This is the simplest and most widely supported option.
2. **JSON Patch (RFC 6902 - `application/json-patch+json`)**: Send an ordered array of atomic operations (`[{"op": "replace", "path": "/termMonths", "value": 48}]`). Reserve for fine-grained array/document manipulations.

## 2. Canonical HTTP Status Codes

### 2xx - Success
- **`200 OK`**: Request succeeded with a response payload (`GET`, `PUT`, `PATCH`, or synchronous command).
- **`201 Created`**: New resource created (`POST` or upsert `PUT`). **Must** include `Location: /v1/<resources>/<id>`.
- **`202 Accepted`**: Request accepted for asynchronous background processing (see section 3 below).
- **`204 No Content`**: Operation succeeded with an intentionally empty response body (common for `DELETE`).

### 3xx - Redirection & Conditional Read
- **`304 Not Modified`**: Client's cached copy matches `If-None-Match` / `If-Modified-Since`. Must have an empty body.
- **`308 Permanent Redirect`**: Permanent URI relocation preserving the original HTTP method and body.

### 4xx - Client Errors
- **`400 Bad Request`**: Malformed JSON syntax, wrong data type, or unknown query parameter.
- **`401 Unauthorized`**: Missing, expired, or invalid authentication credentials. Include `WWW-Authenticate`.
- **`403 Forbidden`**: Authenticated caller lacks permission for this resource or operation (or resource existence is intentionally masked as `404`).
- **`404 Not Found`**: Target resource URI does not exist.
- **`405 Method Not Allowed`**: HTTP verb not supported on this URI. Must include `Allow: GET, POST`.
- **`409 Conflict`**: State conflict (e.g., illegal aggregate state transition, duplicate business key, or concurrent in-flight `Idempotency-Key`).
- **`412 Precondition Failed`**: Conditional mutation header `If-Match` did not match the current strong `ETag`.
- **`415 Unsupported Media Type`**: Unsupported `Content-Type` header.
- **`422 Unprocessable Content`**: Well-formed JSON that violates domain invariants or semantic validation rules (e.g., `termMonths > 72`, `Idempotency-Key` reused with different payload).
- **`428 Precondition Required`** (RFC 6585): Endpoint requires an `If-Match` header that the client omitted.
- **`429 Too Many Requests`**: Rate limit exceeded. Include `Retry-After` and `RateLimit` headers.

### 5xx - Server Errors
- **`500 Internal Server Error`**: Unexpected server failure. Never expose stack traces or internal SQL errors.
- **`502 Bad Gateway` / `503 Service Unavailable` / `504 Gateway Timeout`**: Upstream failure or temporary overload; include `Retry-After` on `503`.

## 3. Asynchronous Operations (`202 Accepted` Pattern)

When an operation takes longer than a fast HTTP request window (e.g., bulk export, report generation, slow third-party underwriting):

1. Return **`202 Accepted`** immediately with a `Location` header pointing to a status resource and a `Retry-After` hint:
   ```http
   HTTP/1.1 202 Accepted
   Location: /v1/operations/op-0195b3a0
   Retry-After: 5
   Content-Type: application/json
   Cache-Control: no-store

   {
     "operationId": "op-0195b3a0",
     "status": "RUNNING",
     "createdAt": "2026-08-25T10:30:00Z"
   }
   ```
2. While running, `GET /v1/operations/op-0195b3a0` returns `200 OK` with `"status": "RUNNING"`.
3. Once finished, `GET /v1/operations/op-0195b3a0` returns `200 OK` with `"status": "SUCCEEDED"` and `"resultLocation": "/v1/exports/exp-991"` (or redirects with `303 See Other`).
