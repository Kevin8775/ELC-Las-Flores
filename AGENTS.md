<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Guidance for AI agents (and humans) working in this repository.

## Project overview

Full-stack school management system for The English Language Center - Las Flores (Sabatino shift).

- **Frontend:** Next.js 16.2.5 (App Router, React 19) + TypeScript + Tailwind CSS v4. TypeScript path alias: `@/*` maps to `./src/*`.
- **Backend:** Express + TypeScript service in `backend/`.
- **Database:** PostgreSQL via Prisma (schema in `backend/prisma/schema.prisma`).
- **Auth:** NextAuth (frontend login) + `jose` JWT (backend bearer auth). Session cookie: `session_token`. Roles: `SUPER_ADMIN | ADMIN | DOCENTE | ESTUDIANTE`.

**Deployment:** frontend on Vercel; backend on Render (`backend/render.yaml`). Render deploys **only from `main`**.

**Branch rule:** all work happens on branch `dev`. Never commit directly to `main`. `main` is only for deployable merges.

## Repository layout

```
src/                  # Next.js frontend
  app/                # App Router: route groups (auth), (dashboard), api routes
  components/         # Feature folders: dashboard, grupo, home, landing, pdf, ui
  lib/                # api.ts (fetch wrapper), auth-context.tsx, utils.ts (cn), saturdays.ts

backend/src/          # Express backend
  index.ts            # bootstrap + route mounting
  config.ts
  lib/               # prisma, email, imagekit, upload
  middleware/auth.ts # requireAuth, requireRole
  routes/            # one file per feature (auth.ts, docentes.ts, pagos.ts, ...)

backend/prisma/       # schema.prisma, seed.mjs, migrations
```

## Conventions

### Frontend

- Use the App Router with route groups: `(auth)` for public/auth pages (e.g. `(auth)/login`), `(dashboard)` for authenticated pages.
- Feature folder pattern: page under `src/app/(dashboard)/<modulo>/`, feature components under `src/components/<modulo>/`.
- Shared UI primitives live in `src/components/ui` (Button, Input, Modal, Select, Textarea, MultiStepForm, StepWizard). Build them with `class-variance-authority` + `tailwind-merge`, using `cn` from `@/lib/utils`.
- Naming: PascalCase for React components; kebab/camel for backend route files (e.g. `control-pagos.ts`, `docentes.ts`).
- Add `"use client"` only when the component needs interactivity/browser APIs.
- Fetch data via the wrappers in `src/lib/api.ts` (`api`, `apiUpload`). Auth token is read from the `session_token` cookie and sent as `Authorization: Bearer <token>`.
- Animation: `gsap` is installed as an approved exception to the no-animation-libraries preference — it powers `FoldText` (landing hero headline). Everything else animates with CSS/Tailwind or the existing rAF patterns (`PhotoRowsSection`, `CardSwap`); always respect `prefers-reduced-motion`.

### Backend

- One file per feature in `backend/src/routes/` (e.g. `docentes.ts`, `pagos.ts`).
- Every feature router must apply auth middleware:
  ```ts
  export const docentesRouter = Router();
  docentesRouter.use(requireAuth);
  ```
- Validate request bodies with zod (`safeParse`). On failure return `400` with `{ error: "Datos invalidos", details: parsed.error.flatten() }`.
- Wrap handler logic in try/catch; return Spanish error messages, e.g. `res.status(500).json({ error: "Error al obtener ..." })`.
- Create returns `201`; delete returns `204`.

### Data (Prisma)

- Schema lives in `backend/prisma/schema.prisma`.
- Use enums for states/roles (e.g. `UserRole`, `EstadoEstudiante`, `Turno`).
- Relations use `onDelete: Cascade` or `SetNull` as appropriate.
- Monetary fields are `Decimal`.

### Auth on the backend

- `requireAuth` verifies the JWT (jose) from the `Authorization: Bearer <token>` header and sets `req.user`.
- Use `requireRole(...roles)` for role-restricted routes.

### Formato y tarifa

- Dinero y fechas: `formatMoney`, `formatDate`, `formatDateTime` desde `src/lib/format.ts` (locale `es-NI`). No armar strings `C$ ...toLocaleString(...)` en paginas nuevas.
- Tarifa semanal: fuente unica `ConfiguracionGeneral.tarifaSemanal`. Backend: `getTarifaSemanal()` (`backend/src/lib/tarifa.ts`). Frontend: `fetchTarifaSemanal()` (`src/lib/tarifa.ts`). Ambos usan `DEFAULT_TARIFA_SEMANAL = 125` como respaldo si falta o es 0; no hardcodear 125 en otros lados.
- Listas del panel: campo de busqueda con `SearchInput` (`src/components/ui/SearchInput.tsx`).
- Confirmaciones destructivas: `confirmAction()` (`src/lib/confirm.ts`), nunca `window.confirm` directo.

### Tests

- Suite con `node:test`: `npm test` (glob `tests/*.test.mjs`).
- `tests/format.test.mjs` unitario; `tests/smoke.test.mjs` requiere backend/frontend arriba y omite lo que no pueda correr.
- Dejar el lint y el typecheck en verde antes de commitear.

### Git

- Conventional Commits: `feat:`, `fix:`, `chore:`, etc.
- All work on branch `dev`.

## Next.js version note

This Next.js version is modified from stock and may differ from the official docs. Before writing any frontend code, read the docs in `node_modules/next/dist/docs/`. In particular, slow client-side navigations require exporting `unstable_instant` from the route (see the AI hint in the docs index).
