# Route Handlers

Location: `src/app/api/<endpoint>/route.ts`

Route Handlers expose HTTP endpoints for external consumers, webhooks, and streaming responses. They are thin HTTP adapters, not an internal BFF layer.

## When to Use Route Handlers vs Server Actions

- **Use Route Handlers for:**
  - Third-party webhooks (e.g., Stripe, GitHub) that require raw body signature verification.
  - Public or external REST endpoints consumed by mobile apps, third-party integrations, or cron jobs.
  - OAuth callbacks and authentication redirects.
  - Health checks (`/api/health`).
  - AI or Server-Sent Events (SSE) streaming responses.
- **Do NOT use Route Handlers for:**
  - Internal BFF endpoints fetched by your own React pages when a Server Component loader (`loaders.ts`) or Server Action (`actions.ts`) works directly.

## Rules

- **Verify Auth or Webhook Signature First:** Authenticate callers via session/token or verify the webhook HMAC signature on the raw request body before parsing or mutating state.
- **Validate Input with Zod:** Parse request bodies, query parameters, and required headers with Zod schemas before calling feature code.
- **Delegate to `data-access.ts`:** Never put SQL, Prisma, Drizzle, or other ORM queries directly in `route.ts`. Delegate domain and persistence work to `src/features/<feature>/data-access.ts` (or a feature service).
- **Explicit HTTP Status Codes:** Return `NextResponse.json(...)` with explicit status codes (`200`, `201`, `400`, `401`, `403`, `404`, `500`) and avoid leaking internal stack traces or raw database errors.

```typescript
// Example: src/app/api/webhooks/billing/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyWebhookSignature } from '@/lib/webhooks';
import { recordBillingEvent } from '@/features/billing/data-access';

const BillingWebhookSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['invoice.paid', 'subscription.canceled']),
  data: z.object({
    organizationId: z.string().uuid(),
    amountCents: z.number().int().nonnegative(),
  }),
});

export async function POST(request: NextRequest) {
  const signature = request.headers.get('x-webhook-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 401 });
  }

  const rawBody = await request.text();
  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = BillingWebhookSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  await recordBillingEvent(parsed.data);
  return NextResponse.json({ received: true }, { status: 200 });
}
```

### Checklist
- [ ] Located in `src/app/api/<endpoint>/route.ts`
- [ ] Used only for webhooks, external/public APIs, OAuth, health checks, or streaming -- not as an internal BFF for React pages
- [ ] Auth or webhook signature verified before processing
- [ ] Request body, query, and headers validated with Zod
- [ ] Business and persistence logic delegated to feature `data-access.ts` (no direct SQL/ORM in `route.ts`)
- [ ] Returns `NextResponse.json` with explicit HTTP status codes
