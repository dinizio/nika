# Unit and Functional Testing

This reference covers fast, isolated, and contract-level tests inside a Next.js modular monolith feature module.

## 1. Unit Tests (`schemas.test.ts`, Pure Domain Helpers)

**When to use:** Always. Every Zod schema, state transition, permission check, formatter, and pure calculation in a feature module should have unit tests. Run on every commit.

**How to apply:**
- Keep tests co-located with the module (`schemas.test.ts`, `domain.test.ts`).
- Test both valid payloads and boundary/invalid inputs (empty strings, negative numbers, missing fields, invalid enums).
- Avoid mocking anything; pure code has zero I/O dependencies.

```ts
// features/billing/schemas.test.ts
import { describe, expect, it } from 'vitest';
import { createInvoiceSchema } from './schemas';

describe('createInvoiceSchema', () => {
  it('accepts a valid invoice payload', () => {
    const result = createInvoiceSchema.safeParse({
      customerId: 'cus_123',
      amountCents: 2500,
      currency: 'USD',
    });

    expect(result.success).toBe(true);
  });

  it('rejects non-positive amounts', () => {
    const result = createInvoiceSchema.safeParse({
      customerId: 'cus_123',
      amountCents: 0,
      currency: 'USD',
    });

    expect(result.success).toBe(false);
  });
});
```

## 2. Functional Tests (`data-access.test.ts`, `loaders.test.ts`, `actions.test.ts`)

Functional tests verify a feature's orchestration boundaries: input validation, auth/permission checks, data-access calls, cache revalidation, and database queries.

### Without a Database (Mocked Boundaries)

**When to use:** Fast PR/commit checks for `loaders.ts` and `actions.ts`, and for `data-access.ts` functions that call third-party HTTP APIs.

**How to apply:**
- For `actions.test.ts` and `loaders.test.ts`, mock `./data-access`, `@/lib/auth`, and `next/cache` (`revalidatePath`, `revalidateTag`) with `vi.mock`.
- Require negative tests derived from requirements (not copied from implementation bugs): unauthenticated callers, forbidden/IDOR cross-tenant access, invalid Zod payloads, dependency failures, and no swallowed errors.
- For `data-access.test.ts` calling external HTTP APIs (Stripe, GitHub, Resend), use `msw` (`setupServer`) to intercept `fetch` requests and simulate timeouts, 4xx/5xx responses, and valid payloads.

```ts
// features/invoices/actions.test.ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';
import * as dataAccess from './data-access';
import { createInvoiceAction } from './actions';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ getSession: vi.fn() }));
vi.mock('./data-access', () => ({ insertInvoice: vi.fn() }));

describe('createInvoiceAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns validation error for invalid input', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u_1', orgId: 'o_1' });

    const res = await createInvoiceAction({ customerId: '', amountCents: -10 });

    expect(res).toEqual({ ok: false, error: 'INVALID_INPUT' });
    expect(dataAccess.insertInvoice).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated callers', async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    const res = await createInvoiceAction({ customerId: 'c_1', amountCents: 500 });

    expect(res).toEqual({ ok: false, error: 'UNAUTHORIZED' });
    expect(dataAccess.insertInvoice).not.toHaveBeenCalled();
  });

  it('inserts invoice and revalidates path on success', async () => {
    vi.mocked(getSession).mockResolvedValue({ userId: 'u_1', orgId: 'o_1' });
    vi.mocked(dataAccess.insertInvoice).mockResolvedValue({ id: 'inv_1' });

    const res = await createInvoiceAction({ customerId: 'c_1', amountCents: 500 });

    expect(res).toEqual({ ok: true, id: 'inv_1' });
    expect(dataAccess.insertInvoice).toHaveBeenCalledWith({
      orgId: 'o_1',
      customerId: 'c_1',
      amountCents: 500,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/invoices');
  });
});
```

### With a Real Test Database

**When to use:** In `data-access.test.ts` (and integration-level `actions.test.ts`) to verify SQL/ORM queries, unique constraints, tenant isolation (`orgId` scoping), and transactions. Run in CI against an ephemeral Postgres/SQLite test database.

**How to apply:**
- Never mock Prisma or Drizzle inside `data-access.test.ts`: mocking the ORM produces a fake integration test that misses SQL, constraint, and transaction bugs. `data-access.test.ts` must hit a real test DB.
- Wrap each test in a database transaction that rolls back in `afterEach`, or truncate affected tables between tests.
- Never share mutable database state across test files running in parallel; isolate by schema, separate test DB per worker, or disable file parallelism for DB suites.

## 3. Component Tests (`components/*.test.tsx`)

**When to use:** Client Components (`'use client'`) that contain meaningful interactive state, form validation, keyboard navigation, or conditional rendering.

**How to apply:**
- Use Vitest with `jsdom` and `@testing-library/react` (`render`, `screen`, `userEvent`).
- Query by accessible role/label (`getByRole`, `getByLabelText`) rather than CSS classes or test IDs.
- Verify real user interactions (`userEvent.click`, `userEvent.type`, keyboard navigation) and loading, error, and disabled states rather than large component snapshots.
- Mock Server Actions passed as props or imported from `../actions`.
- **Do NOT unit-test `async` Server Components in jsdom.** Server Components rely on Next.js server runtime primitives (`headers()`, `cookies()`, streaming, RSC serialization) that jsdom does not model accurately. Cover `async` Server Components with Playwright E2E tests instead.

## 4. Property-Based and Fuzz Testing (`fast-check`)

**When to use:** Validators, parsers, pricing/tax/discount calculations, permission evaluators, date/timezone math, and serialization round-trips where hand-picked examples miss edge cases.

**How to apply:**
- Combine `fast-check` with Vitest (`fc.assert(fc.property(...))`).
- Assert invariants that must hold for all generated inputs (e.g., non-negative totals, idempotency, parse/serialize round-trip, tenant isolation).

```ts
// features/billing/pricing.test.ts
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { applyDiscountCents } from './pricing';

describe('applyDiscountCents invariants', () => {
  it('never returns a negative amount or exceeds the original price', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000_000 }),
        fc.integer({ min: 0, max: 100 }),
        (priceCents, discountPercent) => {
          const finalPrice = applyDiscountCents(priceCents, discountPercent);
          expect(finalPrice).toBeGreaterThanOrEqual(0);
          expect(finalPrice).toBeLessThanOrEqual(priceCents);
        },
      ),
    );
  });
});
```

## 5. Contract Tests (`Zod` / `Route Handlers` / `Pact`)

**When to use:**
- Route Handlers (`app/api/**/route.ts`) consumed by external clients, mobile apps, or separate services.
- Third-party webhook endpoints (Stripe, Clerk, GitHub) to verify signature/payload parsing and status codes.
- Shared API schemas where producer and consumer evolve independently (use Pact when consumer-driven contracts across separate repos are required).

**How to apply:**
- Invoke the Route Handler directly with a standard `Request` object and validate both HTTP status and response JSON against a shared Zod contract schema.
- Require negative contract tests derived from requirements (unauthenticated, forbidden/IDOR, invalid Zod payload, dependency failure, and no swallowed errors returning 2xx).

```ts
// app/api/v1/invoices/route.test.ts
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { POST } from './route';

vi.mock('@/lib/auth', () => ({
  getApiSession: vi.fn().mockResolvedValue({ orgId: 'o_1', userId: 'u_1' }),
}));
vi.mock('@/features/invoices/data-access', () => ({
  insertInvoice: vi.fn().mockResolvedValue({ id: 'inv_1', status: 'draft' }),
}));

const invoiceResponseSchema = z.object({
  id: z.string(),
  status: z.enum(['draft', 'open', 'paid']),
});

describe('POST /api/v1/invoices contract', () => {
  it('returns 201 and matches the response schema', async () => {
    const req = new Request('http://localhost/api/v1/invoices', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ customerId: 'c_1', amountCents: 1500 }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(invoiceResponseSchema.safeParse(body).success).toBe(true);
  });
});
```

## 6. Mutation Testing (`@stryker-mutator/core`)

**When to use:** Critical modules only -- authentication, authorization/permissions, billing/ledger math, and webhook signature verification. Do NOT run on every commit; schedule weekly in CI because mutating and re-running tests is slow.

**Why:** High line coverage without mutation testing gives false confidence: a suite with 95% coverage can still miss most mutants if tests execute lines without asserting boundary conditions, negated checks, or error paths.

**How to apply:**
- Target specific files in `stryker.config.mjs` via `mutate` globs (e.g., `src/features/auth/permissions.ts`, `src/features/billing/pricing.ts`).
- Use the Vitest runner (`@stryker-mutator/vitest-runner`) and inspect surviving mutants to add missing boundary or negative assertions.

## 7. Checklist

- [ ] Every feature's `schemas.ts` and pure helpers have Vitest unit tests running on every commit.
- [ ] `actions.test.ts` and `loaders.test.ts` verify Zod validation failures, auth/permission rejections, `data-access` arguments, and `revalidatePath`/`revalidateTag`.
- [ ] External HTTP calls in `data-access.test.ts` are intercepted with `msw`; SQL/ORM queries are tested against a real test DB with rollback or truncation.
- [ ] Client Components (`'use client'`) are tested with `@testing-library/react`; `async` Server Components are left to Playwright E2E.
- [ ] `fast-check` covers parsers, pricing, permissions, and date math invariants.
- [ ] Public Route Handlers and webhook receivers have contract tests asserting status codes and Zod response schemas.
- [ ] `@stryker-mutator/core` runs weekly on critical auth, permission, and billing modules.
