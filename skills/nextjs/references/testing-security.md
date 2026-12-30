# Security Testing and Threat Modeling

Verify trust boundaries, authorization, and secret isolation across Next.js App Router layers.

## 1. Threat Modeling (STRIDE)

Run a lightweight STRIDE review during feature design for sensitive workflows: authentication, multi-tenant data access, payments, file uploads, and webhooks.

| Threat | Next.js App Router Risk | Mitigation |
| --- | --- | --- |
| **Spoofing** | Forged session cookies, weak JWT verification, or trusting client-supplied `userId` | Verify session/JWT server-side in `loaders.ts`, `actions.ts`, and `route.ts`; derive `userId` from session only |
| **Tampering** | Unvalidated Server Action arguments or `FormData` payloads | Parse every external input with Zod in `schemas.ts` before calling `data-access.ts` |
| **Repudiation** | Sensitive mutations without an audit trail | Record actor ID, action, target ID, and timestamp in an append-only audit log for billing/admin/auth events |
| **Information Disclosure** | Returning full DB rows to Server Components or passing sensitive fields to `'use client'` components | Use explicit `select` projections and DTO mappers in `data-access.ts` / `loaders.ts`; never serialize secrets or internal columns |
| **Denial of Service** | Unbounded Server Actions, missing pagination limits, or unthrottled public endpoints | Enforce max page sizes in Zod schemas, cap upload sizes, and rate-limit public `route.ts` / Server Actions |
| **Elevation of Privilege** | IDOR or relying solely on `middleware.ts` / `proxy.ts` for authorization | Enforce ownership and tenant checks (`where: { id, organizationId }`) inside `loaders.ts`, `actions.ts`, and `route.ts` |

---

## 2. Penetration Testing and Security Checks

### Automated Checks

- **Dependency scanning**: Run `bun audit --audit-level=high` in CI to catch known vulnerable packages.
- **Dynamic scanning (DAST)**: Run OWASP ZAP baseline/active scans against a staging deployment before major releases.

### Manual Checks (Next.js App Router Specific)

1. **Direct Server Action invocation**:
   - Capture a `Next-Action` header and POST directly to the endpoint with `curl` or a script, bypassing client UI validation and disabled buttons.
   - Confirm the action still rejects unauthenticated users, invalid Zod payloads, and unauthorized resource IDs.
2. **IDOR checks across all entry points**:
   - Test `loaders.ts`, `actions.ts`, and `app/api/**/route.ts` with a valid session belonging to User B while requesting or mutating User A's resource ID.
   - Verify `403` / `404` or thrown authorization error, and confirm `data-access.ts` scopes queries by `userId` or `tenantId`.
3. **Webhook signature verification**:
   - Send unsigned, replayed, or tampered payloads to webhook `route.ts` handlers.
   - Verify HMAC/signature checks run on the raw request body (`await req.text()`) before parsing JSON or mutating state, returning `400`/`401` on mismatch.
4. **Server-only and secret isolation**:
   - Confirm `import 'server-only';` is at the top of every `data-access.ts` and server secret module.
   - Inspect built client bundles and RSC flight payloads to verify no server secrets or `process.env` values without `NEXT_PUBLIC_` leak to the browser.

---

## 3. Formal Verification

Formal verification (such as TLA+ or Alloy) is rarely needed in standard Next.js applications. Reserve it only for extreme invariants where a bug causes irreversible loss -- for example, custom cryptographic protocols, distributed consensus, or multi-step financial ledger state machines.

---

## Security Checklist

- [ ] STRIDE review completed for auth, multi-tenant, payment, upload, and webhook features
- [ ] Every Server Action (`actions.ts`), loader (`loaders.ts`), and Route Handler (`route.ts`) verifies session and resource ownership
- [ ] All inputs validated with Zod before reaching `data-access.ts`
- [ ] `import 'server-only'` present on `data-access.ts` and server-only utilities
- [ ] No secrets in `NEXT_PUBLIC_*` variables or serialized into Client Component props
- [ ] Webhook `route.ts` handlers verify cryptographic signatures against the raw body
- [ ] `bun audit` runs in CI and OWASP ZAP runs against staging pre-release
