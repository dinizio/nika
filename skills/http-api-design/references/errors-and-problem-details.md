# Standardized Error Handling: RFC 9457 Problem Details

IETF **RFC 9457** (*Problem Details for HTTP APIs*, July 2023, which obsoletes RFC 7807) defines a standard machine-readable error envelope using `Content-Type: application/problem+json`.

Never return `200 OK` with `{ "success": false, "error": "..." }`, and never invent incompatible per-service error shapes.

## 1. RFC 9457 Members & API Contract Policy

In the RFC 9457 section 3.1 specification itself, all five standard members (`type`, `title`, `status`, `detail`, `instance`) are formally optional (`type` defaults to `"about:blank"` when omitted). However, for deterministic client handling across your API surface, enforce **`type`, `title`, `status`, and `detail` as required in your OpenAPI schema**:

| Member | Type | Spec Status | API Contract Rule |
| :--- | :--- | :--- | :--- |
| `type` | URI (`string`) | Optional in RFC (defaults to `"about:blank"`) | **Required in API contract.** Stable URI or URN identifying the problem category (e.g. `https://api.example.com/errors/insufficient-funds`). Clients branch on `type`, never on `detail`. |
| `title` | `string` | Optional in RFC | **Required in API contract.** Short, human-readable summary invariant across occurrences of this `type`. |
| `status` | `integer` | Optional in RFC | **Required in API contract.** Must match the actual HTTP response status code (`400`, `409`, `422`, etc.). |
| `detail` | `string` | Optional in RFC | **Recommended/Required.** Human-readable explanation specific to this occurrence, safe to log or assist debugging. |
| `instance` | URI (`string`) | Optional in RFC | Request path or trace URI identifying this specific occurrence (`/v1/orders/ord-991/cancellation`). |
| `errors` / `invalid-params` | `array` | Extension member | Structured list of field-level validation failures (`name` / `pointer`, `reason`, `code`). |

## 2. Concrete Examples

### Semantic / Domain Validation Error (`422 Unprocessable Content`)

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json; charset=utf-8
Cache-Control: no-store

{
  "type": "https://api.bank.example.com/errors/invalid-loan-parameters",
  "title": "Invalid Loan Parameters",
  "status": 422,
  "detail": "The requested loan configuration violates unsecured personal loan risk limits.",
  "instance": "/v1/loan-applications/0195b3a0-7c10-7000-8000-000000009901",
  "errors": [
    {
      "field": "termMonths",
      "pointer": "#/termMonths",
      "code": "MAX_TERM_EXCEEDED",
      "reason": "termMonths must be between 6 and 72 for unsecured personal loans."
    }
  ]
}
```

### State Conflict (`409 Conflict`)

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json; charset=utf-8
Cache-Control: no-store

{
  "type": "https://api.bank.example.com/errors/illegal-state-transition",
  "title": "Illegal State Transition",
  "status": 409,
  "detail": "Loan application 0195b3a0-7c10-7000-8000-000000009901 is already DISBURSED and cannot be cancelled.",
  "instance": "/v1/loan-applications/0195b3a0-7c10-7000-8000-000000009901/cancellation"
}
```

## 3. Error Security Boundaries

1. **Zero internal leakage on 5xx**: On unhandled exceptions (`500 Internal Server Error`), return a generic `detail` (`"An unexpected internal error occurred."`) with a correlation/trace ID extension field (`"traceId": "4bf92f3577b34da6a3ce929d0e0e4736"`). Never serialize Java/Go stack traces, table/constraint names, or internal hostnames.
2. **Prevent enumeration when security requires it**: If an unauthorized user probes `/v1/Direct-Resource/{id}` where revealing existence leaks private tenancy information, return `404 Not Found` rather than `403 Forbidden`.
