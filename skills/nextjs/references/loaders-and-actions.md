# Loaders and Actions

Location: `src/features/<feature>/loaders.ts` and `src/features/<feature>/actions.ts`

Loaders and Server Actions form the feature's server-side entry points: `loaders.ts` serves read requests for Server Components, while `actions.ts` handles form submissions and internal mutations.

- **Naming Convention:** Use `schemas.ts` (`schemas/<entity>.schema.ts` when split) exporting `*Schema` and `*Input` types; `loaders.ts` (`loaders/<entity>.loader.ts`) exporting `get*` / `list*`; and `actions.ts` (`actions/<use-case>.action.ts`) exporting `*Action` Server Actions.

## Loaders (`loaders.ts`)

- **Read Path Only:** Export async read functions consumed by Server Components (`page.tsx`, `layout.tsx`, or feature server components). Never perform mutations in loaders.
- **Auth First:** Verify the current session and authorization before calling `data-access.ts`. Return `null`, throw, or redirect via a shared auth guard if unauthorized.
- **Request Deduplication:** Wrap loaders with React `cache()` when multiple Server Components in the same render pass may request the same data.
- **Server-Only:** Import `server-only` (or rely on `data-access.ts` importing it) so loaders cannot be bundled into Client Components.

```typescript
// src/features/billing/loaders.ts
import 'server-only';
import { cache } from 'react';
import { requireSession } from '@/lib/auth';
import { findInvoicesByAccount, type InvoiceDto } from './data-access';

export const getAccountInvoices = cache(
  async (accountId: string): Promise<InvoiceDto[]> => {
    const session = await requireSession();

    if (session.accountId !== accountId && !session.isAdmin) {
      throw new Error('Forbidden');
    }

    return findInvoicesByAccount(accountId);
  }
);
```

## Schemas (`schemas.ts`)

- **Boundary Validation:** Define Zod schemas and inferred TypeScript types in `schemas.ts` so `actions.ts` and `route.ts` share the same validation contract.

```typescript
// src/features/billing/schemas.ts
import { z } from 'zod';

export const createInvoiceSchema = z.object({
  accountId: z.string().min(1),
  amountCents: z.coerce.number().int().positive(),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
```

## Server Actions (`actions.ts`)

- **Server Directive:** Always start the file with `'use server'`.
- **Write Path for Mutations:** Use Server Actions for form submissions and internal client-triggered mutations.
- **Consistent Pipeline:** Follow the same five-step flow for every action:
  1. Extract form fields with `Object.fromEntries(formData)` and validate input with Zod from `schemas.ts`.
  2. Verify the user session and resource ownership/permissions.
  3. Call `data-access.ts` to persist the change.
  4. Revalidate affected routes or cache tags with `revalidatePath` / `revalidateTag`.
  5. Return a typed discriminated union (`{ ok: true, data } | { ok: false, error }`) -- never throw expected validation or authorization errors to the client UI.

```typescript
// src/features/billing/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';
import { insertInvoice, type InvoiceDto } from './data-access';
import { createInvoiceSchema } from './schemas';

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string | null };

export async function createInvoiceAction(
  _prevState: ActionResult<InvoiceDto>,
  formData: FormData
): Promise<ActionResult<InvoiceDto>> {
  const parsed = createInvoiceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Invalid invoice input' };
  }

  const session = await getSession();
  if (!session) {
    return { ok: false, error: 'Unauthorized' };
  }

  if (session.accountId !== parsed.data.accountId && !session.isAdmin) {
    return { ok: false, error: 'Forbidden' };
  }

  const invoice = await insertInvoice({
    accountId: parsed.data.accountId,
    amountCents: parsed.data.amountCents,
  });

  revalidatePath(`/accounts/${parsed.data.accountId}/invoices`);
  return { ok: true, data: invoice };
}
```

### Checklist
- [ ] `loaders.ts` verifies session and permissions before calling `data-access.ts`
- [ ] `loaders.ts` wraps repeated per-request reads with React `cache()`
- [ ] `actions.ts` starts with `'use server'`
- [ ] Every action validates input with a Zod schema from `schemas.ts` first
- [ ] Every action checks session and ownership/permissions before mutating
- [ ] Every action calls `revalidatePath` or `revalidateTag` after a successful write
- [ ] Every action returns a typed result union (`{ ok: true, data } | { ok: false, error }`)
