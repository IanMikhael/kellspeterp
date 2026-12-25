# KELLS Pet ERP — Panduan Development Lokal

## 1. Versi Environment Standar
- **Node.js:** `24.24.0` (LTS)
- **pnpm:** `12.30.1`
- **OS Acuan:** macOS (Apple Silicon / Intel)

## 2. Setup Awal
```bash
git clone [https://github.com/IanMikhael/kellspeterp.git](https://github.com/IanMikhael/kellspeterp.git)
cd kellspeterp
pnpm install --frozen-lockfile
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

## 3. Alur Harian Development
```bash
pnpm dev
```
- Frontend (`@kells/web`): `http://localhost:3000`
- Backend (`@kells/api`): `http://localhost:3001`

## 4. Pemeriksaan Sebelum Commit / PR
```bash
pnpm typecheck
pnpm lint
pnpm build
```

## 5. Aturan Environment Variables
1. **Publik (`NEXT_PUBLIC_*`)**: hanya untuk nilai yang aman terlihat di browser.
2. **Server-only**: URL database, `SUPABASE_SERVICE_ROLE_KEY`, secret cookie, dan konfigurasi internal backend tidak boleh diawali `NEXT_PUBLIC_`.
3. File `.env`, `.env.local`, dan `.env.*` wajib diabaikan oleh `.gitignore`.

## 6. Continuous Integration & Health Check (K03.05)

### GitHub Actions CI
Workflow berada di `.github/workflows/ci.yml` dan berjalan otomatis pada setiap `push` serta `pull_request` ke branch `main`:
1. Menggunakan `contents: read` (permission minimal) dan tanpa secret.
2. Menggunakan `pnpm install --frozen-lockfile` dengan caching dependency.
3. Menjalankan `pnpm lint`, `pnpm typecheck`, `pnpm build`, dan `pnpm test`.

### Backend Health Check
- `GET /health/live` — liveness check (NaNNaNNaN