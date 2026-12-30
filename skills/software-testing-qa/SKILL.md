---
name: software-testing-qa
description: Selects, designs, reviews, and runs risk-proportionate software testing and QA across 20 methods - unit, functional, component, contract, acceptance, regression, smoke, fuzz, property-based, formal verification, static analysis, lint, coverage, mutation, benchmark, performance, usability, UI/UX, penetration testing, and threat modeling. Language-agnostic; use when choosing test types, designing verification strategies, evaluating test-suite strength (including mutation testing), or setting up CI quality gates. Excludes framework-specific runner syntax (use stack skills) and writing new production features.
---

# Software Testing & QA (20 Methods)

## Objective

Pick and verify the smallest mix of testing, analysis, security, performance, and UX methods proportionate to system risk: no vanity coverage targets or cargo-cult tooling.

## Activation conditions

- **Use when:** choosing test/QA methods, designing verification strategies or CI gates, evaluating test strength (mutation, fuzz, property-based, formal), or planning threat modeling, pentesting, benchmarking, load, usability, or UI/UX checks.
- **Do NOT use when:** only writing framework-specific runner syntax (use the stack skill) or building production features without a QA goal.

## Core rules

1. **Match method to risk.** Default baseline: **lint + static analysis + unit + component/functional + regression + smoke**. Add specialized methods only where failure impact justifies cost.
2. **Test behavior, not internals.** Ask: *does this test fail if the behavior breaks, or if the internals change?* If it breaks on harmless refactors, rewrite or delete it.
3. **Prefer no new test over a brittle, mock-heavy test.** Test real boundaries (logic, schemas, DB, UI trees); never mock your own domain logic just to hit a line count.
4. **Coverage is a signal, not a goal.** Execution ≠ verification. Pair diff coverage with strong behavioral assertions and [mutation testing](references/mutation-testing.md) on critical logic.
5. **Prevent regressions deterministically.** Every bug fix gets a failing regression test first; no `time.Sleep`, wall-clock assertions, or order-dependent state.
6. **Security and UX need explicit checks.** Functional tests and coverage miss injection, broken auth, poor keyboard flow, and unclear copy.

## The 20 Methods Matrix

| # | Method | Question answered | When to use | Reference |
|---|---|---|---|---|
| 1 | **Unit** | Does this isolated rule behave right? | Always (fast pure logic, invariants) | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 2 | **Functional** | Does the user/API scenario meet requirements? | Core flows & API endpoints | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 3 | **Component** | Does a module/UI/service work at its local boundary? | UI widgets, adapters, service slices | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 4 | **Contract** | Do producer and consumer agree on wire/schema? | Multi-service APIs, webhooks, events | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 5 | **Acceptance** | Does the feature satisfy stakeholder criteria? | Key journeys, critical releases | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 6 | **Regression** | Did a fixed bug or contract return? | Every bug fix & high-risk change | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 7 | **Smoke** | Is the deployed build alive and reachable? | Post-deploy / pre-E2E gate | [functional-and-contract-testing.md](references/functional-and-contract-testing.md) |
| 8 | **Fuzz** | Do malformed inputs crash or panic it? | Parsers, codecs, validators, public inputs | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 9 | **Property-Based** | Do invariants hold across generated inputs? | Math, round-trips, pricing, state machines | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 10 | **Formal Verification** | Is the invariant *mathematically* guaranteed? | Consensus, auth protocols, safety kernels | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 11 | **Static Analysis** | Are there type, null, race, or taint bugs statically? | Every PR | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 12 | **Lint** | Does code follow style and safety rules? | Every PR (fast CI gate) | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 13 | **Coverage** | Which branches/lines are unexercised? | Risk-guided gap discovery | [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md) |
| 14 | **Mutation** | Would tests *fail* if behavior changed? | High-risk domain logic & weak-assertion audits | [mutation-testing.md](references/mutation-testing.md) |
| 15 | **Benchmark** | How fast / alloc-heavy is this hot path? | Hot loops, parsers, DB queries, perf diffs | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |
| 16 | **Performance** | Do SLOs hold under load, stress, soak, or spike? | Public APIs, launches, SLA checks | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |
| 17 | **Usability** | Can users finish tasks without confusion? | Onboarding, checkout, complex workflows | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |
| 18 | **UI/UX** | Are layout, responsiveness, contrast, and a11y intact? | Web/mobile screens across states & viewports | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |
| 19 | **Penetration** | Can an attacker exploit auth, input, config, or APIs? | Internet-facing apps, auth/billing, periodic reviews | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |
| 20 | **Threat Modeling** | Where are trust boundaries, threats, and mitigations? | New architecture, auth/payments, sensitive data | [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md) |

## References

- [functional-and-contract-testing.md](references/functional-and-contract-testing.md): Methods 1–7 & stack mapping
- [rigor-static-and-property-testing.md](references/rigor-static-and-property-testing.md): Methods 8–14
- [mutation-testing.md](references/mutation-testing.md): Method 14 deep-dive (operators, triage, CI gates, worked example)
- [performance-ux-and-security-testing.md](references/performance-ux-and-security-testing.md): Methods 15–20

## Official References

- **ISTQB:** https://www.istqb.org/
- **OWASP WSTG:** https://owasp.org/www-project-web-security-testing-guide/
- **OWASP Threat Modeling:** https://owasp.org/www-community/Threat_Modeling
- **WCAG 2.2:** https://www.w3.org/TR/WCAG22/
- **Google Testing Blog:** https://testing.googleblog.com/

## Related Skills

- Stacks: [go](../go/SKILL.md), [java-spring](../java-spring/SKILL.md), [nextjs](../nextjs/SKILL.md), [angular](../angular/SKILL.md), [flutter](../flutter/SKILL.md), [rust-dioxus](../rust-dioxus/SKILL.md).
- UI/UX & Accessibility: [ux-review-and-polish](../ux-review-and-polish/SKILL.md), [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md).
- API & Data contracts: [http-api-design](../http-api-design/SKILL.md), [data-design](../data-design/SKILL.md).
