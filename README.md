# ELC Las Flores - Sistema de Gestion Escolar

Aplicacion web full-stack para **The English Language Center - Las Flores - Masaya** (turno sabatino).

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4
- Express + TypeScript (`backend/`)
- Prisma ORM + PostgreSQL
- Sesion JWT (`jose` en backend, cookie `session_token` en frontend)
- React PDF para reportes y recibos

## Deployment

- Frontend: Vercel (deploys from the connected branch).
- Backend: Render via `backend/render.yaml` (deploys only from the `main` branch).
- All work happens on the `dev` branch; `main` is only for deployable merges.

## Modulos implementados

- Landing page publica con secciones institucionales, noticias y testimonios
- Login por roles (`SUPER_ADMIN`, `ADMIN`, `DOCENTE`, `ESTUDIANTE`) con recuperacion de contrasena y rate limiting en login/recuperacion
- Dashboard con resumen (estudiantes activos, docentes, ingresos del mes, pagos recientes) y accesos rapidos
- Estudiantes: alta/edicion en pasos, grupo automatico por nivel/turno, busqueda; asignacion de grupos
- Docentes: alta/edicion, busqueda y asignacion a grupos
- Pagos: semanales por sabado y mensuales por mes, registro por lote (transaccional), verificacion de pagos existentes, recibos PDF y busqueda
- Notas y asistencia por estudiante/grupo
- Contenido: noticias, testimonios (moderacion), comentarios y slides
- Reportes reales con filtros e impresion: control de pagos por bimestre (PDF), pagos, notas, constancia y asistencia
- Configuracion general (tarifa semanal/mensual, datos institucionales)

## Pruebas

```bash
npm test
```

- `tests/format.test.mjs`: pruebas unitarias de `formatMoney`, `formatDate` y `formatDateTime`.
- `tests/smoke.test.mjs`: reglas de negocio de pagos, lotes y docentes contra el backend, mas un E2E de Playwright del panel. Si el backend (`:4000`) o el frontend (`:3000`) no estan corriendo, los casos correspondientes se omiten en lugar de fallar.

`npm run lint` y `npm run typecheck` validan frontend y backend (`cd backend && npx tsc --noEmit`).

## Configuracion local

1. Instalar dependencias:

```bash
npm install
```

2. Copiar variables de entorno:

```bash
cp .env.example .env
```

3. Ajustar la URL de PostgreSQL en `.env` (hay una plantilla en `.env.example`).

4. Generar cliente Prisma y aplicar migraciones (todo vive en `backend/`):

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
```

5. Crear el usuario administrador inicial (opcional):

```bash
npm run db:seed-admin
```

6. Levantar el proyecto (frontend y backend en terminales separadas):

```bash
npm run dev          # frontend (puerto 3000)
cd backend && npm run dev   # backend (puerto 4000)
```

## Credenciales y seguridad

- Contrasenas hasheadas con `bcryptjs`
- Sesion JWT (`jose`) con cookie `session_token` y middleware de rutas privadas
- Rate limiting en memoria en login (8 intentos / 15 min) y recuperacion/restablecimiento (3 / 15 min)
- Validacion de cuerpos con `zod` y respuestas de error en JSON

## Tarifa semanal y formato

- La tarifa semanal vigente es `ConfiguracionGeneral.tarifaSemanal` (editable en `/configuracion`). El backend la lee con `getTarifaSemanal()` (`backend/src/lib/tarifa.ts`) y usa 125 como respaldo si no existe o esta en 0. El frontend la obtiene con `fetchTarifaSemanal()` (`src/lib/tarifa.ts`).
- Dinero y fechas se formatean con `formatMoney`, `formatDate` y `formatDateTime` de `src/lib/format.ts` (locale `es-NI`).

## Pendiente / deuda conocida

- Actualizacion mayor de Prisma (v8) pendiente de migrar.
- `npm audit` en backend reporta avisos dentro de la cadena de `prisma@6`.

## Variables de entorno

Frontend (`.env`):
- `DATABASE_URL`
- `JWT_SECRET`
- `FRONTEND_URL`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `BLOB_READ_WRITE_TOKEN`
- `NEXTAUTH_URL`, `NEXTAUTH_SECRET`
- `NEXT_PUBLIC_API_URL` (URL base del backend; por defecto `http://localhost:4000/api`)

Backend (`backend/.env`):
- `DATABASE_URL`, `JWT_SECRET`, `PORT`
