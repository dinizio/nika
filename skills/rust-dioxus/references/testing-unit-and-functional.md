# Unit, Functional, Component, and Property Testing

Detailed patterns for Rust + Dioxus tests in `crates/app/src/<feature>/tests.rs` and `crates/app/tests/`.

## 1. Unit Tests

Use `#[test]` for pure domain logic, validation, state transitions, and server helpers. Run with `cargo test` or `cargo nextest run`.

- Keep unit tests synchronous and free of network, filesystem, or database I/O.
- Test both valid inputs and boundary/invalid cases.

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apply_discount_rejects_percent_over_100() {
        let err = apply_discount_cents(1_000, 101).unwrap_err();
        assert_eq!(err, PricingError::InvalidDiscountPercent);
    }

    #[test]
    fn apply_discount_calculates_exact_cents() {
        assert_eq!(apply_discount_cents(1_000, 25).unwrap(), 750);
    }
}
```

## 2. Functional / Integration Tests

Use `#[tokio::test]` to test Dioxus server functions or Axum handlers end-to-end against real infrastructure.

- **Database**: Always use a real test database (`#[sqlx::test]` or rollback transactions). Never mock SQLx pools, queries, or ORM repositories in persistence tests -- mocked DBs hide SQL syntax errors, constraint violations, and migration drift.
- **External HTTP**: Use `wiremock` or `httpmock` (or a trait fake) only for third-party HTTP APIs (Stripe, OAuth providers, webhooks).
- **Mandatory negative tests**: Every endpoint or server function must test unauthorized callers (`401`/`403`), invalid payloads (`400`/`422`), and missing resources (`404`).

```rust
#[sqlx::test]
async fn create_order_requires_authenticated_user(pool: sqlx::PgPool) {
    let app = test_router(pool, None).await;
    let resp = app
        .post("/api/orders")
        .json(&serde_json::json!({ "item_id": 1, "qty": 2 }))
        .await;

    assert_eq!(resp.status(), 401);
}

#[sqlx::test]
async fn create_order_persists_valid_request(pool: sqlx::PgPool) {
    let user = seed_user(&pool).await;
    let app = test_router(pool.clone(), Some(user.id)).await;

    let resp = app
        .post("/api/orders")
        .json(&serde_json::json!({ "item_id": 1, "qty": 2 }))
        .await;

    assert_eq!(resp.status(), 201);
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM orders WHERE user_id = $1")
        .bind(user.id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(count, 1);
}
```

## 3. Component Tests

Test Dioxus components by rendering real states with `dioxus-ssr` or driving `VirtualDom` with `NoOpMutations` and `pretty_assertions`.

- Assert meaningful DOM content, attributes, error banners, and state transitions.
- Avoid huge blind HTML snapshots -- small markup tweaks break them and encourage mindless snapshot updates.

```rust
#[test]
fn status_badge_renders_error_state() {
    let mut dom = VirtualDom::new_with_props(
        StatusBadge,
        StatusBadgeProps {
            state: LoadState::Failed("Network timeout".into()),
        },
    );
    dom.rebuild(&mut dioxus_core::NoOpMutations);

    let html = dioxus_ssr::render(&dom);
    assert!(html.contains("role=\"alert\""));
    assert!(html.contains("Network timeout"));
}
```

## 4. Fuzz Tests

Use `cargo-fuzz` (`libfuzzer-sys`) for untrusted input parsers, custom deserializers, URL/query decoders, and critical endpoints.

```rust
#![no_main]
use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    if let Ok(s) = std::str::from_utf8(data) {
        let _ = my_app::invoice::parse_coupon_code(s);
    }
});
```

## 5. Property-Based Tests

Use `proptest` for serialization round-trips, pricing/math invariants, and domain rules where single examples miss edge cases.

```rust
use proptest::prelude::*;

proptest! {
    #[test]
    fn order_dto_round_trips_json(qty in 1u32..10_000, cents in 0u64..1_000_000) {
        let dto = OrderItemDto { qty, unit_cents: cents };
        let json = serde_json::to_string(&dto).unwrap();
        let decoded: OrderItemDto = serde_json::from_str(&json).unwrap();
        prop_assert_eq!(decoded, dto);
    }

    #[test]
    fn discount_never_exceeds_original_price(price in 0u64..1_000_000, pct in 0u8..=100) {
        let discounted = apply_discount_cents(price, pct).unwrap();
        prop_assert!(discounted <= price);
    }
}
```

## 6. Contract Tests

Validate that client DTOs and server function request/response payloads stay compatible across refactors using `serde` round-trip tests and wire-format assertions.

- Pin expected JSON field names and enum tag formats (`#[serde(rename_all = "snake_case")]`) in tests so accidental renames fail immediately.

```rust
#[test]
fn login_response_matches_wire_contract() {
    let payload = LoginResponse {
        user_id: 42,
        role: Role::Member,
    };
    let json: serde_json::Value = serde_json::to_value(&payload).unwrap();
    assert_eq!(json["user_id"], 42);
    assert_eq!(json["role"], "member");
}
```

## 7. Mutation Tests

Run `cargo-mutants` periodically on critical domain and auth modules:

```bash
cargo mutants --package app --file crates/app/src/billing/model.rs
```

**Why 95% line coverage is not enough**: Line coverage only proves a line executed, not that any assertion checked its result. A test that calls `calculate_total()` without checking tax or rounding still yields 100% line coverage. `cargo-mutants` flips operators (`+` -> `-`, `>` -> `>=`, early returns) and exposes weak or missing assertions when mutants survive.

## Checklist

- [ ] Pure domain logic tested with `#[test]` in `crates/app/src/<feature>/tests.rs`.
- [ ] Server functions and Axum handlers tested with `#[tokio::test]` and `sqlx::test` (no mocked SQL/ORM).
- [ ] External HTTP dependencies isolated with `wiremock` / `httpmock`.
- [ ] Negative tests cover `401`/`403`, invalid input, and `404` paths.
- [ ] Dioxus components tested for real rendered states without giant blind snapshots.
- [ ] `proptest` and `serde` contract tests cover key invariants and wire shapes.
- [ ] `cargo-fuzz` and `cargo-mutants` applied to parsers and critical domain modules.
