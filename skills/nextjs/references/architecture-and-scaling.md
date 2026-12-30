# Architecture and Scaling

## Directory Responsibilities

| Directory | Owns | Must NOT Contain |
| :--- | :--- | :--- |
| `src/app/` | Routes, layouts, `loading.tsx`, `error.tsx`, `not-found.tsx`, `route.ts` | Business rules, ORM queries, raw `fetch` orchestration |
| `src/features/<name>/` | Feature-scoped `schemas.ts`, `data-access.ts`, `loaders.ts`, `actions.ts`, `components/`, co-located `*.test.ts` | Cross-feature internal imports (import only via a feature's public surface if needed) |
| `src/components/ui/` | Stateless, domain-agnostic UI primitives (buttons, inputs, dialogs, tables) | Feature business logic, data fetching, Server Actions |
| `src/lib/` | Cross-cutting infrastructure (`env.ts`, `auth.ts`, `logger.ts`, optional `db.ts`) | Feature-specific queries or domain rules |
| `src/types/` | Shared global TypeScript types and module augmentations | Feature-specific Zod schemas or DTOs |

## Naming and File Splitting

Use `kebab-case` for non-component files and directories (`data-access.ts`, `create-invoice.action.ts`) and `PascalCase` for React component files (`CreateProjectForm.tsx`, `ProjectList.tsx`). Start with single files per layer and split into role-named files only when a file exceeds ~150-200 lines or manages distinct sub-resources.

| Layer | Small Feature | Split When Growing | Exported Symbols |
| :--- | :--- | :--- | :--- |
| Schemas | `schemas.ts` | `schemas/<name>.schema.ts` | `*Schema`, `*Input`, `*Dto` |
| Data access | `data-access.ts` | `data-access/<name>.data.ts` | `find*`, `list*`, `insert*`, `update*`, `delete*` |
| Loaders | `loaders.ts` | `loaders/<name>.loader.ts` | `get*`, `list*` |
| Server Actions | `actions.ts` | `actions/<name>.action.ts` | `*Action` |
| Components | `components/<Name>.tsx` | `components/<subfeature>/<Name>.tsx` | `<Name>` (`PascalCase`) |
| App Router | `page.tsx`, `layout.tsx` | Route group / nested segments | `*Page`, `*Layout` |

### Route Groups

Use Route Groups (`(marketing)`, `(dashboard)`, `(auth)`) inside `src/app/` to separate layouts, auth guards, and styling contexts without affecting the URL path:

```text
src/app/
|-- (marketing)/
|   |-- layout.tsx        # Public header/footer, no auth required
|   +-- page.tsx          # Maps to /
|-- (auth)/
|   |-- layout.tsx        # Centered card layout
|   +-- login/page.tsx    # Maps to /login
+-- (dashboard)/
    |-- layout.tsx        # App shell + session check
    +-- projects/page.tsx # Maps to /projects
```

## No-DB vs With-DB Architectures

Do not introduce a database, ORM, or `src/lib/db.ts` unless the application owns relational or transactional state.

| Aspect | No-DB Architecture | With-DB Architecture |
| :--- | :--- | :--- |
| Typical sources | Static content (MDX/JSON), headless CMS, third-party REST/GraphQL APIs, BFF proxy | PostgreSQL/MySQL/SQLite owned by the app |
| `src/lib/db.ts` | Omit completely | Singleton DB client (Prisma or Drizzle) |
| `data-access.ts` | Typed `fetch` wrappers or CMS SDK calls with `import 'server-only'`, Next.js cache/revalidation tags | ORM queries with `import 'server-only'`, DTO projection (never return raw ORM models with sensitive fields to Client Components) |
| Migrations & seeds | None | Managed schema migrations and seed scripts |
| Testing | Mock HTTP boundary (MSW / `vi.fn`) or contract fixtures | Unit tests mock `data-access.ts`; integration tests run against an isolated test DB |

Both architectures follow the exact same feature boundary: `loaders.ts`, `actions.ts`, and `route.ts` call `data-access.ts`, never `fetch` or an ORM directly.

## Scaling Path

Start with the simplest topology that satisfies team and deployment boundaries. Do not split into monorepo packages or micro-frontends prematurely.

| Stage | Topology | When to Adopt | Structure |
| :--- | :--- | :--- | :--- |
| MVP / Small team | Single Next.js package | 1-5 developers, single deployable app | `src/features/<name>/` inside one Next.js repo |
| Medium / Multi-app | `bun` workspaces + Turborepo | Shared UI kit, shared config, or multiple apps (e.g., `web` + `docs` + `admin`) | `apps/web`, `packages/ui`, `packages/config` |
| Multi-team / Complex domain | Nx + hexagonal core | Multiple squads needing strict module-boundary lint rules and framework-agnostic domain packages | `apps/*`, `libs/<domain>/core`, `libs/<domain>/data-access` |
| Independent deployments | Next.js Multi-Zones | Separate teams require independent release cycles, runtimes, or rollback blast radius per URL prefix | Multiple Next.js apps routed behind rewrites/reverse proxy |

## Checklist

- [ ] `src/app/` contains only routing, layouts, pages, and Route Handlers.
- [ ] Every feature has its own `src/features/<name>/` folder with `schemas.ts` and `data-access.ts`.
- [ ] `data-access.ts` includes `import 'server-only'` at the top of the file.
- [ ] `src/components/ui/` has zero imports from `src/features/`.
- [ ] Route Groups separate public and authenticated layouts without polluting URLs.
- [ ] `src/lib/db.ts` and ORM packages are omitted if the app has no local database.
- [ ] Topology matches team size (single package by default).
