# KELLS Pet ERP

SaaS ERP multi-tenant untuk klinik hewan, pet shop, grooming, dan pet hotel.

## Stack
- Monorepo: pnpm workspaces
- Frontend (BFF + UI): Next.js 16 (App Router)
- Backend (Modular Monolith): NestJS (TypeScript)
- Database & ORM: PostgreSQL + Prisma (dengan RLS)
- Auth & Storage: Supabase Auth & Storage

## Struktur
- `apps/web` — Next.js 16 App Router
- `apps/api` — NestJS TypeScript
- `packages/database` — Prisma schema & migrasi
- `packages/contracts` — Kontrak API / OpenAPI types
- `docs` — Dokumentasi produk & arsitektur
