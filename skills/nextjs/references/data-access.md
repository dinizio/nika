# Data Access

Location: `src/features/<feature>/data-access.ts`

The `data-access.ts` module owns all external I/O for a feature, isolating database queries and remote API calls behind a strict server-only boundary.

- **Server-Only Guard:** Always start the file with `import 'server-only'` so Next.js fails the build if a Client Component ever imports it.
- **Single I/O Owner:** Centralize all database queries (Prisma, Drizzle) or external REST/GraphQL/CMS `fetch` calls for the feature here. Never query databases or call third-party APIs directly inside pages, components, or actions.
- **Plain Domain DTOs:** Map database rows or raw HTTP payloads into plain, serializable domain types/DTOs. Never leak raw ORM models, query builders, or `Response` objects to callers.
- **Explicit Error Handling:** Check HTTP status codes and parse responses safely; throw or return explicit domain errors rather than forwarding raw transport failures.
- **No Auth or Revalidation:** Keep `data-access.ts` focused on I/O. Session checks, authorization, and cache revalidation belong in `loaders.ts` and `actions.ts`.
- **Naming Convention:** Name the file `data-access.ts` (or `data-access/<entity>.data.ts` when split) and export verb-noun functions (`find*`, `list*`, `insert*`, `update*`, `delete*`).

### Example A: With a Database (Drizzle)

```typescript
// src/features/billing/data-access.ts
import 'server-only';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { invoices } from '@/lib/db/schema';

export interface InvoiceDto {
  id: string;
  accountId: string;
  amountCents: number;
  status: 'draft' | 'paid' | 'void';
  issuedAt: string;
}

export async function findInvoicesByAccount(accountId: string): Promise<InvoiceDto[]> {
  const rows = await db
    .select({
      id: invoices.id,
      accountId: invoices.accountId,
      amountCents: invoices.amountCents,
      status: invoices.status,
      issuedAt: invoices.issuedAt,
    })
    .from(invoices)
    .where(eq(invoices.accountId, accountId));

  return rows.map((row) => ({
    id: row.id,
    accountId: row.accountId,
    amountCents: row.amountCents,
    status: row.status,
    issuedAt: row.issuedAt.toISOString(),
  }));
}

export async function insertInvoice(input: {
  accountId: string;
  amountCents: number;
}): Promise<InvoiceDto> {
  const [row] = await db
    .insert(invoices)
    .values({
      accountId: input.accountId,
      amountCents: input.amountCents,
      status: 'draft',
    })
    .returning();

  return {
    id: row.id,
    accountId: row.accountId,
    amountCents: row.amountCents,
    status: row.status,
    issuedAt: row.issuedAt.toISOString(),
  };
}
```

### Example B: Without a Database (External REST API / Headless CMS)

```typescript
// src/features/catalog/data-access.ts
import 'server-only';

export interface ProductDto {
  id: string;
  slug: string;
  title: string;
  priceCents: number;
}

interface CmsProductResponse {
  id: string;
  attributes: {
    slug: string;
    title: string;
    price_cents: number;
  };
}

const CMS_BASE_URL = process.env.CMS_API_URL ?? '';
const CMS_TOKEN = process.env.CMS_API_TOKEN ?? '';

export async function fetchProductBySlug(slug: string): Promise<ProductDto | null> {
  const res = await fetch(`${CMS_BASE_URL}/products?slug=${encodeURIComponent(slug)}`, {
    headers: {
      Authorization: `Bearer ${CMS_TOKEN}`,
      Accept: 'application/json',
    },
    next: { tags: [`product:${slug}`] },
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new Error(`CMS request failed with status ${res.status}`);
  }

  const payload = (await res.json()) as { data: CmsProductResponse | null };
  if (!payload.data) {
    return null;
  }

  return {
    id: payload.data.id,
    slug: payload.data.attributes.slug,
    title: payload.data.attributes.title,
    priceCents: payload.data.attributes.price_cents,
  };
}
```

### Checklist
- [ ] File begins with `import 'server-only'`
- [ ] All database queries or external `fetch` calls for the feature live here
- [ ] Functions accept plain arguments and return plain, serializable DTOs
- [ ] Raw ORM models, query builders, and HTTP `Response` objects are never returned
- [ ] HTTP error statuses and empty payloads are handled explicitly
- [ ] No session checks, Zod form parsing, or `revalidatePath` calls inside `data-access.ts`
