---
name: rust-dioxus
description: Implements, structures, reviews, and tests full-stack, cross-platform Rust applications (web, desktop, mobile, server) with Dioxus fullstack - covering idiomatic Rust ownership/Result error handling, Cargo feature flags, type-safe server functions, RSX components, and layered testing. Use whenever building, scaffolding, reviewing, or testing a Rust/Dioxus app or feature. Excludes non-Rust stacks and pure visual/a11y/design-token work (use software-design skills).
---

# Rust & Dioxus Fullstack Engineering and Testing

## Objective

Build, review, and test idiomatic Rust + Dioxus fullstack features using Cargo feature flags, type-safe server functions, and layered tests without forcing foreign framework patterns.

## Activation conditions

- **Use when:** building, scaffolding, reviewing, or testing Rust + Dioxus fullstack web/desktop/mobile/server features, RSX components, Cargo feature flags, or server functions.
- **Do NOT use when:** building JS/TS, Go, Java, or Flutter apps, or doing pure visual/a11y/design-token work (use `software-design` skills).

Baseline stack: Rust (stable), Dioxus fullstack (latest stable, RSX components + Axum-backed server functions), Cargo feature flags (`web`, `desktop`, `mobile`, `server`, `fullstack`).

## Rules

1. Organize by feature (`auth/`, `dashboard/`, `settings/`) rather than technical layers across the whole repo.
2. Use Cargo feature flags (`web`, `desktop`, `mobile`, `server`, `fullstack`) so each target compiles only what it needs.
3. Keep server-only dependencies (`sqlx`, DB pools, secrets) behind `#[cfg(feature = "server")]` or server-only modules; never leak them to client WASM/desktop/mobile targets.
4. Verify authentication, authorization, and input validation inside every `#[server]` / `#[get]` / `#[post]` function.
5. Keep RSX components focused on UI and local/signal state; delegate backend mutations and persistence to server functions.
6. Avoid heavy Clean/Hexagonal boilerplate or microservices; start with a single crate or small Cargo workspace (`crates/app` + optional thin platform launchers).
7. Split growing feature files (`mod.rs`, `components.rs`, `server.rs`, `tests.rs`) into sub-modules (`components/*.rs`, `server/*.rs`, `data.rs`) when a file exceeds ~150-200 lines or handles distinct sub-resources.
8. Co-locate unit/component/integration tests inside the feature (`tests.rs` or `#[cfg(test)] mod tests`); place web E2E specs in `e2e/`.
9. A test is not valid merely because it passes: require real assertions, negative paths (auth, permissions, invalid inputs, error handling), and real DB tests for persistence; never weaken assertions, add `#[ignore]`, hardcode real secrets, or copy bugs into test expectations; require independent review when an agent modifies tests to pass.

## Feature Anatomy

```text
Cargo.toml                  -- workspace root (or single-crate manifest)
Dioxus.toml                 -- Dioxus CLI config (app title, assets, web/desktop/mobile)
assets/                     -- static files, CSS, images
crates/
|-- app/
|   |-- Cargo.toml          -- [features]: default = [], web, desktop, mobile, server, fullstack
|   +-- src/
|       |-- main.rs         -- app entry, router, server launch
|       |-- lib.rs          -- shared routes, top-level feature exports
|       |-- shared/         -- cross-feature UI primitives, error types, auth context
|       +-- <feature>/      -- e.g. auth/, dashboard/, settings/
|           |-- mod.rs      -- public feature exports, route enum/components
|           |-- types.rs    -- shared Serialize/Deserialize DTOs and validation (client + server)
|           |-- data.rs     -- optional #[cfg(feature = "server")] DB queries or external API calls
|           |-- server.rs   -- #[server] / #[get] / #[post] endpoints (split to server/*.rs)
|           |-- components.rs -- RSX views and local signal state (split to components/*.rs)
|           +-- tests.rs    -- unit, component, and server integration tests
|-- web/                    -- optional thin WASM launcher
|-- desktop/                -- optional thin desktop launcher
+-- mobile/                 -- optional thin mobile launcher
e2e/                        -- Playwright / browser E2E specs
```

## Naming Convention

- Files and modules: `snake_case` (`mod.rs`, `types.rs`, `data.rs`, `server.rs`, `components.rs`, `user_profile.rs`).
- Components and types: `PascalCase` (`LoginForm`, `DashboardPage`, `UserSummary`, `*Dto`, `*Request`, `*Response`).
- Data access functions: verb-noun `snake_case` (`find_user_by_id`, `list_invoices`, `insert_project`).
- Server functions: verb-noun `snake_case` (`create_project`, `list_invoices`, `delete_session`) or `*_loader` / `*_action` suffixes (`project_loader`, `update_settings_action`).
- Tests: `tests.rs` or `*_test.rs` with `#[cfg(test)] mod tests` co-located in each feature; E2E specs in `e2e/<feature>.spec.ts`.

## When to Use What

| Decision | Option A | Option B | Choose When |
| :--- | :--- | :--- | :--- |
| Persistence | No DB (in-memory / external API) | With DB (`sqlx` + Postgres/SQLite) | Use No DB for prototypes, proxies, or stateless tools; add `data.rs` + `sqlx` behind `#[cfg(feature = "server")]` when owning relational state. |
| Crate layout | Single crate | Cargo workspace (`crates/app` + thin launchers) | Start with a single crate for web-only or unified fullstack; move to a workspace when desktop/mobile need custom platform setup or separate binaries. |
| Execution | Client-only logic / signals | `#[server]` / `#[get]` / `#[post]` functions | Keep UI state, formatting, and client validation in components; use server functions for DB access, secrets, auth, and mutations. |
| Platform flags | `web` + `server` | `web`, `desktop`, `mobile`, `server`, `fullstack` | Enable only the targets you ship; gate platform-specific crates and server dependencies behind their feature flags. |

## How to Apply

1. Define shared request/response DTOs in `types.rs` (compiled on both client and server).
2. Implement server-only persistence or external HTTP calls in `data.rs` behind `#[cfg(feature = "server")]` (omit `data.rs` if stateless).
3. Expose type-safe `#[server]` / `#[get]` / `#[post]` endpoints in `server.rs` that validate inputs, check auth/permissions, and call `data.rs`.
4. Render UI in `components.rs` using RSX and signals (`use_resource`, `use_action`), calling `server.rs` functions directly.
5. Wire the feature route in `lib.rs` / `main.rs` and verify with co-located `tests.rs` plus `e2e/` specs.

## Build Order

Follow this order -- load each reference only when you reach that step; don't front-load all of them.

| Step | Topic | Reference |
| :--- | :--- | :--- |
| 1 | Architecture, workspace, and feature flags | [references/architecture-and-scaling.md](references/architecture-and-scaling.md) |
| 2 | Shared DTOs and types (`<feature>/types.rs`) | - (plain `serde` structs/enums; no reference needed) |
| 3 | Server functions and data access (`server.rs`, `data.rs`) | [references/server-functions-and-data.md](references/server-functions-and-data.md) |
| 4 | Components, routing, and platform targets (`components.rs`) | [references/components-and-routing.md](references/components-and-routing.md) |
| 5 | Testing (matrix, unit/functional, E2E/quality, security) | [references/testing.md](references/testing.md) ([unit/functional](references/testing-unit-and-functional.md), [E2E/quality](references/testing-e2e-and-quality.md), [security](references/testing-security.md)) |
| 6 | Dependencies and sources | [references/dependencies.md](references/dependencies.md), [references/sources.md](references/sources.md) |

## Official references & related skills

- **The Rust Programming Language:** https://doc.rust-lang.org/book/
- **Rust API Guidelines:** https://rust-lang.github.io/api-guidelines/
- **Dioxus Docs:** https://dioxuslabs.com/learn/
- **The Cargo Book (Features & Testing):** https://doc.rust-lang.org/cargo/

### Related skills
- [http-api-design](../http-api-design/SKILL.md): REST semantics, RFC 9457 Problem Details, pagination, idempotency, OpenAPI 3.1.
- [data-design](../data-design/SKILL.md): relational schema design, indexing, zero-downtime migrations.
- [software-testing-qa](../software-testing-qa/SKILL.md): 20 testing & QA methods (including `cargo-mutants`, fuzz, formal/Kani, benchmark).
- [git-workflow](../git-workflow/SKILL.md): branch, commit, push, and PR workflow.
- Lifecycle: [implementation](../implementation/SKILL.md), [testing](../testing/SKILL.md).
- UI & Design: [ui-visual-and-page-design](../ui-visual-and-page-design/SKILL.md), [ui-architecture-and-design-systems](../ui-architecture-and-design-systems/SKILL.md), [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md), [ux-review-and-polish](../ux-review-and-polish/SKILL.md).
