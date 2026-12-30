# Architecture and Scaling

## Single Crate vs Cargo Workspace

Start with a single crate when building a standard web fullstack app or a small desktop/mobile app with uniform dependencies.

Move to a Cargo workspace when:
- Desktop or mobile targets need platform-specific dependencies (system tray, biometrics, native file dialogs) that must not pollute the web or server build.
- You want separate thin binary crates (`crates/web`, `crates/desktop`, `crates/mobile`) that import `crates/app`.

```text
-- Single crate --
Cargo.toml
Dioxus.toml
src/
|-- main.rs
|-- shared/
+-- <feature>/

-- Cargo workspace --
Cargo.toml                  -- [workspace] members = ["crates/*"]
Dioxus.toml
crates/
|-- app/                    -- all features, routes, components, server functions
|-- web/                    -- thin WASM entry calling app::App
|-- desktop/                -- thin desktop entry calling app::App + window config
+-- mobile/                 -- thin mobile entry calling app::App + native hooks
```

In a workspace, keep all feature logic inside `crates/app/src/<feature>/`. Platform crates should stay thin (entry point, platform window/plugin setup, and calling the root `App` component).

## Dioxus.toml

Configure `Dioxus.toml` at the repository root (or per launcher crate if needed) so `dx serve` and `dx build` resolve assets and application metadata consistently:

```toml
[application]
name = "my-app"
asset_dir = "assets"

[web.app]
title = "My App"

[web.watcher]
reload_html = true
watch_path = ["crates", "src", "assets"]
```

## Cargo `[features]` Block

Define mutually compatible target flags with `default = []` so `dx` and `cargo` only compile the requested target:

```toml
[features]
default = []
web = ["dioxus/web"]
desktop = ["dioxus/desktop"]
mobile = ["dioxus/mobile"]
server = ["dioxus/server", "dep:sqlx", "dep:tokio"]
fullstack = ["dioxus/fullstack"]
```

Rules for dependencies:
- Use `cargo add` without version pins so Cargo resolves the latest stable compatible releases:
  - `cargo add dioxus --features fullstack`
  - `cargo add serde --features derive`
  - `cargo add sqlx --optional --features runtime-tokio,postgres`
  - `cargo add tokio --optional --features full`
- Mark server-only crates as `optional = true` and enable them only under `server = [...]`.
- Wrap server-only imports, DB pools, and helpers in `#[cfg(feature = "server")]`.
- Client builds (`--features web`, `--features desktop`, `--features mobile`) must compile cleanly with zero server-only crates in their dependency graph.

## No-DB vs With-DB Setups

### No-DB Setup

Use when the app wraps external HTTP APIs, runs stateless tools, or stores state client-side.

- Feature folder: `mod.rs`, `components.rs`, `server.rs`, `tests.rs`.
- `server.rs` contains `#[server]` functions that validate input, check auth, and call external services or in-memory state.
- `Cargo.toml` omits `sqlx` and database drivers.

### With-DB Setup

Use when the app owns persistent relational data.

- Feature folder adds `data.rs` (gated with `#[cfg(feature = "server")]` in `mod.rs`).
- `data.rs` holds SQL queries, row mapping, and transaction helpers taking a DB pool or connection.
- `server.rs` handles auth, authorization, input validation, and calls into `data.rs`.
- Keep database migrations in a root `migrations/` directory and run/verify them in server startup and integration tests.

## Naming and File Splitting

Split files when they exceed ~150-200 lines or manage multiple distinct sub-resources.

| File | Responsibility | Split Trigger | Split Layout |
| :--- | :--- | :--- | :--- |
| `mod.rs` | Public exports, feature route enum, server module gating | > 150 lines or > 5 sub-modules | Keep thin; re-export from `types/`, `components/`, and `server/` |
| `types.rs` | Shared `Serialize`/`Deserialize` DTOs, requests, responses, validation | > 150 lines or multiple sub-resources | `types/mod.rs`, `types/<entity>.rs` |
| `components.rs` | RSX views, forms, local signal state | > 200 lines or > 3 distinct views | `components/mod.rs`, `components/list.rs`, `components/form.rs` |
| `server.rs` | `#[server]`, `#[get]`, `#[post]` handlers, auth + validation | > 200 lines or > 4 endpoints | `server/mod.rs`, `server/queries.rs`, `server/mutations.rs` |
| `data.rs` | `#[cfg(feature = "server")]` DB queries and persistence models | > 200 lines or multiple tables | `data/mod.rs`, `data/repo.rs`, `data/models.rs` |
| `tests.rs` | Unit, component, and server integration tests | > 200 lines or mixed test types | `tests/mod.rs`, `tests/unit_test.rs`, `tests/server_test.rs` |

## Checklist

- [ ] Features live in `<feature>/` folders (`auth/`, `dashboard/`, `settings/`), not global `components/` or `handlers/` layers.
- [ ] `Cargo.toml` sets `default = []` and defines `web`, `desktop`, `mobile`, `server`, `fullstack` flags.
- [ ] All server-only crates (`sqlx`, DB drivers, secret managers) are `optional = true` and enabled only by `server`.
- [ ] Every server-only module (`data.rs`, DB pool setup) is gated with `#[cfg(feature = "server")]`.
- [ ] Client targets compile independently (`cargo check --features web`, `cargo check --features desktop`).
- [ ] Server target compiles independently (`cargo check --features server`).
- [ ] Files over ~150-200 lines are split into `components/`, `server/`, or `data/` sub-modules.
- [ ] No pinned dependency versions in instructions or `cargo add` commands.
