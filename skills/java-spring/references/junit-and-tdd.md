# JUnit 5/6 & TDD Reference

**When to use:** Writing, structuring, and reviewing Java 25 / Spring Boot unit and integration tests: JUnit Jupiter mechanics, AAA/BVA, `@ParameterizedTest`, `@Nested`, AssertJ, exception contracts, Meszaros test doubles/Mockito, fixtures, `Clock`, Awaitility, `@ResourceLock`, `@TempDir`, Maven Surefire/Failsafe & Gradle CI gates, and checklists.

Baseline stack: JUnit Jupiter (`5.11+` / `6.1.3+`), AssertJ `3.26+`, Mockito `5+`, Testcontainers `1.20+`, Awaitility `4.2+`, JaCoCo, PITest (opt-in). Exclude legacy JUnit Vintage unless maintaining JUnit 3/4 tests.

---

## 1. Unit vs. Integration Boundaries & Test Naming

- **Unit tests (`*Test.java`, `@Tag("unit")`)**: FIRST: milliseconds, pure in-memory, zero disk/socket/DB/Spring context I/O. Test domain invariants, policies, and application orchestration with in-memory doubles.
- **Integration tests (`*IT.java`, `@Tag("integration")`)**: Verify real collaboration across ORM/JPA, SQL dialect, constraints, migrations (Flyway/Liquibase), and wire protocols using **Testcontainers** (prefer the JVM-level **Singleton Container Pattern** over per-class startup or H2; do not enable `.withReuse(true)` in CI).
- **DB cleanup**: Avoid blind `@Transactional` rollbacks alone (can bypass flush/commit constraints and `afterCommit` hooks). Call `saveAndFlush()` + `entityManager.clear()`, or run table truncation / `deleteAllInBatch()` between tests.
- **SUT & 4 mental questions**: (1) What is the SUT? (2) What preconditions apply? (3) What single stimulus runs? (4) What observable outcome is expected?
- **Naming**: `should<ExpectedOutcome>When<Condition>` (or `<method>_<scenario>_<result>`). Use `@DisplayName` or `@DisplayNameGeneration(ReplaceUnderscores.class)` for living documentation. Never use generic names like `testSave()` or test private methods via reflection.
- **Disabled tests**: Every `@Disabled("TICKET-123: reason")` must cite an active issue; CI should reject undocumented disabled tests.

---

## 2. AAA, Equivalence Partitioning & Boundary Value Analysis

- Follow **Arrange / Act / Assert** (Given/When/Then) with one logical Act per test. Omit boilerplate `// Arrange` / `// Act` / `// Assert` comments on concise 2–3 line tests.
- Never chain `Act -> Assert -> Act -> Assert` in one unit test; split sequential transitions into separate tests.
- Apply **Equivalence Partitioning (EP)** and **Boundary Value Analysis (BVA)** for ranges `[min, max]`: test `min - 1` (invalid), `min` (valid), nominal, `max` (valid), `max + 1` (invalid), plus edge cases (`null`, empty/whitespace, zero, negatives, numeric limits).
- **Contract resilience**: Assert public contracts and observable state/returns. Tests must stay green when private helpers or internal collections are refactored.

---

## 3. Parameterized Tests & `@Nested` Contexts

- Use `@ParameterizedTest` only when every case runs the **exact same assertion logic** (no `if/else` branching inside the body). Split valid and invalid cases into separate methods.
- Sources: `@ValueSource`, `@NullAndEmptySource`, `@EnumSource`, `@CsvSource`, `@CsvFileSource`, `@MethodSource` (returning `Stream<Arguments>` for rich domain objects). Use `name = "[{index}] ..."` for readable reports.

```java
@ParameterizedTest(name = "subtotal {0} -> fee {1}")
@CsvSource({
    "0.01,   9.99",
    "49.99,  9.99",
    "50.00,  0.00",
    "120.00, 0.00"
})
void shouldWaiveShippingFeeAtOrAboveFiftyDollars(BigDecimal subtotal, BigDecimal expectedFee) {
    assertThat(calculator.calculateFee(subtotal)).isEqualByComparingTo(expectedFee);
}

@ParameterizedTest
@NullAndEmptySource
@ValueSource(strings = {"   ", "BAD_CODE", "too-lowercase"})
void shouldRejectInvalidPromoCodeFormat(String invalidCode) {
    assertThatThrownBy(() -> PromoCode.of(invalidCode))
        .isInstanceOf(IllegalArgumentException.class);
}
```

- Use `@Nested` inner classes for stateful aggregates to model BDD `Given -> When -> Then` hierarchies. Outer `@BeforeEach` runs before nested `@BeforeEach`.

---

## 4. Assertions & Exception Contracts (AssertJ + JUnit)

- Use **AssertJ** (`assertThat`) for collections, object graphs, `BigDecimal`, exceptions, and multi-field diagnostics. JUnit `assertEquals(expected, actual)` is fine for simple scalars. Never use Java's `assert` keyword (disabled without `-ea`).
- **`BigDecimal`**: Always `isEqualByComparingTo("25.00")` (never `isEqualTo`, which is scale-sensitive).
- **Collections**: `.hasSize(...)`, `.extracting(Order::id, Order::status).containsExactly(tuple(...))`, `containsExactlyInAnyOrder`, `filteredOn`, `allSatisfy`.
- **Object graphs**: `assertThat(actual).usingRecursiveComparison().ignoringFields("createdAt").isEqualTo(expected)`.
- **Grouped assertions**: `assertSoftly(s -> { ... })` or JUnit `assertAll(...)` so one failure does not mask related fields.
- **Exceptions**:
  - Default to `assertThrows(BaseDomainException.class, ...)` or `assertThatThrownBy(...)` for polymorphic hierarchies.
  - Reserve `assertThrowsExactly(ConcreteException.class, ...)` for cases where the exact subclass carries distinct handling semantics.
  - Always inspect message, error code, or custom fields (`extracting("shortfall")`).
  - Avoid `assertDoesNotThrow` on state-changing operations (verify the resulting state instead). Reserve it for idempotent `void` methods with no other observable outcome.

---

## 5. Lifecycle, Determinism, Concurrency & Async

- **Lifecycle (`PER_METHOD`, default)**: JUnit instantiates a fresh test class per `@Test`. **Do not** set instance fields to `null` in `@AfterEach`. Reserve `@AfterEach` strictly for external/thread state (`SecurityContextHolder.clearContext()`, `System.clearProperty`, open streams, `ThreadLocal`). Use `PER_CLASS` only for expensive shared read-only fixtures.
- **Deterministic time**: Inject `java.time.Clock` into domain logic and pass `Clock.fixed(Instant.parse(...), ZoneOffset.UTC)` in tests (never rely on bare `Instant.now()` / `LocalDate.now()`).
- **Async polling (no `Thread.sleep`)**: Use **Awaitility**:
  ```java
  await().atMost(Duration.ofSeconds(5)).pollInterval(Duration.ofMillis(100))
      .untilAsserted(() -> assertThat(outboxRepository.findById("evt-1")).get()
          .extracting("processedAt").isNotNull());
  ```
- **Timeouts**: Treat timeouts as CI hang safeguards (e.g., 5s), not micro-benchmarks (use JMH for benchmarks). Prefer declarative `@Timeout` or `assertTimeout` (same thread). **Never** use `assertTimeoutPreemptively` around code relying on `ThreadLocal` (`@Transactional`, `SecurityContextHolder`, Hibernate sessions) because it runs on a separate thread.
- **Assumptions**: Use `assumeTrue` / `assumeFalse` / `assumingThat` strictly for environmental prerequisites (aborts cleanly as skipped), never for business logic.
- **Parallel & filesystem isolation**: Protect shared JVM globals with `@ResourceLock(value = Resources.SYSTEM_PROPERTIES, mode = ResourceAccessMode.READ_WRITE)` (or `LOCALE`). Test serialization/formatting in memory (`StringWriter`) as `@Tag("unit")`; classify physical disk tests using `@TempDir Path tempDir` as `@Tag("component")` or `@Tag("integration")`. Use `TestInfo` / `TestReporter` instead of `System.out.println`.

---

## 6. Test Doubles (Meszaros), Mockito & Fixture Strategy

- **Taxonomy**: Dummy (unused arg), Stub (canned return), Spy (wraps real object), Mock (verifies expected calls), Fake (working in-memory shortcut, e.g., `ConcurrentHashMap` repository).
- **What to double vs. keep real**:
  - **Mock/Fake/Stub**: repositories (in application tests), ACL services, external facades, payment/email/event gateways.
  - **Keep real**: value objects, aggregates, entities, commands, queries, and the class under test (never mock domain models: it bypasses invariants).
  - **`@Spy`**: Reserve for refactoring legacy code seams where constructor DI cannot yet be retrofitted.
- **Interaction verification**: Prefer state verification first. Use `verify()` / `verifyNoMoreInteractions()` **only** when the outbound call itself is the business contract (charging a card, sending email, immutable audit log); calling `verifyNoMoreInteractions()` everywhere creates brittle tests. Always verify `save` is **not** called on failure paths (`verify(repo, never()).save(any())`).
- **Fixtures (Object Mother & Test Data Builder)**:
  - Keep data simple, readable, and deterministic (no `UUID.randomUUID()` or `Math.random()` in assertions; no production seed data).
  - Use **Object Mother** for common named presets (`OrderMother.standardOrder()`) and **Test Data Builder** (`OrderTestBuilder.anOrder().withStatus(...).build()`) for complex aggregates so tests override only scenario-relevant fields while preserving valid invariants.

---

## 7. Build Integration, CLI, Coverage & CI Quality Gates

- **Maven Surefire / Failsafe**:
  - Surefire (`mvn test`): includes `**/*Test.java`, excludes `@Tag("integration")`.
  - Failsafe (`mvn verify`): includes `**/*IT.java`, runs `@Tag("integration")` in `integration-test` + `verify`.
  - Single class / method: `mvn -Dtest=OrderDiscountTest test`, `mvn -Dtest=OrderDiscountTest#shouldApplyDiscount test`, `mvn test -Dgroups="unit"`, `mvn verify -Dgroups="integration"`.
- **Gradle**: `test` task uses `useJUnitPlatform { excludeTags("integration") }`; dedicated `integrationTest` task includes `@Tag("integration")` and `shouldRunAfter("test")`. Single test: `./gradlew test --tests "com.example.OrderDiscountTest.shouldApplyDiscount"`.
- **Fail-fast trade-off**: Use fail-fast (`-Dsurefire.skipAfterFailureCount=1` / `--fail-fast`) locally for quick feedback; run the **full suite** in centralized CI pull request pipelines so all regressions are reported in one pass.
- **Coverage & mutation**:
  - Prioritize high coverage on domain (value objects, aggregates, domain services), application services, and ACLs; medium on commands/queries/controllers; repositories via `*IT.java`.
  - JaCoCo detects unexercised code: it does **not** prove assertion quality. Use PITest mutation testing (see [testing-mutation.md](testing-mutation.md)) scoped to core `domain` / `application` packages or nightly builds as a complementary assertion-strength signal (account for equivalent mutants; thresholds are team policy).

---

## 8. Recommended TDD Timeline & Checklist

**Timeline per bounded context:** (1) Value Objects → (2) Enums with behavior → (3) Commands & Queries → (4) Aggregates & state transitions → (5) Domain Services → (6) Application Command Services (mocked repos/ACL) → (7) Application Query Services → (8) ACL Outbound Services → (9) REST Transformers & Controllers (`@WebMvcTest`) / Error Handlers → (10) Persistence `*IT.java` (`@DataJpaTest` + Testcontainers) → (11) Coverage / CI / optional PITest.

**Checklist:**
- [ ] Unit tests (`*Test.java`) are fast, deterministic, in-memory, and order-independent.
- [ ] Real DB/infrastructure tests (`*IT.java`) use Testcontainers + migrations + explicit cleanup.
- [ ] Behavioral names, AAA structure, EP/BVA boundaries, and negative/failure paths are covered.
- [ ] AssertJ fluent assertions (`isEqualByComparingTo`, `usingRecursiveComparison`, `assertSoftly`) and proper `assertThrows` / `assertThrowsExactly`.
- [ ] Value objects, aggregates, commands, and queries are real (never mocked); `save()` verified not called on failure.
- [ ] `Clock.fixed()`, Awaitility, `@TempDir`, `@ResourceLock`, no `Thread.sleep()`, no `assertTimeoutPreemptively` with `ThreadLocal`, no cargo-cult nulling in `@AfterEach`.
- [ ] `verifyNoMoreInteractions` restricted to external side-effect contracts; no undocumented `@Disabled`.
- [ ] Surefire/Failsafe (or Gradle `test`/`integrationTest`) run in CI on every push/PR with JaCoCo report.
