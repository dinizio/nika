# Testing Strategy, TDD Workflow & Verification Types

**Default lightweight baseline (covers 95% of features with zero over-engineering)**:
1. **Domain (`*Test.java`)**: Plain JUnit + AssertJ on VOs, Aggregates (`reconstitute`), Events, and Domain Services.
2. **Application & ACL (`*Test.java`)**: `@ExtendWith(MockitoExtension.class)` on handlers (`Result<T, E>`, `never().save(...)`) and ACL translation.
3. **REST (`*Test.java`)**: `@WebMvcTest` for routes, `@Valid` -> `ProblemDetail`, and security.
4. **JPA (`*IT.java`)**: `@DataJpaTest` **only** for custom/derived queries, cascades, or DB constraints.

**Never test**: trivial getters/setters, Lombok boilerplate, constant-only enums, 1-to-1 assemblers already exercised by `@WebMvcTest`, or default `JpaRepository` CRUD. Everything beyond the baseline below is **strictly opt-in when risk justifies it**.

## 1. Vertical Slice TDD Order (Inside-Out)

1. **Value Objects (`domain/model/valueobjects/`)**: Failing tests for compact-constructor invariants -> implement `record`.
2. **Aggregate & Domain Events (`domain/model/aggregates/`, `events/`)**: Failing tests for factories, `reconstitute(...)`, command transitions, invariant rejections, and emitted events -> implement aggregate.
3. **Domain Services (`domain/services/`)**: Pure multi-object policies -> unit test directly.
4. **Application Commands, Queries & Handlers (`application/`)**: Failing handler tests with port fakes/mocks covering success, missing data, `Result` failures, and `never().save(...)` -> implement handler.
5. **Outbound Adapters (`infrastructure/persistence/jpa/`, `acl/`)**: ACL unit tests + `@DataJpaTest` (`*IT.java`) for custom queries, cascades, and constraints.
6. **Inbound REST (`interfaces/rest/`)**: `@WebMvcTest` for HTTP status, `@Valid`, security, and `ProblemDetail`.

## 2. When to Use Which Verification Type (Java 25+ / Spring Boot)

Apply techniques **proportionally to risk**. Never add heavy tooling to trivial CRUD.

| Type | When to Use | When NOT to Use | How to Apply in Java / Spring |
| :--- | :--- | :--- | :--- |
| **Unit Tests** | Always on domain VOs, aggregates, domain services, and application handlers. | Trivial getters, Lombok boilerplate, 1-to-1 assemblers. | JUnit 5/6 + AssertJ + Mockito (`*Test.java`, `mvn test`). |
| **Component Tests** | Verifying a bounded context slice (controller + service + mocked/test DB) or a Spring slice (`@WebMvcTest`, `@DataJpaTest`). | Replacing fast unit tests with `@SpringBootTest` everywhere. | `@WebMvcTest`, `@DataJpaTest`, or `@SpringBootTest(webEnvironment = MOCK)` in `*IT.java`. |
| **Functional Tests** | End-to-end business flows across multiple layers/endpoints (e.g. create course -> add item -> enroll). | Simple single-endpoint CRUD already covered by `@WebMvcTest`. | `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `TestRestTemplate` / `WebTestClient` + Testcontainers (`*IT.java`). |
| **Contract Tests** | Cross-context APIs (`interfaces/acl`, `application/api`) or external HTTP consumers/providers where breaking changes hurt other teams. | Internal private classes inside a single bounded context. | Provider-side `@WebMvcTest` / Spring Cloud Contract / OpenAPI schema diff; consumer-side WireMock. |
| **Acceptance Tests** | Verifying user-story acceptance criteria (Given/When/Then) with business stakeholders. | Low-level technical invariants. | JUnit `@Nested` BDD-style scenarios or Cucumber only if stakeholders read feature files. |
| **Regression Tests** | Every time a production bug is fixed-write a failing test reproducing the bug first. | Speculative tests for impossible states. | Add a targeted `*Test` or `*IT` case before fixing the bug. |
| **Smoke Tests** | Verifying the Spring application context boots, DB connects, and `/actuator/health` responds after deployment/config changes. | Running on every unit-test cycle (`mvn test`). | Single `ApplicationContextIT` (`@SpringBootTest`) or `curl /actuator/health` in CI/CD. |
| **Property-Based Tests** | Algorithms, money rounding, pricing rules, parsers, or invariants that must hold across *all* inputs (`a + b == b + a`). | Standard CRUD or workflow orchestration. | **jqwik** (`@Property`, `@ForAll`) running on JUnit Platform. |
| **Fuzz Tests** | Untrusted external parsers (CSV, JSON, regex, file uploads, binary protocols) exposed to arbitrary input. | Internal DTOs already constrained by Bean Validation. | **Jazzer** (OSS-Fuzz for JVM) or jqwik arbitrary generators. |
| **Mutation Tests** | Critical domain/pricing/security logic where high line coverage might still hide weak assertions. | Controllers, DTOs, JPA entities, or configuration classes. | **PITest** (`pitest-maven`) targeted at `domain.*` and `application.*` packages. |
| **Coverage Tests** | Detecting untested branches in critical modules during CI audits. | Chasing arbitrary 100% coverage on boilerplate/records. | **JaCoCo** (`jacoco-maven-plugin`) on `mvn verify`, excluding DTOs/config. |
| **Static Analysis** | Catching nullability bugs, resource leaks, and architectural dependency violations automatically. | Duplicating compiler checks. | **ArchUnit** (enforce `domain` never imports `spring`/`jpa`/`infrastructure`), **SpotBugs** / **Error Prone** / **NullAway**. |
| **Lint Tests** | Enforcing consistent formatting and import hygiene across a team. | Manual style nitpicking in PR reviews. | **Spotless** (`spotless-maven-plugin`) or **Checkstyle** in `mvn verify`. |
| **Formal Verification** | Distributed consensus, financial ledgers, or complex state machines where race conditions/deadlocks are catastrophic. | Standard Spring Boot web APIs and CRUD. | **TLA+** / Alloy for protocol specs; Java Modeling Language (**JML**) only for safety-critical cores. |
| **Benchmark Tests** | Optimizing hot-path CPU/memory code (serialization, crypto, heavy collections) with microsecond budgets. | Database/network-bound endpoints. | **JMH** (Java Microbenchmark Harness) in a separate benchmark module. |
| **Performance Tests** | Validating throughput (RPS), p95/p99 latency, connection pools, and virtual threads under realistic load before release. | Local unit-test runs. | **k6**, **Gatling**, or **JMeter** against a staging environment. |
| **Threat Modeling** | Before implementing auth, payments, multi-tenancy, or external webhooks (STRIDE at trust boundaries). | Pure internal value-object refactors. | Lightweight STRIDE checklist per trust boundary (authn, authz, injection, PII logging). |
| **Penetration Tests** | Pre-production security validation for auth bypass (IDOR/BOLA), injection, CORS, and JWT/session flaws. | Every commit. | **OWASP ZAP** / Burp Suite + automated `@WebMvcTest` / `*IT` negative authorization tests (`401`/`403`). |
| **Usability Tests** | Evaluating real user task completion and friction in a UI. | **N/A for pure backend APIs** (only applies if the repo has a frontend). | Moderated user sessions / task-completion metrics on the frontend app. |
| **UI/UX Tests** | Visual layout, accessibility (WCAG), and browser interaction flows. | **N/A for pure backend APIs** (only applies if the repo has a frontend). | Playwright / Cypress / Storybook in the frontend repository. |

## 3. Execution Commands & Anti-Patterns

```bash
mvn test                                              # Fast unit tests (*Test.java)
mvn -Dtest=OrderTest#shouldCancelOrderWhenPending test # Single test method
mvn verify                                            # Full verification (*IT.java, Failsafe, JaCoCo/ArchUnit)
```

| Anti-Pattern | Problem | Fix |
| :--- | :--- | :--- |
| **`@SpringBootTest` on unit tests** | Turns 5 ms tests into 15 s suites and requires DB/Docker. | Plain JUnit for `domain/`, Mockito/fakes for `application/`, slices for boundaries. |
| **Mocking VOs or Aggregates** | Bypasses invariants and couples tests to internal calls. | Construct real domain objects. |
| **Mocking `JpaRepository` as persistence test** | Tests mock setup instead of SQL, mappings, and constraints. | Use `@DataJpaTest` + Testcontainers (`*IT.java`). |
| **Testing for `0L`/`""` in new code** | Encourages sentinel anti-patterns (only test when wrapping legacy ACLs). | Return `Optional` or `Result<T, ApplicationError>`. |

## 4. AI-Generated Test Guardrails (Non-Negotiable)

> **Core rule**: A test is **not** valid simply because it passes. It must verify expected contract/domain behavior, fail on a real defect, and remain independent and reproducible.

Never allow these AI testing anti-patterns:

1. **No Overmocking or Mocked Integration**: Never mock Value Objects/Aggregates, and never claim SQL/constraints are tested by mocking `JpaRepository`.
2. **No Tautological / Self-Fulfilling Tests**: Derive expectations from business rules and API contracts-never copy buggy code behavior into the test (e.g. asserting `200 OK` when the contract requires `403 Forbidden`).
3. **No Assert-Nothing / Coverage Gaming**: Never use `assertDoesNotThrow` without asserting resulting state, never swallow exceptions, and never duplicate happy-path tests just to inflate JaCoCo %. Prefer selective PITest on critical domain rules over chasing 100% line coverage.
4. **No Cheating to Turn Red Tests Green**: Never delete/weaken failing assertions, flip expected values to match a bug, add `@Disabled` to hide failures, or replace `@DataJpaTest`/`@WebMvcTest` with mocks to avoid fixing a real bug.
5. **No Hardcoded Real Secrets**: Never place real passwords, tokens, or API keys in test fixtures.
6. **Negative, Boundary & Authz Coverage**: Always test invalid inputs (`400`), unauthorized/forbidden access (`401`/`403`), boundary values (`min - 1`, `min`, `max`, `max + 1`), and `verify(repo, never()).save(...)` on failures.
7. **Independent Verification**: Never generate tests, tweak them until green, and self-certify without independent review against the actual requirements.
