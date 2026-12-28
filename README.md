# ELC Las Flores - Sistema de Gestion Escolar

Aplicacion web full-stack para **The English Language Center - Las Flores - Masaya** (turno sabatino).

## Stack

- Next.js App Router + TypeScript + Tailwind CSS
- Prisma ORM + PostgreSQL
- NextAuth (credenciales con roles)
- React PDF / jsPDF para reportes y recibos

## Deployment

- Frontend: Vercel (deploys from the connected branch).
- Backend: Render via `backend/render.yaml` (deploys only from the `main` branch).
- All work happens on the `dev` branch; `main` is only for deployable merges.

## Modulos implementados (base inicial)

- Landing page publica con secciones institucionales y noticias
- Login y base de autenticacion por roles (`ADMIN`, `DOCENTE`, `ESTUDIANTE`)
- Dashboard con layout lateral y rutas por modulo
- Rutas de estudiantes, docentes, pagos, noticias, reportes y configuracion
- Esquema Prisma completo para estudiantes, docentes, admins, pagos, notas y noticias
- Estructura de reportes PDF lista para extender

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
- Sesion JWT con NextAuth
- Middleware para proteger rutas privadas

## Pendiente para produccion

- Carga de imagenes a Cloudinary/Supabase (la subida por blob ya esta implementada)
- Exportacion Excel/PDF completa para todos los reportes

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
