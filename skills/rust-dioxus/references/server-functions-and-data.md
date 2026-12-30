# Server Functions and Data Access

## Location

Place server endpoints in `crates/app/src/<feature>/server.rs` (or `crates/app/src/<feature>/server/*.rs` when a feature grows).
Place server-only persistence or external client helpers in `crates/app/src/<feature>/data.rs` (gated behind `#[cfg(feature = "server")]`).

## Core Rules

1. **Type-safe endpoints**: Use `#[server]` (or `#[get]` / `#[post]` in Dioxus fullstack) for Axum-backed RPC endpoints shared with client components.
2. **Gate server-only code**: Guard `sqlx`, DB pools, secrets, `reqwest` server clients, and `axum` extractors with `#[cfg(feature = "server")]` so WASM/desktop/mobile client builds never compile server dependencies.
3. **Trust boundary on the server**: Always validate inputs, authenticate the session, and authorize permissions inside the server function. Never trust client-supplied user IDs or roles.
4. **Explicit typed errors**: Return `Result<T, ServerFnError>` or a `#[derive(Serialize, Deserialize)]` domain error mapped cleanly to `ServerFnError`. Never leak raw SQL or internal stack traces to the client.

## Example 1: With Database (`sqlx`)

Keep `sqlx` queries inside a `#[cfg(feature = "server")]` helper (in `data.rs` or a `#[cfg(feature = "server")] mod data` block) and call it from the `#[server]` function.

```rust
// crates/app/src/orders/data.rs (included with #[cfg(feature = "server")] in mod.rs)
use sqlx::PgPool;
use super::model::{Order, OrderId};

pub async fn fetch_order_for_user(
    pool: &PgPool,
    user_id: &str,
    order_id: OrderId,
) -> Result<Option<Order>, sqlx::Error> {
    sqlx::query_as!(
        Order,
        r#"
        SELECT id, total_cents, status
        FROM orders
        WHERE id = $1 AND user_id = $2
        "#,
        order_id.0,
        user_id,
    )
    .fetch_optional(pool)
    .await
}
```

```rust
// crates/app/src/orders/server.rs
use dioxus::prelude::*;
use super::model::{Order, OrderId};

#[cfg(feature = "server")]
use super::data;

#[server]
pub async fn get_order(order_id: OrderId) -> Result<Order, ServerFnError> {
    if order_id.0.is_nil() {
        return Err(ServerFnError::new("invalid order id"));
    }

    #[cfg(feature = "server")]
    {
        use axum::Extension;
        use sqlx::PgPool;

        // Extract server-side state and verified session
        let Extension(pool): Extension<PgPool> = extract().await?;
        let user_id = crate::auth::server::require_user_id().await?;

        let order = data::fetch_order_for_user(&pool, &user_id, order_id)
            .await
            .map_err(|_| ServerFnError::new("failed to load order"))?
            .ok_or_else(|| ServerFnError::new("order not found"))?;

        Ok(order)
    }
}
```

## Example 2: Without Database (External API or Stateless Computation)

When a feature has no database, keep external HTTP calls (`reqwest`) or secret-bearing logic inside `#[cfg(feature = "server")]`, or perform stateless validation/computation directly.

```rust
// crates/app/src/weather/server.rs
use dioxus::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Forecast {
    pub city: String,
    pub temp_c: f32,
}

#[server]
pub async fn get_forecast(city: String) -> Result<Forecast, ServerFnError> {
    let trimmed = city.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err(ServerFnError::new("city must be 1..=64 characters"));
    }

    #[cfg(feature = "server")]
    {
        let api_key = std::env::var("WEATHER_API_KEY")
            .map_err(|_| ServerFnError::new("weather service unavailable"))?;

        let client = reqwest::Client::new();
        let resp: serde_json::Value = client
            .get("https://api.example.com/forecast")
            .query(&[("city", trimmed)])
            .bearer_auth(api_key)
            .send()
            .await
            .map_err(|_| ServerFnError::new("upstream request failed"))?
            .error_for_status()
            .map_err(|_| ServerFnError::new("upstream returned error"))?
            .json()
            .await
            .map_err(|_| ServerFnError::new("invalid upstream payload"))?;

        let temp_c = resp["temp_c"].as_f64().unwrap_or_default() as f32;
        Ok(Forecast {
            city: trimmed.to_string(),
            temp_c,
        })
    }
}
```

## Checklist

- [ ] Server functions live in `crates/app/src/<feature>/server.rs` (or `server/*.rs`).
- [ ] All server-only crates (`sqlx`, `axum`, `reqwest`, DB pools, env secrets) are behind `#[cfg(feature = "server")]`.
- [ ] Inputs are validated on the server before querying DB or calling upstream APIs.
- [ ] Authentication and ownership/permission checks run on the server using server-verified identity.
- [ ] Errors are explicit and safe for clients (no raw DB errors or secrets in `ServerFnError` messages).
- [ ] Client build (`--features web` / `desktop` / `mobile`) compiles cleanly without `server` feature enabled.
