# Application, ACL & Test Doubles Testing

**When to use**: Testing command/query handlers (`application/` or `application/internal/{command,query}services/`), sealed `Result<T, ApplicationError>` flows, consumer ACL adapters (`infrastructure/acl/` or `application/internal/outboundservices/acl/`), and choosing test doubles/fixtures.

## 1. Command & Query Records

Commands and queries are immutable Java `record` types. When they include compact-constructor guard clauses (non-null fields, pagination bounds), test those guards directly; skip testing trivial records with no validation logic.

```java
class PlaceOrderCommandTest {

    @Test
    void shouldRejectNullCustomerId() {
        assertThatThrownBy(() -> new PlaceOrderCommand(null, List.of(
                new PlaceOrderCommand.LineItemInput(UUID.randomUUID(), 1)
        )))
            .isInstanceOf(NullPointerException.class);
    }

    @Test
    void shouldRejectEmptyItems() {
        assertThatThrownBy(() -> new PlaceOrderCommand(UUID.randomUUID(), List.of()))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("items must not be empty");
    }
}
```

## 2. Command Use-Case Handlers & `Result<T, E>`

Command handlers coordinate domain objects, repository ports (`domain/repositories/`), and outbound ports. Test them using real domain objects and either lightweight in-memory fakes or `@ExtendWith(MockitoExtension.class)` (which enforces **strict stubbing** by default).

Always verify:
1. Happy-path state persistence and `Result.Success` / returned value / event publication.
2. Rejection when preconditions fail (`Result.Failure` or domain exception).
3. **Zero side effects on failure** (`verify(repository, never()).save(any())`).

```java
@ExtendWith(MockitoExtension.class)
class PlaceOrderUseCaseTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private ProductCatalogPort productCatalogPort;

    private final Clock fixedClock = Clock.fixed(Instant.parse("2026-03-15T10:00:00Z"), ZoneOffset.UTC);
    private PlaceOrderUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new PlaceOrderUseCase(orderRepository, productCatalogPort, fixedClock);
    }

    @Test
    void shouldPlaceAndSaveOrderWhenProductIsActiveAndPriced() {
        var customerUuid = UUID.randomUUID();
        var productUuid = UUID.randomUUID();
        var productId = new ProductId(productUuid);
        when(productCatalogPort.findActivePrice(productId))
            .thenReturn(Optional.of(Money.usd("40.00")));

        var command = new PlaceOrderCommand(
            customerUuid,
            List.of(new PlaceOrderCommand.LineItemInput(productUuid, 3))
        );

        OrderId orderId = useCase.handle(command);

        var captor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(captor.capture());
        Order saved = captor.getValue();
        assertThat(saved.id()).isEqualTo(orderId);
        assertThat(saved.totalAmount()).isEqualTo(Money.usd("120.00"));
    }

    @Test
    void shouldThrowAndNeverSaveWhenProductDoesNotExist() {
        var productUuid = UUID.randomUUID();
        when(productCatalogPort.findActivePrice(new ProductId(productUuid)))
            .thenReturn(Optional.empty());

        var command = new PlaceOrderCommand(
            UUID.randomUUID(),
            List.of(new PlaceOrderCommand.LineItemInput(productUuid, 1))
        );

        assertThatThrownBy(() -> useCase.handle(command))
            .isInstanceOf(ProductUnavailableException.class);

        verify(orderRepository, never()).save(any());
    }
}
```

For services returning `Result<T, ApplicationError>`, assert `assertThat(result).isInstanceOf(Result.Failure.class)` (or pattern-match `switch (result)`) alongside `verify(repo, never()).save(any())`.

## 3. Query Handlers

Query handlers retrieve read projections or `Optional` results without mutating state:
- Verify found (`Optional.of(...)`) and absent (`Optional.empty()`) cases.
- Verify paginated or filtered results.
- Ensure no write methods (`save`, `delete`) are invoked.

## 4. Consumer ACL Adapters (`infrastructure/acl/` or `outboundservices/acl/`)

When a context consumes another context's API, test the adapter's translation into local domain types (including translating legacy `0L`/`""` sentinels at the boundary into `Optional.empty()`).

```java
@ExtendWith(MockitoExtension.class)
class CatalogAclAdapterTest {

    @Mock
    private CatalogPublicApi catalogPublicApi;

    @InjectMocks
    private CatalogAclAdapter aclAdapter;

    @Test
    void shouldTranslateActiveCatalogProductToDomainMoney() {
        UUID id = UUID.randomUUID();
        when(catalogPublicApi.findProductPricing(id))
            .thenReturn(Optional.of(new ProductPricingDto(id, new BigDecimal("49.99"), "USD", true)));

        Optional<Money> result = aclAdapter.findActivePrice(new ProductId(id));

        assertThat(result).contains(Money.usd("49.99"));
    }

    @Test
    void shouldReturnEmptyWhenCatalogProductIsInactiveOrMissing() {
        UUID id = UUID.randomUUID();
        when(catalogPublicApi.findProductPricing(id))
            .thenReturn(Optional.of(new ProductPricingDto(id, new BigDecimal("49.99"), "USD", false)));

        assertThat(aclAdapter.findActivePrice(new ProductId(id))).isEmpty();
    }
}
```

## 5. Choosing Test Doubles & Deterministic Fixtures

| Double | Purpose | When to Use |
| :--- | :--- | :--- |
| **Dummy** | Unused placeholder argument | Satisfying a signature when the collaborator is irrelevant to the test. |
| **Stub** | Returns canned answers (`when(...).thenReturn(...)`) | Feeding controlled read inputs (clock, pricing lookup, external status) into the SUT. |
| **Fake** | Working in-memory implementation (`InMemoryOrderRepository`) | Fast, state-based testing of use-case handlers without Mockito boilerplate. |
| **Spy** | Wraps a real object | Rarely needed; avoid spying on the SUT to stub its own methods. |
| **Mock** | Verifies outbound calls (`verify(gateway).charge(...)`) | Proving a contractually required side effect at an architectural boundary. |

- **Never mock Value Objects, Entities, Aggregates, Records, or DTOs.**
- **Never mock types you do not own** (`HttpClient`, `JdbcTemplate`, `EntityManager`) directly in application tests-wrap them behind a narrow port and test the adapter with `@DataJpaTest` / `WireMock`.
- **Fixture Factories**: Hide 20-line object construction blocks behind deterministic helper methods (`OrderFixtures.pendingOrderWithTotal("75.00")`) with fixed UUIDs/instants.
