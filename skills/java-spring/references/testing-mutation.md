# Mutation Testing (PITest: Opt-In Only)

**When to use**: **Strictly opt-in** for critical `domain/` and `application/` logic (pricing, billing, state machines) when you want to verify assertion strength-**never** add PITest by default to standard CRUD or DTOs/JPA entities.

Line and branch coverage only measure which lines were *executed*; **mutation testing** measures whether your assertions actually *detect bugs*. PITest injects small syntactic faults (mutants) into production bytecode and runs your fast unit tests against each mutant: if a test fails, the mutant is **killed**; if all tests pass, it **survived**.

## 1. Core Rules

1. **Green baseline first**: All existing unit tests (`mvn test`) must pass deterministically before running PITest.
2. **Target domain and application logic only**: Scope `targetClasses` to `domain.*` and `application.*`. Exclude `*Config*`, `*Dto*`, `*Resource*`, `*PersistenceEntity*`, `*Assembler*`, and `*IT` integration suites.
3. **Analyze survivors before writing tests**: Every surviving mutant is one of:
   - A **missing boundary or branch test** (e.g., `>=` mutated to `>` survived because the exact boundary was never tested).
   - A **weak or missing assertion** (e.g., only checking `isPositive()` instead of `isEqualByComparingTo("10.00")`).
   - An **equivalent mutant** (observable behavior is identical, e.g. `items.size() <= 0` -> `items.size() == 0`): simplify the code (`items.isEmpty()`) or ignore; never write artificial tests for equivalent mutants.
4. **Keep runs fast**: Exclude `*IT` tests and enable `withHistory` for incremental PR feedback.

## 2. Core Mutation Operators & Outcomes

| Operator Category | Original Code | Mutated Code | What It Tests |
| :--- | :--- | :--- | :--- |
| **Conditionals Boundary** | `if (age >= 18)` | `if (age > 18)` | Exact boundary values (`18` must be explicitly tested). |
| **Negate Conditionals** | `if (status == PAID)` | `if (status != PAID)` | Both branches have distinct outcome assertions. |
| **Math / Arithmetic** | `total = price - discount` | `total = price + discount` | Exact output values are asserted (not just `total > 0`). |
| **Return Values** | `return true;` / `Optional.of(x)` | `return false;` / `Optional.empty()` | Callers assert the returned value. |
| **Void Method Calls** | `auditLog.record(event);` | *(removed)* | Contractually required side effects are verified. |
| **Logical Connectors** | `if (isActive && isVerified)` | `if (isActive \|\| isVerified)` | Independent condition combinations are covered. |

**Mutant Outcomes**:
- **`KILLED`**: At least one test failed (desired).
- **`SURVIVED`**: Executed, but all tests passed (weak assertion or missing boundary).
- **`NO_COVERAGE`**: Not executed by any test (automatically survives).
- **`TIMED_OUT`**: Infinite loop / exceeded timeout (counted as detected).
- **`EQUIVALENT`**: Semantically identical; cannot be killed.

$$\text{Mutation Score (\%)} = \frac{\text{Killed Mutants}}{\text{Total Valid Mutants} - \text{Equivalent Mutants}} \times 100$$

## 3. Worked Example: Why 100% Line Coverage Still Misses Bugs

```java
public final class DiscountPolicy {
    public BigDecimal calculateDiscount(BigDecimal subtotal, boolean isVip) {
        if (isVip && subtotal.compareTo(new BigDecimal("100.00")) >= 0) {
            return subtotal.multiply(new BigDecimal("0.10"));
        }
        return BigDecimal.ZERO;
    }
}
```

- **Weak suite (100% JaCoCo line coverage, 50% mutation score)**: Testing `(200.00, true)` with `assertThat(discount).isPositive()` and `(50.00, false)` with `isZero()` lets both the boundary mutant (`>= 0` -> `> 0`) and math mutant (`0.10` / `multiply`) **survive**.
- **Mutation-hardened suite (100% mutation score)**:
  - `(100.00, true)` -> `.isEqualByComparingTo("10.00")` (kills boundary & math mutants)
  - `(99.99, true)` -> `.isEqualByComparingTo("0")` (kills boundary mutant)
  - `(150.00, false)` -> `.isEqualByComparingTo("0")` (kills logical connector mutant)

## 4. PITest Maven Configuration (`pom.xml`)

Always include `pitest-junit5-plugin` so PITest discovers JUnit Jupiter (`@Test`, `@ParameterizedTest`, `@Nested`) suites:

```xml
<plugin>
    <groupId>org.pitest</groupId>
    <artifactId>pitest-maven</artifactId>
    <version>1.17.4</version>
    <dependencies>
        <dependency>
            <groupId>org.pitest</groupId>
            <artifactId>pitest-junit5-plugin</artifactId>
            <version>1.2.1</version>
        </dependency>
    </dependencies>
    <configuration>
        <mutators>STRONGER</mutators>
        <targetClasses>
            <param>com.example.*.domain.*</param>
            <param>com.example.*.application.*</param>
        </targetClasses>
        <excludedClasses>
            <param>*Config*</param>
            <param>*Dto*</param>
            <param>*Resource*</param>
            <param>*PersistenceEntity*</param>
        </excludedClasses>
        <excludedTestClasses>
            <param>*IT</param>
        </excludedTestClasses>
        <threads>4</threads>
        <withHistory>true</withHistory>
        <mutationThreshold>80</mutationThreshold>
    </configuration>
</plugin>
```

```bash
mvn test-compile org.pitest:pitest-maven:mutationCoverage
```

## 5. Triage Workflow & Checklist

1. **Dead/redundant code?** Delete unreachable defensive branches already guaranteed by Value Objects.
2. **Equivalent mutant?** Simplify expression (`items.isEmpty()`) or ignore-do not write fake tests.
3. **Missing boundary or assertion?** Add a targeted unit test for `min`/`max` or exact return/side-effect assertions.

- [ ] Unit test suite passes 100% deterministically before starting PITest
- [ ] Mutation scope targets `domain` and `application` logic and excludes `*IT` and boilerplate
- [ ] Surviving mutants are triaged into dead-code removal, simplification, or stronger assertions
