# Pages and Components

Location: `src/app/**/page.tsx` and `src/features/<feature>/components/`

Pages in `src/app/` are thin route orchestrators. Feature UI lives in `src/features/<feature>/components/`, keeping Server Components as the default and isolating client interactivity to small leaf islands.

- **Naming Convention:** Name route files `app/**/page.tsx` (exporting `*Page`) and `app/**/layout.tsx` (exporting `*Layout`), and place feature UI in `components/<PascalCaseRole>.tsx`.

## `page.tsx` (Route Orchestrators)

- **Async Server Component by Default:** Pages are `async` Server Components; do not add `'use client'` to `page.tsx`.
- **Orchestrate Only:** Read `params` and `searchParams`, call feature `loaders.ts`, pass data down as props to feature components, and wrap slow async sections in `<Suspense>`.
- **No Direct Data Access:** Never import `data-access.ts`, database clients, or ORM instances directly in `page.tsx`. Always go through `loaders.ts`.

## `components/` (Feature UI)

- **Server Components by Default:** Keep static, list, and read-only display components as Server Components with zero client JavaScript.
- **Interactive Leaf Islands Only:** Add `'use client'` only at the lowest interactive boundary -- forms calling Server Actions (`actions.ts`) via `useActionState`, modals/dialogs, and client-side filters.
- **No Secret or Server Leakage:** Client components receive serialized props from Server Components and invoke exported Server Actions; never import `data-access.ts` or server-only modules into `'use client'` files.

```typescript
// Example 1: src/app/projects/[projectId]/page.tsx
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { getProjectById } from '@/features/projects/loaders';
import { ProjectHeader } from '@/features/projects/components/ProjectHeader';
import { UpdateProjectForm } from '@/features/projects/components/UpdateProjectForm';
import { ProjectActivityFeed } from '@/features/projects/components/ProjectActivityFeed';

type PageProps = {
  params: Promise<{ projectId: string }>;
};

export default async function ProjectDetailPage({ params }: PageProps) {
  const { projectId } = await params;
  const project = await getProjectById(projectId);

  if (!project) {
    notFound();
  }

  return (
    <main>
      <ProjectHeader name={project.name} status={project.status} />
      <UpdateProjectForm projectId={project.id} initialName={project.name} />
      <Suspense fallback={<p>Loading activity...</p>}>
        <ProjectActivityFeed projectId={project.id} />
      </Suspense>
    </main>
  );
}
```

```typescript
// Example 2: src/features/projects/components/UpdateProjectForm.tsx
'use client';

import { useActionState } from 'react';
import { updateProjectAction, type ActionResult } from '../actions';

type Props = {
  projectId: string;
  initialName: string;
};

const initialState: ActionResult<{ id: string; name: string }> = {
  ok: false,
  error: null,
};

export function UpdateProjectForm({ projectId, initialName }: Props) {
  const [state, formAction, isPending] = useActionState(
    updateProjectAction,
    initialState
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="projectId" value={projectId} />
      <label htmlFor="project-name">Project Name</label>
      <input
        id="project-name"
        name="name"
        defaultValue={initialName}
        required
      />
      {!state.ok && state.error && <p role="alert">{state.error}</p>}
      <button type="submit" disabled={isPending}>
        {isPending ? 'Saving...' : 'Save'}
      </button>
    </form>
  );
}
```

### Checklist
- [ ] `page.tsx` is an `async` Server Component located under `src/app/**/page.tsx`
- [ ] `page.tsx` only reads `params`/`searchParams`, calls feature `loaders.ts`, renders components, and wraps slow sections in `<Suspense>`
- [ ] `page.tsx` never imports `data-access.ts` or DB clients directly
- [ ] Feature components live in `src/features/<feature>/components/` and are Server Components by default
- [ ] `'use client'` is pushed down to interactive leaf islands (forms with `useActionState`, modals, client-side filters)
- [ ] Client components invoke `actions.ts` and never import `data-access.ts`
