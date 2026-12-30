---
name: nextjs
description: Implements, structures, reviews, and tests Next.js App Router applications with React Server Components, server-only data access, Server Actions, Route Handlers, feature-based architecture, optional DDD modeling for complex client/BFF domains, and integrated Vitest/React Testing Library/Playwright/MSW testing. Use whenever building, scaffolding, reviewing, or testing a Next.js App Router app or feature. Excludes visual aesthetic direction, Tailwind/shadcn token setup, and pure WCAG base audits (use software-design skills).
---

# Next.js App Router Engineering and Testing

## Objective

Build, review, and test maintainable Next.js App Router features using official Server Components, server-only data access, and layered testing, introducing DDD-oriented sublayers only when rich client/BFF domain logic justifies them.

## Activation conditions

- **Use when:** building, scaffolding, reviewing, or testing Next.js App Router routes, layouts, Server Components, Server Actions, Route Handlers, data access, or Vitest/RTL/Playwright/MSW suites.
- **Do NOT use when:** building Angular, Flutter, Rust, or standalone backend APIs, or doing pure visual/a11y/design-token work (use `software-design` skills).

Baseline stack: Next.js (App Router, latest stable), React (Server Components and Server Functions, latest stable), TypeScript strict, Bun (package manager and runtime by default; Node.js compatible).

Keep routing thin, feature boundaries explicit, and I/O isolated on the server. Feature modules own business logic, validation, loaders, actions, and data access; `app/` wires routes, layouts, and HTTP endpoints.

## Rules

1. Server Components by default; add `'use client'` only on interactive leaf islands (forms, modals, browser APIs, local state).
2. All authorization and data access live on the server; verify session, roles, and ownership in loaders, Server Actions, and Route Handlers. Never rely solely on middleware/proxy.
3. `app/` owns routing, layouts, pages, and Route Handlers only; business logic and data access live in `features/<name>/`.
4. Every feature isolates I/O behind `data-access.ts` (`import 'server-only'`). UI, pages, and actions never import an ORM or raw `fetch` client directly.
5. Use Server Actions (`actions.ts`) for internal mutations/forms and Route Handlers (`route.ts`) for webhooks, external REST consumers, OAuth callbacks, and streaming.
6. Validate all external and form inputs at the boundary with Zod (`schemas.ts`).
7. Separate public/authenticated/marketing contexts with Route Groups (`(marketing)`, `(dashboard)`) without changing URLs.
8. Co-locate unit, functional, and component tests in `features/<name>/`; place E2E, acceptance, and smoke tests in `tests/e2e/`.
9. A test is not valid merely because it passes: require real assertions, negative paths (auth, permissions, invalid inputs, error handling), and real boundary tests (`data-access.ts` against a real test DB when DB-backed). Never weaken assertions, add `.skip()`, hardcode real secrets, or copy bugs into test expectations; require independent review when an agent modifies tests to pass.

## Feature Anatomy

```text
src/
|-- app/
|   |-- (marketing)/
|   |   |-- layout.tsx
|   |   +-- page.tsx
|   |-- (dashboard)/
|   |   |-- layout.tsx
|   |   +-- <feature>/
|   |       |-- page.tsx
|   |       +-- loading.tsx
|   +-- api/
|       +-- <feature>/
|           +-- route.ts
|-- features/
|   +-- <feature>/
|       |-- components/
|       |   |-- <FeatureList>.tsx
|       |   +-- <FeatureForm>.tsx
|       |-- schemas.ts        # or schemas/<name>.schema.ts when split
|       |-- data-access.ts    # or data-access/<name>.data.ts when split
|       |-- loaders.ts        # or loaders/<name>.loader.ts when split
|       |-- actions.ts        # or actions/<name>.action.ts when split
|       +-- *.test.ts
|-- components/
|   +-- ui/
|-- lib/
+-- types/
```

## Naming Convention

- **Files and folders:** Use `kebab-case` for non-component files and folders (`data-access.ts`, `create-invoice.action.ts`, `project-settings/`). Use `PascalCase` for React components (`CreateProjectForm.tsx`, `ProjectList.tsx`).
- **Single-file vs split:** Start with single files (`schemas.ts`, `data-access.ts`, `loaders.ts`, `actions.ts`) for small features. Split into role-named files (`schemas/<name>.schema.ts`, `data-access/<name>.data.ts`, `loaders/<name>.loader.ts`, `actions/<name>.action.ts`) when a file exceeds ~150-200 lines or handles distinct sub-resources. Keep `import 'server-only'` at the top of every `data-access/*.data.ts` file.
- **Exported symbols:**
  - Schemas: `*Schema` for Zod schemas, `*Input` / `*Dto` for inferred types (`CreateProjectSchema`, `CreateProjectInput`, `ProjectDto`).
  - Data access: `find*`, `list*`, `insert*`, `update*`, `delete*` (`findProjectById`, `insertProject`).
  - Loaders: `get*`, `list*` (`getProject`, `listProjects`).
  - Server Actions: `*Action` (`createProjectAction`, `deleteProjectAction`).
  - App Router: `*Page`, `*Layout` (`ProjectsPage`, `DashboardLayout`).

## When to Use What

| Decision | Option A | Option B | Rule |
| :--- | :--- | :--- | :--- |
| Persistence | No DB (static, headless CMS, external API) | With DB (Prisma/Drizzle) | Omit `lib/db.ts` and ORM completely until local relational state is required |
| Component | Server Component (default) | Client Component (`'use client'`) | Use Server Components for data fetching and layout; Client Components only for interactive leaves |
| Mutation / Endpoint | Server Action (`actions.ts`) | Route Handler (`route.ts`) | Use Server Actions for internal forms/UI mutations; Route Handlers for webhooks, public REST, OAuth, streaming |
| Repo Topology | Single package (`src/features/`) | Turborepo / Nx / Multi-Zones | Start as a single-package modular monolith; scale to Turborepo/Nx for shared packages, Multi-Zones only for independent deployments |

## Build order

Follow this order -- load each reference only when you reach that step; don't front-load all of them.

| # | Step | Reference |
|---|------|-----------|
| 1 | Architecture and scaling | [references/architecture-and-scaling.md](references/architecture-and-scaling.md) |
| 2 | Schemas and types (`features/<name>/schemas.ts`) | - (Zod schemas and inferred TS types) |
| 3 | Data access (`features/<name>/data-access.ts`) | [references/data-access.md](references/data-access.md) |
| 4 | Loaders and Server Actions (`loaders.ts`, `actions.ts`) | [references/loaders-and-actions.md](references/loaders-and-actions.md) |
| 5 | Route Handlers (`app/api/**/route.ts`) | [references/route-handlers.md](references/route-handlers.md) |
| 6 | Pages and components (`app/**/page.tsx`, `components/`) | [references/pages-and-components.md](references/pages-and-components.md) |
| 7 | Testing (matrix, unit/functional, E2E/quality, security) | [references/testing.md](references/testing.md) ([unit/functional](references/testing-unit-and-functional.md), [E2E/quality](references/testing-e2e-and-quality.md), [security](references/testing-security.md)) |
| 8 | Dependencies and sources | [references/dependencies.md](references/dependencies.md), [references/sources.md](references/sources.md) |
| 9 | Optional DDD / rich client-BFF domain | [references/ddd-patterns.md](references/ddd-patterns.md) |
| 10 | Layered Next.js TDD recipes (Vitest, RTL, MSW, Playwright) | [references/tdd-recipes.md](references/tdd-recipes.md) |

## Official references & related skills

- **Next.js App Router Docs:** https://nextjs.org/docs/app
- **React Docs (Server Components & Actions):** https://react.dev/reference/rsc/server-components
- **TypeScript Handbook:** https://www.typescriptlang.org/docs/handbook/
- **Vitest:** https://vitest.dev/
- **Testing Library:** https://testing-library.com/docs/react-testing-library/intro/
- **Playwright:** https://playwright.dev/

### Related skills
- [http-api-design](../http-api-design/SKILL.md): REST semantics, RFC 9457 Problem Details, pagination, idempotency, OpenAPI 3.1.
- [data-design](../data-design/SKILL.md): relational schema design, indexing, zero-downtime migrations (when DB-backed).
- [software-testing-qa](../software-testing-qa/SKILL.md): 20 testing & QA methods (including Stryker mutation, UI/UX, performance, threat modeling).
- [git-workflow](../git-workflow/SKILL.md): branch, commit, push, and PR workflow.
- [ddd](../ddd/SKILL.md): optional strategic/tactical domain modeling for complex BFF/client domains.
- Lifecycle: [implementation](../implementation/SKILL.md), [testing](../testing/SKILL.md).
- UI & Design: [ui-visual-and-page-design](../ui-visual-and-page-design/SKILL.md), [ui-architecture-and-design-systems](../ui-architecture-and-design-systems/SKILL.md), [web-accessibility-and-semantics](../web-accessibility-and-semantics/SKILL.md), [ux-review-and-polish](../ux-review-and-polish/SKILL.md).
