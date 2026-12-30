# Performance, UX, and Security Verification Methods

Covers **Benchmark**, **Performance**, **Usability**, **UI/UX**, **Penetration Testing**, and **Threat Modeling**.

## 15. Benchmark Tests
- **Scope:** repeatable micro-benchmarks measuring latency, throughput, and allocations of hot functions/queries.
- **Rules:** run before and after optimizations on stable hardware; compare distributions/medians and allocations (`allocs/op`), never single noisy runs.
- **Tools:** Go `testing.B` + `benchstat`, JMH (Java), Criterion (Rust), Vitest bench.

## 16. Performance Tests (Load, Stress, Soak, Spike)
- **Scope:** verify system SLOs (p95/p99 latency, error rate, memory growth, saturation point) under realistic and peak concurrency.
- **Types:** *Load* (expected peak), *Stress* (find breaking point), *Soak* (detect leaks over hours), *Spike* (sudden traffic burst).
- **Rules:** test against production-like data sizes and connection pools; monitor CPU, memory, DB locks, and queue depth.
- **Tools:** k6, Gatling, Locust, Vegeta.

## 17. Usability Tests
- **Scope:** observe real or representative users attempting core tasks to measure task completion, error rate, time-on-task, and friction points.
- **Rules:** test real flows (onboarding, checkout, search, error recovery) with clear, non-leading tasks; record observable confusion rather than asking "do you like it?".

## 18. UI/UX Tests
- **Scope:** verify visual hierarchy, responsive breakpoints (mobile/tablet/desktop), empty/loading/error states, keyboard navigation, focus visibility, contrast, and WCAG 2.2 accessibility.
- **Tools:** Playwright visual/axe assertions, Lighthouse CI, screen-reader spot checks. See `software-design/ux-review-and-polish` and `software-design/web-accessibility-and-semantics` for deep audits.

## 19. Penetration Tests
- **Scope:** authorized adversarial testing attempting to exploit authentication/authorization (IDOR, BOLA, privilege escalation), injection (SQLi, XSS, SSRF, command injection), misconfigurations, secret exposure, and business-logic abuse.
- **Rules:** only test **authorized** environments/targets; prioritize OWASP Top 10 / ASVS / WSTG checks; record reproduction steps, severity, and verified fix + regression test.
- **Tools:** OWASP ZAP, Burp Suite, `trivy`/`govulncheck`/`cargo audit`/`npm audit`.

## 20. Threat Modeling
- **Scope:** proactive architecture review identifying assets, trust boundaries, attackers, threats (e.g., STRIDE: Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege), mitigations, and residual risk.
- **Rules:** run *before* shipping high-risk features (auth, payments, multi-tenancy, file uploads, external webhooks). A written mitigation is not proof: link each critical control to a verification test.
