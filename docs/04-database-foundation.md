# KELLS Pet ERP — K04.06 Fondasi Database PostgreSQL, Prisma & Supabase

> **Status:** Draf 2.0 (Rancangan Final — Menunggu Persetujuan sebelum Setup Prisma & Migration Awal)
> **Cakupan K04.06:** Hanya tabel fondasi (`tenants` dan `branches`), strategi RLS & database roles, konfigurasi Prisma di `apps/api`, integrasi `/health/ready`, dan rencana integration testing. Tidak mencakup modul bisnis (autentikasi, dashboard, rekam medis, inventory, billing, grooming, pet hotel).

---

## 1. ERD Awal (Fondasi Multi-Tenant & Multi-Branch)

```text
tenants (1) ──────< branches (N)
  id (PK, UUID)       id (PK, UUID)
  slug (UNIQUE)       tenant_id (FK -> tenants.id, NOT NULL)
  name                code (VARCHAR(32))
  status              name (VARCHAR(150))
  created_at          is_active (BOOLEAN, default true)
  updated_at          created_at (TIMESTAMPTZ)
                      updated_at (TIMESTAMPTZ)
                      UNIQUE (tenant_id, code)
                      UNIQUE (tenant_id, id)
                      INDEX (tenant_id, is_active)
```

### Keselarasan dengan Data Simulasi (`docs/02-demo-data.md`)
- **Tenant A:** `satwa-bahagia` (Klinik Satwa Bahagia) → 2 cabang (`br-a1` Bandung, `br-a2` Cimahi).
- **Tenant B:** `happy-paws` (Happy Paws Clinic) → 1 cabang (`br-b1` Jakarta).

---

## 2. Konvensi Skema, Integritas Data & Konsistensi `updated_at`

- **Naming convention:** `snake_case`, jamak untuk nama tabel (`tenants`, `branches`), tunggal untuk kolom (`tenant_id`, `created_at`).
- **Primary key & otorisasi:** `UUID` (`gen_random_uuid()`) dipakai untuk mencegah enumerasi ID berurutan, namun **UUID bukan pengganti authorization**. Setiap akses data tetap wajib diverifikasi oleh RBAC/permission di backend dan policy RLS di database.
- **Foreign key tenant-scoped:** Semua tabel domain di tahap berikutnya wajib membawa `tenant_id` dan menggunakan **composite FK `(tenant_id, <entity>_id)`** saat mereferensikan entitas tenant lain agar referensi silang antar-tenant ditolak langsung di level PostgreSQL.
- **Audit timestamp & konsistensi `updated_at`:**
  - Seluruh tabel memakai `TIMESTAMPTZ` (UTC) untuk `created_at` dan `updated_at`.
  - Meskipun Prisma mendukung `@updatedAt`, **database trigger wajib dipasang** (`BEFORE UPDATE`) agar `updated_at` tetap konsisten bahkan ketika perubahan dilakukan di luar Prisma (SQL manual, script, atau proses eksternal):
    ```sql
    CREATE OR REPLACE FUNCTION set_updated_at()
    RETURNS TRIGGER AS $$
    BEGIN
      NEW.updated_at = now();
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
    ```
- **Constraint penghapusan:** `ON DELETE RESTRICT` pada relasi `tenants -> branches` untuk mencegah penghapusan tenant secara tidak sengaja.

---

## 3. Strategi Isolasi Tenant, RLS & Transaction-Local Context

### 3.1 Transaction-Local Context (Anti Kebocoran Connection Pooling)
- Karena Supabase menggunakan **connection pooling**, session-level setting (`SET app.tenant_id = ...`) berisiko bocor antar-request.
- Oleh karena itu, seluruh query tenant-scoped **wajib** dijalankan di dalam **Prisma interactive transaction** (`prisma.$transaction(...)`) dengan **transaction-local setting** menggunakan parameterized `set_config`:
  ```sql
  SELECT set_config('app.tenant_id', $1, true);
  ```
- Parameter ketiga (`true`) memastikan nilai `app.tenant_id` hanya berlaku selama transaksi berlangsung dan otomatis ter-reset ketika transaksi berakhir (`COMMIT`/`ROLLBACK`).

### 3.2 Evaluasi `FORCE ROW LEVEL SECURITY`
- Secara default di PostgreSQL, **pemilik tabel (*table owner*)** melewati policy RLS kecuali `FORCE ROW LEVEL SECURITY` diaktifkan.
- **Keputusan:** Aktifkan **`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`** **dan** **`ALTER TABLE ... FORCE ROW LEVEL SECURITY;`** pada seluruh tabel tenant-scoped (`tenants`, `branches`, dan tabel bisnis berikutnya).
- Dengan demikian, bahkan koneksi yang tidak sengaja memiliki kepemilikan tabel tetap tunduk pada policy RLS (kecuali role `SUPERUSER` atau `BYPASSRLS` yang memang dibatasi hanya untuk migration/maintenance).

### 3.3 Definisi RLS Eksplisit per Tabel

#### Tabel `tenants` (menggunakan kolom `id`)
```sql
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants FORCE ROW LEVEL SECURITY;

CREATE POLICY tenants_isolation_select ON tenants
  FOR SELECT
  TO app_runtime
  USING (id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

CREATE POLICY tenants_isolation_update ON tenants
  FOR UPDATE
  TO app_runtime
  USING (id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
```
*(Operasi `INSERT` dan `DELETE` pada `tenants` tidak diberikan ke `app_runtime` pada tahap ini karena provisioning tenant ditangani oleh mekanisme Super Admin / privileged workflow terpisah.)*

#### Tabel `branches` (menggunakan kolom `tenant_id`)
```sql
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;

CREATE POLICY branches_isolation_all ON branches
  FOR ALL
  TO app_runtime
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
```
*(Jika `app.tenant_id` kosong atau tidak diset, `NULLIF(..., '')::uuid` menghasilkan `NULL` sehingga query `SELECT` mengembalikan `0` baris dan operasi tulis ditolak.)*

---

## 4. Isolasi Antar-Cabang (Multi-Branch)

- **Isolasi tenant TIDAK otomatis memberikan isolasi cabang.**
- RLS level database pada fondasi ini mengunci batas **antar-tenant**.
- Isolasi **antar-cabang** (seperti skenario `ISO-03` di `docs/02-demo-data.md` di mana `usr-a2-csh` di `br-a2` ditolak membayar `inv-a-001` di `br-a1`) akan ditegakkan di **lapisan backend (NestJS)** berdasarkan:
  1. **Membership cabang** pengguna (daftar `branch_id` yang ditugaskan).
  2. **Role & permission** pengguna (contoh: `OWNER` dapat mengakses seluruh cabang dalam tenantnya, sedangkan `CASHIER` hanya cabang yang ditugaskan).
  3. Setiap query operasional wajib memvalidasi `branch_id` yang diizinkan, bukan mempercayai `branch_id` dari payload klien.

---

## 5. Database Roles, Least Privilege & Pengamanan Supabase

### 5.1 Pemisahan Koneksi & Role
| Koneksi | Env Var | Role PostgreSQL | Tujuan | Kebijakan Akses |
| :--- | :--- | :--- | :--- | :--- |
| **Migration / DDL** | `DIRECT_URL` | `postgres` (privileged) | `prisma migrate deploy` | **Tidak tersedia** di environment runtime API (`apps/api`). |
| **Runtime API** | `DATABASE_URL` | `app_runtime` | Query runtime NestJS via Supabase Pooler | Bukan superuser, bukan owner tabel, `NOBYPASSRLS`, privilege minimum. |

### 5.2 Prinsip Least Privilege untuk `app_runtime`
- `app_runtime` dibuat dengan atribut `NOINHERIT`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, **`NOBYPASSRLS`**, dan **bukan pemilik tabel**.
- Hanya diberikan hak `USAGE` pada schema `public`, `SELECT, UPDATE` pada `tenants`, serta `SELECT, INSERT, UPDATE` pada `branches` (tanpa `DELETE` atau `TRUNCATE` bawaan).
- **Verifikasi pooler Supabase:** Sebelum dipakai di runtime API, kita wajib memverifikasi bahwa custom role `app_runtime` dapat melakukan autentikasi melalui metode koneksi & Supabase Pooler (Transaction Pooler / Supavisor) yang dipilih dengan format username yang sesuai (misalnya `app_runtime.<project-ref>`).

### 5.3 Pembatasan Role Bawaan Supabase (`anon` & `authenticated`)
- Karena akses data ERP melewati **backend NestJS** (bukan query langsung dari browser ke PostgREST/Supabase Data API), role bawaan `anon` dan `authenticated` **tidak boleh** memiliki akses langsung ke tabel `public.tenants` dan `public.branches`:
  ```sql
  REVOKE ALL ON TABLE tenants FROM anon, authenticated;
  REVOKE ALL ON TABLE branches FROM anon, authenticated;
  ```
- Seluruh akses klien tetap melalui API NestJS yang sudah terotorisasi.

---

## 6. Strategi Tenant Provisioning & Super Admin

- Pembuatan tenant baru (`tenant.create`) adalah operasi lintas-tenant yang **tidak boleh** memaksa `app_runtime` memiliki hak `BYPASSRLS` atau `INSERT` bebas ke `tenants`.
- Strategi yang disiapkan untuk tahap berikutnya:
  - **Pendekatan terisolasi:** Gunakan *dedicated provisioning service/script* atau fungsi PostgreSQL `SECURITY DEFINER` yang teraudit ketat (dengan `search_path` tetap, validasi input, dan logging audit).
  - Dengan demikian, **runtime API harian tetap berjalan tanpa privilege berlebihan**.

---

## 7. Strategi Migration & Rencana Pengujian

### 7.1 Migration Version-Controlled
- Seluruh perubahan skema, trigger `updated_at`, pembuatan/grant role (jika dikelola via SQL terkontrol), RLS policy, dan pencabutan akses `anon`/`authenticated` wajib tercatat di `apps/api/prisma/migrations/`.
- Dilarang menggunakan `prisma migrate reset` atau `prisma db push` di environment bersama tanpa persetujuan eksplisit.

### 7.2 Rencana Pengujian K04.06
1. **Unit Test (GitHub Actions CI — tanpa DB pribadi):**
   - `GET /health/live` tetap `200 OK` tanpa ketergantungan database.
   - `GET /health/ready` mengembalikan `200 OK` saat DB tersedia dan `503 Service Unavailable` saat DB gagal dijangkau (menggunakan mock `PrismaService` di unit test).
2. **Integration Test RLS (PostgreSQL khusus testing, bukan mock):**
   - Dijalankan terhadap database PostgreSQL khusus testing memakai role **`app_runtime`**:
     - **Tanpa tenant context:** `SELECT` mengembalikan `0` baris; `INSERT`/`UPDATE` ditolak.
     - **Akses silang tenant:** dengan `app.tenant_id = tnt-a`, data `tnt-b` tidak terlihat.
     - **Tulis lintas tenant:** `INSERT` ke `branches` dengan `tenant_id = tnt-b` saat konteks `app.tenant_id = tnt-a` ditolak RLS (`WITH CHECK`).
     - **Composite foreign key:** menolak referensi cabang lintas tenant di level PostgreSQL.
     - **Kebocoran context antar-transaksi:** transaksi kedua tanpa `set_config` di koneksi pool yang sama tidak mewarisi `app.tenant_id` dari transaksi pertama.
     - **Trigger `updated_at`:** `UPDATE` SQL langsung tanpa Prisma tetap memperbarui `updated_at`.