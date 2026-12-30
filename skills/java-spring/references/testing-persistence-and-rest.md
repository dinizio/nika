# Persistence, REST Slice & CI Build Testing

**When to use**: Testing JPA persistence adapters/queries (`infrastructure/persistence/jpa/`), REST controllers/validation/security/error mapping (`interfaces/rest/`), Testcontainers setup, and Maven/Gradle unit vs integration separation.

## 1. Persistence Adapter Integration Tests (`*IT.java`)

Mocking `JpaRepository` or `EntityManager` proves nothing about SQL syntax, entity-to-domain mapping, database constraints (`UNIQUE`, `CHECK`, `FOREIGN KEY`), cascades, or naming strategies. Test persistence adapters using `@DataJpaTest` against a real database via Testcontainers `@ServiceConnection` (or DB-mode H2 when Docker is unavailable).

```java
@Tag("integration")
@DataJpaTest
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({JpaOrderRepositoryAdapter.class, OrderJpaAssembler.class})
class JpaOrderRepositoryAdapterIT {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES =
        new PostgreSQLContainer<>("postgres:17-alpine");

    @Autowired
    private JpaOrderRepositoryAdapter repositoryAdapter;

    @Test
    void shouldRoundTripOrderAggregateWithLineItems() {
        var orderId = OrderId.generate();
        var item = new OrderLineItem(ProductId.generate(), new Quantity(2), Money.usd("25.00"));
        var order = Order.place(
            orderId,
            CustomerId.generate(),
            List.of(item),
            Instant.parse("2026-03-15T10:00:00Z")
        );

        repositoryAdapter.save(order);
        var loaded = repositoryAdapter.findById(orderId);

        assertThat(loaded).isPresent();
        assertThat(loaded.get().id()).isEqualTo(orderId);
        assertThat(loaded.get().totalAmount()).isEqualTo(Money.usd("50.00"));
        assertThat(loaded.get().items()).hasSize(1);
    }
}
```

### Persistence Testing Rules
- **Do not re-test Spring Data builtins** (`findAll`, basic `deleteById`) unless wrapped in a domain adapter with custom mapping.
- **Test aggregate reconstitution**: Persist a rich aggregate, flush/clear (`TestEntityManager#flush()` + `#clear()`), reload it, and assert child collections and value objects are faithfully reconstructed.
- **Test DB constraint translation**: Verify unique violations (`DataIntegrityViolationException`) or optimistic locking (`ObjectOptimisticLockingFailureException`) when the adapter translates them.
- **Singleton Container Pattern**: For multi-class suites, share one `static` container in an abstract base class (`AbstractPostgresIT` / `AbstractMysqlIT`) with `@ServiceConnection`.

## 2. Inbound REST Controller Slice Tests (`interfaces/rest/`)

Use `@WebMvcTest` to test HTTP routing, request validation (`@Valid`), status codes (`201 Created` + `Location`, `200`, `400`, `401`, `403`, `404`, `409`, `422`), RFC 9457 `application/problem+json` error mapping, and security rules-without starting the database or full application context.

*(Spring Boot 3.4+ / 4.x: use `@MockitoBean` and `MockMvc` or `MockMvcTester`. Spring Boot 3.0–3.3: use `@MockBean`.)*

```java
@WebMvcTest(controllers = OrderController.class)
class OrderControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PlaceOrderUseCase placeOrderUseCase;

    @Test
    @WithMockUser(roles = "CUSTOMER")
    void shouldReturn201WithLocationHeaderWhenOrderRequestIsValid() throws Exception {
        var orderUuid = UUID.randomUUID();
        when(placeOrderUseCase.handle(any())).thenReturn(new OrderId(orderUuid));

        mockMvc.perform(post("/v1/orders")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerId": "0195b3a0-0000-7000-8000-000000000001",
                      "items": [
                        { "productId": "0195b3a0-0000-7000-8000-000000000099", "quantity": 2 }
                      ]
                    }
                    """))
            .andExpect(status().isCreated())
            .andExpect(header().string("Location", "/v1/orders/" + orderUuid))
            .andExpect(jsonPath("$.id").value(orderUuid.toString()));
    }

    @Test
    @WithMockUser(roles = "CUSTOMER")
    void shouldReturn400ProblemDetailsWhenPayloadIsInvalid() throws Exception {
        mockMvc.perform(post("/v1/orders")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    { "customerId": null, "items": [] }
                    """))
            .andExpect(status().isBadRequest())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        verify(placeOrderUseCase, never()).handle(any());
    }

    @Test
    @WithMockUser(roles = "CUSTOMER")
    void shouldReturn422ProblemDetailsWhenDomainRuleFails() throws Exception {
        when(placeOrderUseCase.handle(any()))
            .thenThrow(new ProductUnavailableException("Product is discontinued"));

        mockMvc.perform(post("/v1/orders")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {
                      "customerId": "0195b3a0-0000-7000-8000-000000000001",
                      "items": [
                        { "productId": "0195b3a0-0000-7000-8000-000000000099", "quantity": 1 }
                      ]
                    }
                    """))
            .andExpect(status().isUnprocessableEntity())
            .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
            .andExpect(jsonPath("$.title").exists())
            .andExpect(jsonPath("$.status").value(422));
    }
}
```

- **Skip redundant assembler unit tests**: 1-to-1 static `*FromResourceAssembler` / `*FromEntityAssembler` classes are already exercised by `@WebMvcTest`; only unit-test an assembler if it contains non-trivial conditional mapping.

## 3. Build Separation: Unit (`*Test`) vs Integration (`*IT`)

Keep `mvn test` fast (milliseconds, zero DB/Docker) by separating integration tests (`*IT.java` or `@Tag("integration")`) into `mvn verify`:

```xml
<build>
    <plugins>
        <!-- Fast unit tests (*Test.java) -->
        <plugin>
            <groupId>org.apache.maven.plugins</groupId>
            <artifactId>maven-surefire-plugin</artifactId>
            <version>3.5.2</version>
            <configuration>
                <excludedGroups>integration</excludedGroups>
            </configuration>
        </plugin>

        <!-- Integration tests (*IT.java / @Tag("integration")) -->
        <plugin>
            <groupId>org.apache.maven.plugins</groupId>
            <artifactId>maven-failsafe-plugin</artifactId>
            <version>3.5.2</version>
            <executions>
                <execution>
                    <goals>
                        <goal>integration-test</goal>
                        <goal>verify</goal>
                    </goals>
                </execution>
            </executions>
        </plugin>
    </plugins>
</build>
```

For Gradle (`build.gradle.kts`), configure `tasks.test { useJUnitPlatform { excludeTags("integration") } }` and a separate `integrationTest` task with `includeTags("integration")`.
