# Angular SSR, Hydration & Hybrid Rendering (DDD)

Opt-in guide when the application requires Server-Side Rendering (SSR), prerendering, or SEO. Keep `domain/` 100% pure TypeScript-never import `@angular/ssr`, `PLATFORM_ID`, or `TransferState` into `domain/`.

## Layer Responsibilities for SSR

| Layer | SSR Responsibility |
|---|---|
| `domain/` | **None.** Pure TS types, VOs, events, and domain services. Must run identically in Node.js and browser. |
| `application/` | Avoid `localStorage`/`window` directly; delegate persistence to a platform-safe port/service. Do not trigger route-specific HTTP fetches in root store constructors. |
| `infrastructure/` | Use `withFetch()`, `TransferState` / HTTP transfer cache, runtime config tokens, and guard browser-only APIs (`ErrorEvent`, `localStorage`) with `isPlatformBrowser`. |
| `presentation/` | Use `Title` and `Meta` for SEO on public pages, `NgOptimizedImage`, `@defer (hydrate on ...)` for heavy blocks, and `afterNextRender()` for DOM-only work. |

---

## 1. Hybrid Rendering (`app.routes.server.ts`)

Configure `RenderMode` per route in `src/app/app.routes.server.ts` and register it in `src/app/app.config.server.ts` via `provideServerRendering(withRoutes(serverRoutes))`:

- **`RenderMode.Prerender`**: Static public pages without request-time data (`about`, static `home`). For parameterized routes, provide `getPrerenderParams()`.
- **`RenderMode.Server`**: Dynamic public/SEO routes or parameterized detail/edit routes (`courses/:id/edit`).
- **`RenderMode.Client`**: Authenticated dashboards, sign-in/sign-up, or mutation-only forms (`iam/**`, `*/new`) with no SEO value.

---

## 2. Client Hydration & HTTP Transfer Cache

In `src/app/app.config.ts`:

```typescript
provideHttpClient(withFetch(), withInterceptors([authInterceptor])),
provideClientHydration(
  withEventReplay(),
  withHttpTransferCacheOptions({
    includeRequestsWithAuthHeaders: false,
  }),
),
```

- `withEventReplay()` captures early user interactions before JS hydration finishes.
- `withHttpTransferCacheOptions({ includeRequestsWithAuthHeaders: false })` prevents duplicate `GET` calls on hydration while ensuring authenticated responses are never leaked into serialized HTML.
- Use `@defer (hydrate on viewport)` or `@defer (hydrate on idle)` for heavy below-the-fold UI (data tables, charts).

---

## 3. Platform Guards & Browser-Only APIs

- Never access `window`, `document`, `navigator`, `localStorage`, or `ErrorEvent` unguarded.
- Wrap browser-only checks with `isPlatformBrowser(inject(PLATFORM_ID))` or defer DOM work to `afterNextRender()`.
- Example safe error check in HTTP error handlers:
  `const isClientError = typeof ErrorEvent !== 'undefined' && error.error instanceof ErrorEvent;`
- For i18n (`@ngx-translate/core` or similar), avoid relative `./i18n/` HTTP fetches on the server; provide a filesystem loader (`node:fs`) or absolute server URL in `app.config.server.ts`.

---

## 4. Server Environment Variables (Runtime Config)

Do not bake environment-specific secrets or dynamic URLs into `environment.ts` when deploying one artifact across stages:

1. Read `process.env` in `src/server.ts` (never expose server secrets to the client).
2. Expose only public runtime config (e.g., `apiBaseUrl`) via an `InjectionToken<RuntimeConfig>` populated on the server and serialized through `TransferState` (`makeStateKey`).
3. Inject that token inside `infrastructure/gateways/*.gateway.ts` instead of reading `environment.*` at module top-level.
4. Configure `NG_ALLOWED_HOSTS` (or `security.allowedHosts` in `angular.json`) to prevent host-header / SSRF attacks in `AngularNodeAppEngine`.

---

## 5. SEO & Security Essentials

- **SEO:** Inject `Title` and `Meta` (`@angular/platform-browser`) in public `*.page.ts` components (or a shared `SeoService`) to set `<title>`, `description`, Open Graph tags, and canonical URLs during SSR.
- **CSP + Hydration:** Enable `"autoCSP": true` in `angular.json` or inject per-request nonces via `CSP_NONCE` in `server.ts` so hydration/event-replay scripts run without `'unsafe-inline'`.
- **No shared mutable state:** Root singletons in SSR are scoped per-request by Angular's server DI, but module-level `let` variables are shared across all users-never store request/user state at module scope.
