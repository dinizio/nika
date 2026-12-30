# Evolvability, Versioning, Worked Example & OpenAPI 3.1 Contract

## 1. Backward-Compatible Evolution & Versioning

Prefer additive, non-breaking changes within the existing major version (`/v1/`):
- **Non-breaking (deploy in place)**: Adding new endpoints, adding optional request fields/query params, or adding new fields to JSON responses (clients must ignore unknown properties).
- **Breaking (requires `/v2/`)**: Removing or renaming fields, changing field types (e.g. number to object), making an optional request parameter required, or tightening validation on existing inputs.

### Sunset & Deprecation Headers (RFC 8594 & RFC 9745)
When deprecating `/v1/` in favor of `/v2/`, run both versions in parallel during a migration window and emit standard lifecycle headers:
```http
Deprecation: @1790467200
Sunset: Wed, 25 Aug 2027 00:00:00 GMT
Link: <https://api.bank.example.com/docs/v2-migration>; rel="sunset"
```

---

## 2. Worked Example: Loan Applications API

Notice the key RESTful and domain-modeling choices in this example:
- **Monetary values** (`requestedAmount`) use exact decimal strings (`"25000.00"`) + ISO-4217 `currency` (`"USD"`), never IEEE-754 floats.
- **Collection items** stay lightweight (no per-row `_links` bloat).
- **`PATCH`** modifies a mutable `DRAFT` application using a **strong `ETag`** (`"1"` -> `"2"`) and `Cache-Control: no-store`.
- **Approval** is an explicit domain transition sub-resource (`POST /v1/loan-applications/{id}/approval`), not an anemic status-field patch.

### A. Keyset-Paginated Collection (`GET /v1/loan-applications?limit=2`)

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
Cache-Control: private, max-age=30

{
  "items": [
    {
      "id": "0195b3a0-7c10-7000-8000-000000009901",
      "customerId": "0195b390-1a20-7000-8000-000000044810",
      "requestedAmount": "25000.00",
      "currency": "USD",
      "termMonths": 36,
      "status": "DRAFT",
      "createdAt": "2026-08-25T10:30:00Z"
    },
    {
      "id": "0195b3a0-6b00-7000-8000-000000009900",
      "customerId": "0195b380-9f00-7000-8000-000000031200",
      "requestedAmount": "15000.00",
      "currency": "USD",
      "termMonths": 24,
      "status": "APPROVED",
      "createdAt": "2026-08-25T10:15:00Z"
    }
  ],
  "pagination": {
    "limit": 2,
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTA4LTI1VDEwOjE1OjAwWiIsImlkIjoiMDE5NWIzYTAtNmIwMC03MDAwLTgwMDAtMDAwMDAwMDA5OTAwIn0",
    "hasMore": true
  }
}
```

### B. Conditional Partial Update on a `DRAFT` (`PATCH`)

```http
PATCH /v1/loan-applications/0195b3a0-7c10-7000-8000-000000009901 HTTP/1.1
Host: api.bank.example.com
Authorization: Bearer eyJhbGciOiJFUzI1Ni...
If-Match: "1"
Content-Type: application/merge-patch+json
Accept: application/json

{
  "termMonths": 48
}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8
ETag: "2"
Cache-Control: no-store

{
  "id": "0195b3a0-7c10-7000-8000-000000009901",
  "customerId": "0195b390-1a20-7000-8000-000000044810",
  "requestedAmount": "25000.00",
  "currency": "USD",
  "termMonths": 48,
  "status": "DRAFT",
  "createdAt": "2026-08-25T10:30:00Z"
}
```

### C. Explicit Domain State Transition (`POST /v1/loan-applications/{id}/approval`)

```http
POST /v1/loan-applications/0195b3a0-7c10-7000-8000-000000009901/approval HTTP/1.1
Host: api.bank.example.com
Authorization: Bearer eyJhbGciOiJFUzI1Ni...
Idempotency-Key: 8f14e45f-ceea-467a-a839-000000000001
If-Match: "2"
Content-Type: application/json

{
  "approvedInterestRate": "0.1150",
  "underwriterNotes": "Verified debt-to-income ratio below 28%."
}
```

---

## 3. Complete OpenAPI 3.1.0 Contract

```yaml
openapi: 3.1.0
info:
  title: Loan Applications API
  version: 1.0.0
  description: RESTful HTTP API adhering to RFC 9110, RFC 9111, RFC 9457, and OpenAPI 3.1.
paths:
  /v1/loan-applications:
    get:
      summary: List loan applications with keyset pagination
      operationId: listLoanApplications
      parameters:
        - name: status
          in: query
          schema:
            $ref: '#/components/schemas/LoanStatus'
        - name: cursor
          in: query
          schema:
            type: string
        - name: limit
          in: query
          schema:
            type: integer
            minimum: 1
            maximum: 100
            default: 25
      responses:
        '200':
          description: Paginated loan applications.
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoanApplicationPage'
        '400':
          $ref: '#/components/responses/ProblemBadRequest'

    post:
      summary: Submit a new loan application
      operationId: createLoanApplication
      parameters:
        - name: Idempotency-Key
          in: header
          required: true
          schema:
            type: string
            format: uuid
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateLoanApplicationRequest'
      responses:
        '201':
          description: Loan application created.
          headers:
            Location:
              description: Canonical URI of the created loan application.
              schema:
                type: string
                format: uri-reference
            ETag:
              description: Strong entity tag for optimistic concurrency.
              schema:
                type: string
                example: '"1"'
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoanApplicationResponse'
        '409':
          $ref: '#/components/responses/ProblemConflict'
        '422':
          $ref: '#/components/responses/ProblemUnprocessable'

  /v1/loan-applications/{id}:
    parameters:
      - name: id
        in: path
        required: true
        schema:
          type: string
          format: uuid
    get:
      summary: Retrieve a loan application by ID
      operationId: getLoanApplication
      parameters:
        - name: If-None-Match
          in: header
          schema:
            type: string
      responses:
        '200':
          description: Loan application found.
          headers:
            ETag:
              schema:
                type: string
            Cache-Control:
              schema:
                type: string
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoanApplicationResponse'
        '304':
          description: Not Modified.
        '404':
          $ref: '#/components/responses/ProblemNotFound'

    patch:
      summary: Partially update a draft loan application
      operationId: patchLoanApplication
      parameters:
        - name: If-Match
          in: header
          required: true
          schema:
            type: string
            example: '"1"'
      requestBody:
        required: true
        content:
          application/merge-patch+json:
            schema:
              $ref: '#/components/schemas/PatchLoanApplicationRequest'
      responses:
        '200':
          description: Draft loan application updated.
          headers:
            ETag:
              schema:
                type: string
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoanApplicationResponse'
        '409':
          $ref: '#/components/responses/ProblemConflict'
        '412':
          $ref: '#/components/responses/ProblemPreconditionFailed'
        '422':
          $ref: '#/components/responses/ProblemUnprocessable'

  /v1/loan-applications/{id}/approval:
    post:
      summary: Approve a loan application
      operationId: approveLoanApplication
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
            format: uuid
        - name: Idempotency-Key
          in: header
          required: true
          schema:
            type: string
            format: uuid
        - name: If-Match
          in: header
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ApproveLoanApplicationRequest'
      responses:
        '200':
          description: Loan application approved.
          headers:
            ETag:
              schema:
                type: string
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/LoanApplicationResponse'
        '409':
          $ref: '#/components/responses/ProblemConflict'
        '412':
          $ref: '#/components/responses/ProblemPreconditionFailed'
        '422':
          $ref: '#/components/responses/ProblemUnprocessable'

components:
  responses:
    ProblemBadRequest:
      description: Bad Request (malformed syntax or unknown parameter).
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetails'
    ProblemNotFound:
      description: Resource not found.
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetails'
    ProblemConflict:
      description: Resource state conflict or in-flight duplicate request.
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetails'
    ProblemPreconditionFailed:
      description: Precondition Failed (strong ETag mismatch on If-Match).
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetails'
    ProblemUnprocessable:
      description: Domain rule or semantic validation error.
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetails'

  schemas:
    MoneyAmount:
      type: string
      pattern: '^\d+(\.\d{2})$'
      examples: ["25000.00"]

    LoanStatus:
      type: string
      enum: [DRAFT, UNDER_REVIEW, APPROVED, REJECTED, DISBURSED]

    CreateLoanApplicationRequest:
      type: object
      required: [customerId, requestedAmount, currency, termMonths]
      properties:
        customerId:
          type: string
          format: uuid
        requestedAmount:
          $ref: '#/components/schemas/MoneyAmount'
        currency:
          type: string
          enum: [USD, EUR]
        termMonths:
          type: integer
          minimum: 6
          maximum: 72

    PatchLoanApplicationRequest:
      type: object
      properties:
        requestedAmount:
          $ref: '#/components/schemas/MoneyAmount'
        termMonths:
          type: integer
          minimum: 6
          maximum: 72

    ApproveLoanApplicationRequest:
      type: object
      required: [approvedInterestRate]
      properties:
        approvedInterestRate:
          type: string
          pattern: '^0\.\d{4}$'
          examples: ["0.1150"]
        underwriterNotes:
          type: [string, "null"]
          maxLength: 1000

    LoanApplicationResponse:
      type: object
      required: [id, customerId, requestedAmount, currency, termMonths, status, createdAt]
      properties:
        id:
          type: string
          format: uuid
        customerId:
          type: string
          format: uuid
        requestedAmount:
          $ref: '#/components/schemas/MoneyAmount'
        currency:
          type: string
          enum: [USD, EUR]
        termMonths:
          type: integer
        approvedInterestRate:
          type: [string, "null"]
        status:
          $ref: '#/components/schemas/LoanStatus'
        createdAt:
          type: string
          format: date-time

    LoanApplicationPage:
      type: object
      required: [items, pagination]
      properties:
        items:
          type: array
          items:
            $ref: '#/components/schemas/LoanApplicationResponse'
        pagination:
          type: object
          required: [limit, hasMore]
          properties:
            limit:
              type: integer
            nextCursor:
              type: [string, "null"]
            hasMore:
              type: boolean

    ProblemDetails:
      type: object
      required: [type, title, status, detail]
      properties:
        type:
          type: string
          format: uri
        title:
          type: string
        status:
          type: integer
        detail:
          type: string
        instance:
          type: string
          format: uri-reference
        errors:
          type: array
          items:
            type: object
            required: [field, reason]
            properties:
              field:
                type: string
              pointer:
                type: string
              code:
                type: string
              reason:
                type: string
```

---

## 4. Pre-Production Checklist

- [ ] **URIs & Domain Transitions**: Plural `kebab-case` nouns for collections (<= 2 levels deep); sub-resource endpoints (`POST /.../{id}/approval`) for business state transitions.
- [ ] **Method Semantics**: `GET`/`HEAD` are strictly read-only; `PUT` and `DELETE` are idempotent; `PATCH` uses `application/merge-patch+json` or RFC 6902.
- [ ] **Status Codes & Errors**: No `200 OK` error envelopes; all 4xx/5xx responses return RFC 9457 `application/problem+json` without leaking internal details.
- [ ] **Exact Money & Time**: Monetary fields use decimal strings or integer minor units with ISO-4217 currency; timestamps use UTC RFC 3339.
- [ ] **Strong ETags on `If-Match`**: Optimistic concurrency uses strong ETags (`"1"`), never weak ETags (`W/"..."`).
- [ ] **Atomic `Idempotency-Key`**: Critical `POST` endpoints commit the completed idempotency record in the same database transaction as the business write.
- [ ] **Defensive Pagination & Caching**: Collections enforce `limit` bounds with keyset cursors; mutations and sensitive endpoints set `Cache-Control: no-store`.
