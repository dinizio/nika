---
name: testing
description: Plans and conducts risk-based verification, validation, testing, acceptance, and experiments, including retrospective defect measures. Use for test strategy, functional/nonfunctional testing, or experimental validation. Excludes stack-specific test syntax (use stack skills) and mutation score analysis (use mutation-testing).
---

# Verification and validation

## Objective

Define and execute risk-proportionate verification, validation, and acceptance strategies grounded in observed evidence.

## Activation conditions

- **Use when:** planning test strategy, balancing functional/nonfunctional checks, reporting test pass rates/DCE, or structuring empirical validation.
- **Do NOT use when:** writing framework-specific test code or running standalone mutation-testing tool configuration.

Verification checks whether implementation meets requirements; validation assesses fitness for intended use. Scale depth to risk and binding obligations.

1. **Plan:** Identify requirements, user outcomes, quality attributes, hazards, and acceptance criteria. Select test levels, isolated environments, and representative data; agree on measurable criteria before execution.
2. **Functional:** Test at unit, integration, and system levels: normal, boundary, invalid, state transitions, persistence, failure/recovery, and regressions. Validate key workflows with users or representatives when feasible.
3. **Nonfunctional:** Test security/privacy, performance/capacity, reliability, recovery, accessibility, and compatibility under realistic workloads and threat scenarios-not arbitrary universal thresholds.
4. **Report & decide:** Record tested version, environment, method, actual results, failures, and limitations; distinguish untested/inconclusive from passing. Never invent evidence. Fix defects, rerun affected checks, and obtain acceptance or an authorized exception for remaining open defects.

## Retrospective measures & experiments

- **Test pass rate:** `passed / executed` (report blocked/skipped separately; 0 executed = undefined; high rate does not prove coverage).
- **Defect containment effectiveness (DCE):** `pre / (pre + post)` over a fixed post-release cohort/window for retrospective learning only-never to gate the same prerelease.
- **Experiments (when empirical/academic rigor is needed):** State hypothesis, variables, baseline, and acceptance criteria before execution; record deviations honestly and separate correlation from causation.
