# KELLS Pet ERP

SaaS ERP multi-tenant untuk klinik hewan, pet shop, grooming, dan pet hotel. Dibangun dengan fokus pada **maintainability, scalability, security, data integrity, dan konsistensi arsitektur**.

## Arsitektur & Technology Stack

- **Monorepo:** `pnpm` workspaces + Turborepo
- **Frontend (UI + BFF):** Next.js 16 App Router (`16.5.3`) + Tailwind CSS v4
- **Backend (Modular Monolith):** NestJS (`12.1.0`) TypeScript (CommonJS + Jest)
- **Shared Packages:** `@kells/shared` dan `@kells/config`
- **Database & ORM *(tahap berikutnya)*:** PostgreSQL + Prisma dengan Row-Level Security (RLS)
- **Auth & Storage *(tahap berikutnya)*:** Supabase Auth & Storage

## Prasyarat Environment

- **Node.js:** `22.22.2` (LTS) — lihat `.nvmrc`
- **pnpm:** `12.30.1` — dikunci melalui `packageManager` di `package.json`

## Struktur Folder

- `apps/web/` — Next.js 16 App Router (port `3000`)
- `apps/api/` — NestJS TypeScript Modular Monolith (port `3001`)
- `packages/config/` — Shared `tsconfig.base.json` (`@kells/config`)
- `packages/shared/` — Shared types & utilities (`@kells/shared`)
- `docs/` — Dokumentasi proyek (`01-scope.md`, `02-demo-data.md`, `03-development-guide.md`)
- `fixtures/` — Data fiktif terstruktur (`demo-data.json`)

## Instalasi & Menjalankan Lokal

```bash
pnpm install
pnpm dev
```

## Perintah Penting

| Perintah | Fungsi |
| :--- | :--- |
| `pnpm dev` | Menjalankan `@kells/web` (port `3000`) dan `@kells/api` (port `3001`) bersamaan |
| `pnpm build` | Build seluruh package & aplikasi melalui Turborepo |
| `pnpm lint` | Menjalankan ESLint (`apps/web`) dan oxlint (`apps/api`) |
| `pnpm typecheck` | Menjalankan pengecekan tipe TypeScript |
| `pnpm format` | Memformat kode dengan Prettier |

## Environment Variables

Jangan pernah menaruh credential asli di repository. Gunakan file template:
- Root: `.env.example`
- Frontend: `apps/web/.env.example` -> salin ke `apps/web/.env.local`
- Backend: `apps/api/.env.example` -> salin ke `apps/api/.env`

## Troubleshooting

- **`pnpm` tidak ditemukan:** Aktifkan Corepack dengan `corepack enable && corepack prepare pnpm@12.30.1 --activate`.
- **Error `Cannot find name LayoutProps`:** Pastikan script `typecheck` di `apps/web` menjalankan `next typegen && tsc --noEmit`.
- **Port `3000` / `3001` terpakai:** Cek dengan `lsof -i :3000` atau `lsof -i :3001`.

## Dokumentasi

- [Ruang Lingkup MVP](docs/01-scope.md)
- [Data Simulasi](docs/02-demo-data.md)
- [Panduan Development](docs/03-development-guide.md)
- [Panduan Kontribusi](CONTRIBUTING.md)
