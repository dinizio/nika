# Mutation Testing

Inject small synthetic faults (mutants) into production code to verify whether existing tests catch behavioral changes. Use it to expose weak assertions and missing boundary checks on high-risk logic: never as a replacement for conventional tests or a vanity metric.

## Preconditions & Scope

- **Prerequisite:** run only on a passing, deterministic, order-independent suite with timeouts configured. Never analyze a failing or flaky suite.
- **Target:** business rules, domain invariants, calculations, validation, conditional logic, state transitions, policies, authorization decisions, and critical transformations.
- **Exclude (document why):** generated code, third-party code, simple getters/setters, behaviorless data structures, configuration, logging-only code, serialization boilerplate, and migrations. Never exclude meaningful code to inflate the score.

## Operators

Enable only operators that model realistic defects for the code under test:

| Operator | Mutation examples | Catches |
|---|---|---|
| **Relational** | `>`↔`>=`, `<`↔`<=`, `==`↔`!=` | Missing boundary-value tests |
| **Conditional** | `AND`↔`OR`, negate condition | Incomplete decision logic |
| **Arithmetic** | `+`↔`-`, `*`↔`/` | Broken calculations, totals, limits |
| **Return value** | `true`↔`false`, object→`null`, number→`0`, collection→empty | Weak/missing return assertions |
| **Statement / call removal** | Drop state change, persistence, event, or key call | Missing side-effect/interaction checks |

## Execution, Classification & Score

**Flow:** verify green suite → select target code & operators → generate mutant → run relevant tests → record status → restore original code (never leave code mutated) → repeat → report.

| Status | Meaning | Action |
|---|---|---|
| **Killed** | At least one test failed | Done |
| **Survived** | All tests passed despite the fault | Investigate weak assertion or missing case |
| **No Coverage** | No test executed the mutated line | Add test or confirm code is dead |
| **Timed Out** | Excessive runtime / infinite loop | Inspect and classify per project policy |
| **Equivalent** | No observable behavioral difference | Document/exclude; do not write artificial tests |
| **Error** | Mutant failed to build/run cleanly | Fix config or tooling |

```text
Mutation Score = Killed / (Total - Equivalent) * 100
```

A survivor does not prove a production bug: it proves the suite cannot distinguish the original behavior from the mutated behavior. Treat **~80%** as a starting baseline for critical logic, then adapt per module.

## Assertion Quality, Boundaries & Conditions

- **Avoid weak assertions:** `is not null`, `exists`, `size >= 0`, `does not throw`.
- **Assert exact outcomes:** expected value, resulting state, specific exception, collection contents, expected arguments/side effects.
- **Boundary values:** for `x >= min`, test `min - 1`, `min`, `min + 1` (likewise around `max`) when domain-valid: priority: limits, prices, quantities, lengths, pagination, date/time ranges, thresholds.
- **Compound conditions:** for `OR`, test `(T,F)`, `(F,T)`, `(F,F)` (and `(T,T)` if distinct); for `AND`, verify each failing conjunct changes the outcome. Skip mechanical combinations that cannot alter behavior.

## Surviving & Equivalent Mutants

**Survivor triage:** inspect diff → identify behavioral difference → check if it matters → locate the test that should catch it → strengthen assertion or add scenario → rerun normal suite and mutation check.

Common causes: missing scenarios, happy-path-only tests, weak assertions, missing boundaries/failures/state/exception/return checks, dead code, equivalent mutants.

**Equivalent mutants:** confirm no observable behavior changes, document, exclude from score where supported. **Never** write artificial tests or alter correct production code just to kill an equivalent mutant.

## Performance, Test Levels & Coverage

- **Test level priority:** unit tests → focused integration → broad integration → E2E only when necessary. Prefer fast, isolated suites; avoid unnecessary external infrastructure.
- **Runtime controls:** configure timeouts, scope to changed/critical code, run only relevant tests, reuse incremental results, parallelize only isolated tests.
- **Coverage vs. mutation:** coverage shows *executed* code; mutation shows *verified* behavior. `High coverage + low mutation score` signals weak assertions. Interpret both together.

## Configuration, CI Gate & Rollout

- **Config defines:** production targets, test targets, operators, justified exclusions, timeouts, score threshold, report output, parallel/incremental policies.
- **Pipeline order:** build → unit → integration → mutation → quality gate evaluation.
- **Scope by context:** changed code locally/dev → critical modules on PR → broader suite on main → full run periodically.
- **Gate priority:** business rules, invariants, financial math, authz, validation, state transitions, security decisions. Confirmed equivalent mutants must not fail the gate.
- **Rollout:** verify green suite → pick critical logic → configure targets/operators/timeouts → baseline run → fix real survivors → set score threshold → automate in CI → expand scope progressively.

## Tools & Standards

- **PITest** (Java/JVM): https://pitest.org/
- **Stryker Mutator** (JS/TS, C#/.NET, Scala): https://stryker-mutator.io/
- **cargo-mutants** (Rust): https://github.com/sourcefrog/cargo-mutants
- **mutmut** (Python): https://github.com/boxed/mutmut
- **go-mutesting / gremlins** (Go)
- **ISO/IEC/IEEE 29119-4:** https://www.iso.org/standard/60032.html

## Pitfalls

- Running on failing or flaky tests, or mutating the whole repo / generated / third-party code on day one.
- Treating line coverage as proof of test strength, or chasing 100% mutation score blindly.
- Writing tests for implementation details or artificial tests to kill equivalent mutants.
- Modifying correct production code just to appease the mutator.
- Hiding weak tests via broad exclusions or disabling relevant operators.

## Worked Example

```text
FUNCTION IS_ELIGIBLE_FOR_DISCOUNT(age, total_purchases):
  IF age >= 65 OR total_purchases > 500.00 THEN RETURN TRUE
  RETURN FALSE
```

- **Weak suite (100% line coverage, low mutation score):** calls `(70, 100.00)` and asserts `RESULT IS_NOT_NULL`.
  - Mutant 1 (`age >= 65` → `age > 65`): returns `TRUE` → **SURVIVED**.
  - Mutant 2 (`OR` → `AND`): returns `FALSE` → **SURVIVED** (because `FALSE` is not null).
- **Strong suite (kills both):**
  - `(65, 100.00) == TRUE` (boundary kills Mutant 1)
  - `(40, 500.01) == TRUE` (`OR` branch kills Mutant 2)
  - `(40, 100.00) == FALSE` (negative path)
