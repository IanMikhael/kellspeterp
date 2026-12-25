# K04.07 — Database Seeding & Development Fixtures

Dokumentasi seeding khusus environment **development/testing** untuk *KELLS Pet ERP* dengan `fixtures/demo-data.json` sebagai single source of truth.

## 1. Struktur Data Fixtures (Saat Ini)
- **Tenant A (`tnt-a`)**: Klinik Satwa Bahagia (`slug: satwa-bahagia`, `status: active`)
  - **Branch A1 (`br-a1`)**: Cabang Utama Bandung (`code: BR-A1`)
  - **Branch A2 (`br-a2`)**: Cabang Cimahi (`code: BR-A2`)
- **Tenant B (`tnt-b`)**: Happy Paws Clinic (`slug: happy-paws`, `status: active`)
  - **Branch B1 (`br-b1`)**: Cabang Utama Jakarta (`code: BR-B1`)

## 2. Dry-Run (Tanpa Menulis ke Database)
Jalankan: `pnpm db:seed:dry-run`

## 3. Menjalankan Seed Development
Pastikan `apps/api/.env.migrate` tersedia (ter-ignore Git), lalu jalankan:
`(set -a && source apps/api/.env.migrate && set +a && ALLOW_DEV_SEED=true ALLOWED_DEV_PROJECT_REFS="<dev-project-ref>" pnpm db:seed:dev)`

## 4. Idempotency & Production Protection
- UUID v5 deterministik dari ID fixture (`kells:tenant:<id>` dan `kells:branch:<tenantId>:<id>`).
- Berjalan di dalam satu `prisma.$transaction(...)` dengan deteksi konflik UUID, `slug`, dan `(tenant_id, code)`.
- Wajib `ALLOW_DEV_SEED=true` dan `ALLOWED_DEV_PROJECT_REFS` cocok dengan `DIRECT_URL`. Host `prod`/`production` otomatis ditolak.
- Tidak menggunakan `TRUNCATE`, `deleteMany`, atau destructive migration; CI tidak menjalankan seed.

## 5. Data Fixtures Tertunda (Pending Schema)
Tetap dipertahankan di `fixtures/demo-data.json` untuk tahap berikutnya: `users`, `customers`, `pets` (termasuk dua hewan bernama **Milo** dengan identitas berbeda hingga K10), `services`, `products`, `simulation`, dan `isolationExpectedResults`.
