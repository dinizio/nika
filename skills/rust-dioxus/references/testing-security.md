# Security Testing and Threat Modeling

Security verification practices for Dioxus fullstack features, covering threat modeling, server-function hardening, supply-chain checks, and selective formal verification.

## Threat Modeling (STRIDE)

Document a lightweight STRIDE analysis in `THREATS.md` inside each critical feature folder (e.g., `src/features/auth/THREATS.md`, `src/features/billing/THREATS.md`) before implementation:

- **Spoofing**: Can a caller forge session cookies, bearer tokens, or `#[server]` headers?
- **Tampering**: Can client-supplied IDs, prices, roles, or state transitions be modified in transit?
- **Repudiation**: Are sensitive mutations (login, role change, payout, deletion) logged with actor ID and timestamp?
- **Information Disclosure**: Could a `#[server]` response, error message, or WASM bundle leak secrets or another tenant's data?
- **Denial of Service**: Are unbounded payloads, expensive queries, or unthrottled endpoints rate-limited and size-capped?
- **Elevation of Privilege**: Does every `#[server]` function enforce role/ownership checks independently of UI visibility?

Update `THREATS.md` whenever an endpoint, auth rule, or data boundary changes.

## Penetration Testing and Hardening

### Supply Chain (`cargo audit` and `cargo deny`)

Run `cargo audit` (RustSec advisory database) and `cargo deny check` (licenses, banned crates, duplicate advisories) on every PR and nightly schedule.

### Authz and IDOR Checks on Every `#[server]` Function

Dioxus `#[server]` functions compile to public HTTP RPC endpoints. Hiding a button in RSX provides zero security.

- Extract the authenticated principal on the server from the verified session/token -- never trust a `user_id` or `tenant_id` parameter sent by the client.
- Verify resource ownership or role permissions inside every `#[server]` function before reading or mutating data (prevent Insecure Direct Object Reference / IDOR).
- Write explicit negative tests for every `#[server]` function: unauthenticated caller -> 401/error, wrong tenant/owner -> 403/404.

### Input Validation

- Parse and validate all inputs at the `#[server]` boundary into domain newtypes (lengths, ranges, enums, formats) before touching the database.
- Enforce request body size limits and pagination caps (`limit <= max_page_size`).
- Use parameterized queries (`sqlx::query!` / bound parameters) -- never interpolate user strings into SQL.

### Secret Isolation with `#[cfg(feature = "server")]`

Client code compiles to WASM (or runs on user devices) where all embedded constants and logic are inspectable.

- Keep database pools, API keys, signing secrets, password hashers, and admin clients strictly behind `#[cfg(feature = "server")]` or inside server-only modules.
- Never place secrets in `dioxus` client config, `env!()` macros evaluated in client builds, or `ServerFnError` messages returned to the browser.
- Verify client builds (`dx build --platform web`) contain no server-only crate symbols or secret env strings.

## Formal Verification (`Kani` / `Prusti`)

Reserve formal verification (`Kani` or `Prusti`) strictly for tiny, extreme-risk invariants where a single edge-case bug causes catastrophic loss (e.g., ledger balance conservation, permission bitmask lattice, cryptographic/token state machine). Do not apply formal proofs to general CRUD, UI, or glue code.

```rust
#[cfg(kani)]
#[kani::proof]
fn transfer_preserves_total_balance() {
    let a: u64 = kani::any();
    let b: u64 = kani::any();
    let amount: u64 = kani::any();
    kani::assume(a.checked_add(b).is_some());
    if let Ok((na, nb)) = transfer(a, b, amount) {
        assert_eq!(na + nb, a + b);
    }
}
```

## Security Checklist

- [ ] `THREATS.md` (STRIDE) exists and is current for every critical feature.
- [ ] `cargo audit` and `cargo deny check` pass with no unresolved advisories.
- [ ] Every `#[server]` function authenticates the caller and checks ownership/authorization (IDOR-tested).
- [ ] All `#[server]` inputs are validated into bounded domain types; SQL queries are parameterized.
- [ ] Secrets, DB pools, and server-only dependencies are gated behind `#[cfg(feature = "server")]`.
- [ ] Error responses returned to the client omit stack traces, SQL errors, and internal identifiers.
- [ ] Extreme-risk arithmetic/state invariants are covered by `Kani`/`Prusti` harnesses if applicable.
