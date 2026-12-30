---
name: design
description: Designs and evaluates software architecture, component boundaries, API/data contracts, and proportionate security controls. Use when making technical decisions, evaluating trade-offs, modeling threats, or producing implementation-ready designs. Excludes language-specific coding (use stack skills) and visual UI craft (use software-design skills).
---

# Architecture, Detailed Design & Security

## Objective

Produce proportionate, implementation-ready architectural and security designs with explicit trade-offs, boundaries, and verification criteria.

## Activation conditions

- **Use when:** evaluating architectural trade-offs, defining component/API/data boundaries, modeling threats, or reviewing technical designs.
- **Do NOT use when:** writing language-specific code (use `software-engineering` stack skills) or visual/token/UX design (use `software-design` skills).

Work from current [requirements](../requirements/SKILL.md), constraints, and operational context. Match design depth to risk and reversibility-iterate as evidence changes rather than writing an upfront dossier.

## 1. Depth Gate

Choose the lightest artifact that makes the change safe to implement and verify:

- **Small / local change:** State invariants, state transitions, and edge cases inline. No diagram or ADR needed.
- **Feature / boundary change:** Produce C4 Level 1/2 Mermaid diagrams (system context + containers/components), explicit API/data contracts, and a 4-question trust-boundary threat check.
- **Cross-system / irreversible decision:** Write a short Nygard ADR (Status, Context, Decision, Consequences, Revisit trigger) comparing viable alternatives against constraints, cost, operability, and quality drivers.

## 2. Core Design Flow

1. **Frame drivers & boundaries:** Identify quality scenarios, external dependencies, deployment topology, and trust boundaries. Record assumptions and open questions in existing work tracking.
2. **Define components & contracts:**
   - Assign clear responsibilities, failure paths, and operational boundaries (default to a modular monolith unless scaling, ownership, or isolation drivers justify distribution).
   - Specify APIs and contracts: inputs, outputs, validation, error semantics, authz, compatibility, timeouts, and retry/idempotency.
   - Detail data ownership, schema, invariants, consistency/transactions, lifecycle, migration, and recovery.
   - Define automated fitness functions (lint rules, contract tests, dependency checks) where architectural boundaries must hold over time.
3. **Detail behavior & UI states:** Specify algorithms, state transitions, and edge cases. For user interfaces, cover navigation, loading/empty/success/error states, keyboard/assistive access, and responsiveness; delegate visual craft, tokens, and component design to `software-design/` skills.
4. **Model threats at trust boundaries:** Answer four questions for each boundary:
   1. What are we building (assets, sensitive data, entry points, actors)?
   2. What can go wrong (credible misuse, failure, CIA impact)?
   3. What are we going to do about it (proportionate controls: least privilege, authn/authz, input validation, crypto/key lifecycle, safe failure, auditability, recovery)?
   4. How will we verify it works (tests, checks, residual risk, authorized disposition)?
5. **Evaluate trade-offs:** For consequential choices, compare viable options (including existing tech) and record the rationale and revisit trigger in an ADR or work tracking.
6. **Verify alignment:** Check the design against acceptance criteria and obligations. Feed newly discovered constraints back into requirements and carry open questions into implementation and testing.

## Hard Guardrails

- **NEVER** produce big-design-up-front (BDUF) for easily reversible implementation details.
- **NEVER** introduce speculative microservices, event buses, or distributed boundaries without an explicit, documented driver.
- **NEVER** treat a planned security control as proof of effectiveness-specify how it will be verified and record residual risk.
- **NEVER** pad designs with compliance boilerplate or unverified standards claims.
