# Security Testing & Threat Modeling

## 1. Lightweight Threat Modeling (STRIDE)

Before implementing authentication (`iam`), file uploads, or SSR, document a concise `docs/threat-model.md` covering:

- **Spoofing / Elevation of Privilege:** Route guards (`CanActivateFn`) are UX-only; backend APIs must enforce authorization. Never trust client-side role flags alone.
- **Information Disclosure (SSR & Logs):**
  - Never log credentials, passwords, or JWTs (`console.log(command)` / `console.log(token)`).
  - Set `includeRequestsWithAuthHeaders: false` in `withHttpTransferCacheOptions()` so authenticated responses are not serialized into SSR HTML.
  - Never share mutable module-level state across SSR requests.
- **Tampering / XSS:** Enforce Angular template sanitization, ban `innerHTML` and unjustified `bypassSecurityTrust*`, and add `rel="noopener noreferrer"` on all `target="_blank"` links.
- **SSRF / Host Header Injection (SSR):** Set `NG_ALLOWED_HOSTS` (or `security.allowedHosts` in `angular.json`) for `AngularNodeAppEngine`.

---

## 2. CSP, Tokens & SSR Security

- **Strict CSP:** Enable `"autoCSP": true` in `angular.json` or per-request `CSP_NONCE` in `server.ts` so hydration and `withEventReplay()` work without `'unsafe-inline'`.
- **Token Storage:** In pure CSR, guard `localStorage` with `isPlatformBrowser`. In SSR, prefer `HttpOnly; Secure; SameSite=Lax` cookies forwarded by the server rather than reading `localStorage` for SSR requests.
- **Secrets:** Never place API keys, OAuth client secrets, or database credentials in `environment.ts` or any client-bundled file.

---

## 3. Penetration & Dependency Checks

- **Dependency audit:** Run `npm audit --audit-level=high` in CI.
- **Automated DAST (Conditional):** Run OWASP ZAP baseline scan against staging SSR before production releases when authentication is active.
- **Formal Verification:** Do **not** introduce TLA+/Alloy for standard Angular DDD apps; rely on TypeScript `strict` mode, branded Value Objects, and discriminated unions.

---

## Security Checklist

- [ ] No `console.log` of tokens, passwords, or PII in stores/interceptors.
- [ ] No `bypassSecurityTrust*` or `innerHTML` without documented sanitization review.
- [ ] `localStorage` / `window` / `document` guarded with `isPlatformBrowser` or `afterNextRender`.
- [ ] `autoCSP` or `CSP_NONCE` configured when SSR + hydration are enabled.
- [ ] `NG_ALLOWED_HOSTS` configured for SSR deployments.
- [ ] `withHttpTransferCacheOptions({ includeRequestsWithAuthHeaders: false })` active.
- [ ] All external `target="_blank"` links include `rel="noopener noreferrer"`.
