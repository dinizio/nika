# Components and Routing

## Location

Place feature UI components in `crates/app/src/<feature>/components.rs` (or `crates/app/src/<feature>/components/*.rs` when split).
Keep shared route definitions in `crates/app/src/routes.rs` (or `app.rs`) using `#[derive(Routable)]`, pointing directly to feature page components.

## Core Rules

1. **Single RSX model**: Write one RSX component tree shared across web (WASM), desktop, and mobile targets.
2. **Reactive state & async**:
   - Use `use_signal` for local UI state.
   - Use `use_resource` for reactive async reads tied to signals/params.
   - Use `use_action` or `spawn` inside event handlers (`onclick`, `onsubmit`) for mutations calling `#[server]` functions.
3. **Dioxus Router**: Define routes with `#[derive(Routable)]` and `#[route("/...")]` variants, using `Link` and `use_navigator()` for type-safe navigation.
4. **Isolate platform differences**: Gate target-specific APIs (browser storage, desktop file dialogs, mobile haptics) behind `#[cfg(feature = "web")]`, `#[cfg(feature = "desktop")]`, and `#[cfg(feature = "mobile")]` in small helper functions rather than duplicating whole components.
5. **Fast iteration with Subsecond / hot-patching**: Run `dx serve --hot-patch` during development so RSX layout and Rust handler edits patch live without losing app state. Keep component functions small and pure to maximize hot-patchability.

## Example: RSX Component Calling a Server Function

```rust
// crates/app/src/orders/components.rs
use dioxus::prelude::*;
use super::model::OrderId;
use super::server::get_order;

#[component]
pub fn OrderDetailPage(id: String) -> Element {
    let mut refresh_tick = use_signal(|| 0u32);

    let order_res = use_resource(move || {
        let id = id.clone();
        let _tick = refresh_tick();
        async move {
            let parsed = id.parse::<OrderId>().map_err(|_| "invalid order id".to_string())?;
            get_order(parsed).await.map_err(|e| e.to_string())
        }
    });

    rsx! {
        section { class: "order-detail",
            header {
                h1 { "Order Details" }
                button {
                    onclick: move |_| refresh_tick += 1,
                    "Refresh"
                }
            }
            match &*order_res.read() {
                None => rsx! { p { "Loading order..." } },
                Some(Err(err)) => rsx! { p { class: "error", "{err}" } },
                Some(Ok(order)) => rsx! {
                    div {
                        p { "Status: {order.status}" }
                        p { "Total: ${order.total_cents / 100}" }
                    }
                },
            }
        }
    }
}
```

## Example: Router and Platform Isolation

```rust
// crates/app/src/routes.rs
use dioxus::prelude::*;
use crate::orders::components::OrderDetailPage;

#[derive(Clone, Debug, PartialEq, Routable)]
pub enum Route {
    #[route("/orders/:id")]
    OrderDetailPage { id: String },
}

// Isolate platform-specific behavior in small helpers
#[allow(dead_code)]
pub fn copy_to_clipboard(text: &str) {
    #[cfg(feature = "web")]
    {
        let _ = text; // Call web-sys navigator.clipboard here
    }
    #[cfg(feature = "desktop")]
    {
        let _ = text; // Call desktop clipboard crate here
    }
    #[cfg(feature = "mobile")]
    {
        let _ = text; // Call mobile clipboard bridge here
    }
}
```

## Checklist

- [ ] Components live in `crates/app/src/<feature>/components.rs` (or `components/*.rs`).
- [ ] RSX components are shared across web, desktop, and mobile without duplicating markup per target.
- [ ] Local state uses `use_signal`; async reads use `use_resource`; mutations use `use_action` or `spawn` in handlers.
- [ ] Routes are typed with `#[derive(Routable)]` and navigated via `Link` / `use_navigator()`.
- [ ] Platform-specific code is isolated in small `#[cfg(feature = "web" | "desktop" | "mobile")]` helpers.
- [ ] Dev loop verified with `dx serve --hot-patch` (Subsecond) for rapid RSX and logic iteration.
