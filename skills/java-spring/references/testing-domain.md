# Domain Layer Unit Testing (Java 25+)

**When to use**: Testing `domain/model/valueobjects/`, `domain/model/aggregates/`, `domain/model/events/`, and `domain/services/`. Run as pure, in-memory JUnit tests without Spring, Hibernate, or Mockito.

## 1. Value Objects (`domain/model/valueobjects/`)

Value objects in Java 25+ are immutable `record` types that enforce invariants in their compact constructor. Test valid construction, normalization, equality, null/blank inputs, and boundary conditions.

```java
package com.example.ordering.domain.model.valueobjects;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.util.Currency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MoneyTest {

    private static final Currency USD = Currency.getInstance("USD");

    @Test
    void shouldCreateMoneyWithNormalizedScaleWhenValid() {
        var money = new Money(new BigDecimal("25.5"), USD);

        assertThat(money.amount()).isEqualByComparingTo("25.50");
        assertThat(money.currency()).isEqualTo(USD);
    }

    @Test
    void shouldAddMoneyWhenCurrenciesMatch() {
        var first = Money.usd("10.00");
        var second = Money.usd("15.25");

        assertThat(first.add(second)).isEqualTo(Money.usd("25.25"));
    }

    @Test
    void shouldRejectAdditionWhenCurrenciesDiffer() {
        var usd = Money.usd("10.00");
        var eur = new Money(new BigDecimal("10.00"), Currency.getInstance("EUR"));

        assertThatThrownBy(() -> usd.add(eur))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("Currency mismatch");
    }

    @ParameterizedTest
    @ValueSource(strings = {"-0.01", "-100.00"})
    void shouldRejectNegativeAmounts(String rawAmount) {
        assertThatThrownBy(() -> new Money(new BigDecimal(rawAmount), USD))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("must not be negative");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "invalid-email", "@example.com"})
    void shouldRejectMalformedEmailAddress(String invalidEmail) {
        assertThatThrownBy(() -> new EmailAddress(invalidEmail))
            .isInstanceOf(IllegalArgumentException.class);
    }
}
```

### Enums
Do **not** write tests that merely assert `OrderStatus.values()` on a constant-only enum. Test enums only when they encapsulate transition rules or domain methods (e.g., `status.canTransitionTo(OrderStatus.CANCELLED)`).

## 2. Aggregates, `reconstitute(...)` & Domain Events

Aggregate tests verify business invariants, state transitions, child entity management, `reconstitute(...)` hydration (ensuring persistence rehydration restores state without emitting creation events), and emitted domain events. When an operation is rejected, assert **both** the thrown exception and that the aggregate's state and pending events remain unchanged.

```java
package com.example.ordering.domain.model.aggregates;

import com.example.ordering.domain.model.events.OrderCancelledEvent;
import com.example.ordering.domain.model.events.OrderPlacedEvent;
import com.example.ordering.domain.model.valueobjects.*;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OrderTest {

    private static final CustomerId CUSTOMER_ID = CustomerId.generate();
    private static final ProductId PRODUCT_ID = ProductId.generate();
    private static final Instant NOW = Instant.parse("2026-03-15T10:00:00Z");

    @Test
    void shouldPlaceOrderCalculateTotalAndRegisterEventWhenItemsAreValid() {
        var lineItem = new OrderLineItem(PRODUCT_ID, new Quantity(2), Money.usd("50.00"));

        var order = Order.place(OrderId.generate(), CUSTOMER_ID, List.of(lineItem), NOW);

        assertThat(order.status()).isEqualTo(OrderStatus.PENDING);
        assertThat(order.totalAmount()).isEqualTo(Money.usd("100.00"));
        assertThat(order.pullDomainEvents())
            .singleElement()
            .isInstanceOfSatisfying(OrderPlacedEvent.class, event -> {
                assertThat(event.orderId()).isEqualTo(order.id());
                assertThat(event.totalAmount()).isEqualTo(Money.usd("100.00"));
                assertThat(event.occurredAt()).isEqualTo(NOW);
            });
    }

    @Test
    void shouldRejectOrderPlacementWhenItemListIsEmpty() {
        assertThatThrownBy(() -> Order.place(OrderId.generate(), CUSTOMER_ID, List.of(), NOW))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("at least one item");
    }

    @Nested
    class Cancellation {

        @Test
        void shouldCancelOrderAndEmitEventWhenPending() {
            var order = aPendingOrder();
            order.pullDomainEvents(); // clear creation event

            order.cancel("Customer requested cancellation", NOW);

            assertThat(order.status()).isEqualTo(OrderStatus.CANCELLED);
            assertThat(order.pullDomainEvents())
                .singleElement()
                .isInstanceOf(OrderCancelledEvent.class);
        }

        @Test
        void shouldRejectCancelAndPreserveStateWhenAlreadyShipped() {
            var order = aPendingOrder();
            order.markPaid(NOW);
            order.markShipped("TRACK-123", NOW);
            order.pullDomainEvents();

            assertThatThrownBy(() -> order.cancel("Too late", NOW))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("cannot cancel a shipped order");

            assertThat(order.status()).isEqualTo(OrderStatus.SHIPPED);
            assertThat(order.pullDomainEvents()).isEmpty();
        }
    }

    private static Order aPendingOrder() {
        var item = new OrderLineItem(PRODUCT_ID, new Quantity(1), Money.usd("30.00"));
        return Order.place(OrderId.generate(), CUSTOMER_ID, List.of(item), NOW);
    }
}
```

## 3. Domain Services (`domain/services/`)

A domain service holds stateless business policy across multiple domain objects without touching repositories or I/O. Test it directly as a plain Java object:

```java
class TieredPricingPolicyTest {

    private final TieredPricingPolicy policy = new TieredPricingPolicy();

    @Test
    void shouldApplyTenPercentDiscountWhenCustomerIsGoldAndSubtotalExceedsThreshold() {
        var quote = policy.calculateTotal(CustomerTier.GOLD, Money.usd("200.00"));

        assertThat(quote).isEqualTo(Money.usd("180.00"));
    }
}
```
