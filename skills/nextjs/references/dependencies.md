# Dependencies

## Version Policy

Always install the **latest stable** versions of packages (`latest`). Never pin or hardcode fixed version numbers in documentation or setup commands; let Bun resolve the current stable release into your lockfile (`bun.lock`).

```bash
# bun (default)
bun add <pkg>
bun add -d <dev-pkg>
```

---

## App (Always Required)

Install these in every Next.js modular monolith application:

| Package | Purpose | Install Flag |
| --- | --- | --- |
| `next` | Next.js App Router framework | dependency |
| `react` | React UI runtime | dependency |
| `react-dom` | React DOM renderer | dependency |
| `typescript` | TypeScript compiler and type checker | devDependency |
| `zod` | Runtime schema validation for inputs, env, and contracts | dependency |
| `server-only` | Build-time guard preventing server modules from leaking to client bundles | dependency |

```bash
bun add next react react-dom zod server-only
bun add -d typescript @types/node @types/react @types/react-dom
```

---

## Database (Only When Using a Database)

Choose one ORM/query layer and install it only when the app persists data in a database:

### Option A: Prisma

| Package | Purpose | Install Flag |
| --- | --- | --- |
| `@prisma/client` | Generated type-safe database client | dependency |
| `prisma` | Prisma CLI, schema management, and migrations | devDependency |

```bash
bun add @prisma/client
bun add -d prisma
```

### Option B: Drizzle

| Package | Purpose | Install Flag |
| --- | --- | --- |
| `drizzle-orm` | Type-safe SQL query builder and schema definition | dependency |
| `drizzle-kit` | Drizzle CLI for migrations and schema push | devDependency |

```bash
bun add drizzle-orm
bun add -d drizzle-kit
```

---

## Testing

| Package | Purpose | Install Flag |
| --- | --- | --- |
| `vitest` | Fast unit and integration test runner | devDependency |
| `jsdom` | Browser DOM environment for Vitest component tests | devDependency |
| `@vitejs/plugin-react` | React JSX transform for Vitest | devDependency |
| `@vitest/coverage-v8` | V8 code coverage provider for Vitest | devDependency |
| `@testing-library/react` | DOM testing utilities for Client Components | devDependency |
| `@testing-library/jest-dom` | Custom DOM matchers for assertions | devDependency |
| `@playwright/test` | End-to-end browser test runner | devDependency |
| `playwright` | Browser binaries and automation API | devDependency |
| `fast-check` | Property-based and fuzz testing | devDependency |
| `msw` | HTTP request interception (only when mocking external APIs) | devDependency |
| `@stryker-mutator/core` | Mutation testing (optional, for critical domain logic) | devDependency |
| `@stryker-mutator/vitest-runner` | Stryker Vitest runner for mutation testing (optional) | devDependency |

```bash
bun add -d vitest jsdom @vitejs/plugin-react @vitest/coverage-v8 @testing-library/react @testing-library/jest-dom @playwright/test playwright fast-check
```

Install `msw` only when integrating with external HTTP APIs, and `@stryker-mutator/core` with `@stryker-mutator/vitest-runner` when running mutation tests.

---

## Quality and Lint

| Package | Purpose | Install Flag |
| --- | --- | --- |
| `eslint` | Static code analysis and boundary enforcement | devDependency |
| `eslint-config-next` | Official Next.js ESLint rules | devDependency |
| `prettier` | Code formatting | devDependency |
| `husky` | Git hook runner | devDependency |
| `lint-staged` | Run linters/formatters on staged files only | devDependency |

```bash
bun add -d eslint eslint-config-next prettier husky lint-staged
```

---

## Optional by Need

Install only when the project requires the capability:

| Need | Packages | Install Flag |
| --- | --- | --- |
| Auth | `next-auth` or `better-auth` | dependency |
| UI | `tailwindcss` (plus `shadcn/ui` CLI) | devDependency / CLI |
| Monorepo | `turbo`, `bun` workspaces | devDependency / built-in |
| AI | `ai` (Vercel AI SDK) | dependency |
| Observability | `@vercel/otel`, `@sentry/nextjs` | dependency |
