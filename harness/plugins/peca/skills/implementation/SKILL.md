---
name: implementation
description: Implements, reviews, and integrates software changes securely with risk-proportionate controls, tests, and traceable integration evidence. Use for coding tasks, code reviews, and CI integration. Excludes standalone architecture specs (use design) and stack-specific syntax/idioms (delegate to stack skills).
---

# Implementation and integration

## Objective

Deliver secure, reviewable, integrated code changes with co-located automated tests and verified build evidence.

## Activation conditions

- **Use when:** executing cross-cutting implementation discipline, secure code reviews, error/timeout hygiene, and CI integration.
- **Do NOT use when:** designing standalone API/DB contracts (use `http-api-design` / `data-design`) or needing language-specific idioms (load the matching stack skill below).

Use for a roadmap increment or individual change. Start from intended behavior, constraints, interfaces, acceptance criteria, and risk; clarify gaps before editing.

1. **Increment:** Break work into small, coherent increments with a reversible integration order, explicit dependencies, and expected test outcomes before changing code.
2. **Code & security:** Write readable, cohesive code with explicit interfaces and no unnecessary complexity. Validate inputs at trust boundaries, parameterize data access, enforce server-side authorization, protect secrets/logs, pin/audit dependencies, and keep dev/test/prod credentials isolated.
3. **Failure handling:** Propagate or translate errors with actionable context without leaking secrets. Bound timeouts and retries, avoid blind retries on non-idempotent operations, release resources, and preserve consistency.
4. **Tests:** Add focused automated tests alongside code (normal, boundary, invalid, failure paths, plus realistic integration tests for contracts and persistence). See [testing](../testing/SKILL.md).
5. **Review & integrate:** Review proportionately to risk (peer review or explicit self-review + automated checks). Integrate frequently, run relevant checks, and record actual artifact versions and test results-never claim completion from an unrun check.
