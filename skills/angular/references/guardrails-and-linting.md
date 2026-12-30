# Guardrails, File Limits & ESLint Enforcement

Strict rules to prevent AI-generated anti-patterns, architectural drift, and SSR runtime crashes. Rely on ESLint and CI enforcement rather than memory alone.

## File Size Constraint

- **Hard limit: 250 lines maximum per file** (`.ts`, `.html`, `.scss`/`.css`, and `*.spec.ts`).
- When a file approaches 200+ lines, split it by responsibility:
  - `domain/`: extract value objects or pure domain services.
  - `application/`: split stores per aggregate/feature.
  - `presentation/`: extract dumb subcomponents (`*.component.ts`) or form helpers.
  - `*.spec.ts`: group by behavior or split unit vs. integration specs.

---

## 1. Directly Banned (Prohibido directamente)

Never generate or accept these APIs/practices. Use the listed alternative instead:

| API or Practice | Alternative |
|---|---|
| `effect()` for synchronizing state | `computed()`, `linkedSignal()` |
| Nested `subscribe()` | RxJS operators (`switchMap`, `concatMap`, `exhaustMap`, `forkJoin`) |
| `ngDoCheck()` | Signals (`computed()`, `signal()`) |
| `ngAfterViewChecked()` to sync state | Declarative reactivity |
| `setTimeout()` to fix rendering | `afterNextRender()` |
| `setInterval()` to sync state | Signals or RxJS (`interval` + `toSignal`) |
| `document.querySelector()` in components | `viewChild()` |
| `document.getElementById()` in components | `viewChild()` |
| `innerHTML` for DOM manipulation | Angular templates and bindings |
| `bypassSecurityTrustHtml()` without justification | Angular sanitization / safe bindings |
| `toPromise()` | `firstValueFrom()` / `lastValueFrom()` |
| Unjustified `any` | Strict typing (`unknown` + type guards or interfaces) |
| `@ts-ignore` | Fix the underlying type error |
| `NO_ERRORS_SCHEMA` in tests | Explicit component/module/provider dependencies |
| Direct mutation of signal values (e.g. `arr().push()`) | `set()` and `update()` with immutable copies |
| `$index` as track key in dynamic lists (`@for`) | Stable unique `item.id` |
| Nested subscriptions | Observable composition |

---

## 2. Strongly Restricted (Restringido fuertemente)

Forbidden unless accompanied by a concrete, documented technical justification in a code comment:

| API | Reason |
|---|---|
| `effect()` | Side effects only (e.g., logging, external DOM/canvas sync), never state sync |
| `subscribe()` | Prefer `AsyncPipe`, `toSignal()`, or `firstValueFrom()` in stores |
| `detectChanges()` | Can hide reactivity bugs and break zoneless assumptions |
| `markForCheck()` | Avoid unnecessary manual change detection |
| `ChangeDetectorRef` | Avoid coupling to manual change detection |
| `ngOnChanges()` | Prefer signal `input()` + `computed()` |
| `ngOnInit()` | Avoid unnecessary imperative initialization |
| `ngAfterViewInit()` | Prefer signal queries (`viewChild()`) and `afterNextRender()` |
| `ElementRef` | Avoid direct DOM manipulation |
| `Renderer2` | Prefer declarative template bindings |
| `HostListener` | Prefer the `host` metadata property on `@Component`/`@Directive` |
| `HostBinding` | Prefer the `host` metadata property on `@Component`/`@Directive` |
| `BehaviorSubject` | Prefer `signal()` for synchronous local state |
| `untracked()` | Can hide reactive dependencies |
| `ngSkipHydration` | Can hide SSR hydration mismatches |

---

## 3. Avoid Legacy Patterns in New Code

Not necessarily runtime errors, but banned in new Angular 19+ DDD code:

| Avoid | Prefer |
|---|---|
| `@Input()` | `input()` / `input.required()` |
| `@Output()` | `output()` |
| `@ViewChild()` | `viewChild()` / `viewChild.required()` |
| `@ViewChildren()` | `viewChildren()` |
| `@ContentChild()` | `contentChild()` |
| `*ngIf` | `@if` |
| `*ngFor` | `@for` |
| `*ngSwitch` | `@switch` |
| Custom `NgModule` | Standalone components & `ApplicationConfig` providers |
| Constructor parameter DI | `inject()` |
| `ngClass` | `[class.name]` / `[class]` bindings |
| `ngStyle` | `[style.prop]` / `[style]` bindings |
| Class-based interceptors (`HttpInterceptor`) | Functional interceptors (`HttpInterceptorFn`) |
| Class-based guards (`CanActivate`) | Functional guards (`CanActivateFn`) |

---

## 4. DDD Architectural Bans

- Angular framework imports (`@angular/*`) inside `domain/`.
- Signals (`signal`, `computed`, `effect`) inside entities, aggregates, and value objects.
- `HttpClient` inside `domain/`.
- Business logic inside presentation components or pages.
- Circular imports across files or layers.
- Deep imports into another bounded context's internals (must go through `acl/`).
- Generic catch-all services without a single clear responsibility (e.g., `UtilsService`, `DataManagerService`).
- Unjustified global mutable state.
- Speculative abstractions (unused interfaces, generic base repositories).
- Duplicated sources of truth.
- Placing domain/business logic inside `shared/`.

---

## 5. SSR Bans

- Direct access to `window`, `document`, `navigator`, `localStorage`, or `sessionStorage` without `isPlatformBrowser(inject(PLATFORM_ID))` or `afterNextRender()`.
- Secrets or private credentials in client-bundled code (`environment.ts` or client services).
- Shared mutable global state across concurrent SSR requests.
- Non-deterministic initial rendering that differs between server and client.
- Disabling hydration (`ngSkipHydration`) to mask SSR mismatch errors.
- Calling `Math.random()` or `Date.now()` during initial render without `TransferState` consistency.

---

## 6. Automated ESLint & CI Enforcement

Do not rely solely on agents reading documentation-automate the highest-impact bans in `eslint.config.js` and CI:

| Rule Target | Enforcement Mechanism |
|---|---|
| Max 250 lines per file | `max-lines: ['error', { max: 250, skipBlankLines: true, skipComments: true }]` |
| `effect()`, `ngDoCheck()`, `ngAfterViewChecked()`, `detectChanges()`, `NO_ERRORS_SCHEMA`, `bypassSecurityTrust*` | `no-restricted-syntax` / `no-restricted-properties` |
| Nested `subscribe()` | `rxjs-x/no-nested-subscribe` (or `no-restricted-syntax` on `CallExpression[callee.property.name='subscribe']` inside `subscribe`) |
| Explicit `any` & `@ts-ignore` | `@typescript-eslint/no-explicit-any: 'error'`, `@typescript-eslint/ban-ts-comment: 'error'` |
| `ngSkipHydration` | `no-restricted-syntax` in HTML templates (ban `ngSkipHydration` attribute) |
| Circular dependencies | `import-x/no-cycle: 'error'` |
| `Domain -> Angular` & `Domain -> Infrastructure` | `eslint-plugin-boundaries` or `no-restricted-imports` scoped to `src/app/*/domain/**` |

**Exception policy:** Legitimate uses of restricted APIs (e.g., `effect()` for external chart rendering) require an explicit `eslint-disable-next-line <rule> -- <technical justification>` comment reviewed in PR.
