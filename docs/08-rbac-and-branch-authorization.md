# K07.10 — Role-Based Access Control (RBAC) & Branch Authorization

## 1. Arsitektur RBAC
KELLS Pet ERP memisahkan secara tegas antara **role level platform (RunDev)** dan **role level tenant (klinik)**:
- **Platform-level (`platform_user_roles`):** hanya menerima `role_scope = 'PLATFORM'` (contoh: `SUPER_ADMIN`). Tidak memiliki akses otomatis ke data bisnis, rekam medis, inventory, maupun transaksi tenant.
- **Tenant-level (`membership_roles`):** hanya menerima `role_scope = 'TENANT'` dan terikat ke `tenant_memberships` melalui composite FK `(tenant_id, membership_id)`.
- **Per-Role-Assignment Branch Scope (`membership_role_branches`):** cakupan cabang melekat langsung pada masing-masing `membership_role_id`, mencegah *permission leakage* antar-cabang pada pengguna multi-role.

## 2. Permission Matrix (Draft — Menunggu Validasi Dokter Hewan)
> **Status:** `DRAFT_PENDING_VET_VALIDATION`. Kewenangan klinis (`medical_record.read`, `medical_record.sign`, `prescription.create`, `pharmacy.dispense`) merupakan rancangan awal dan belum divalidasi oleh dokter hewan.

Format permission: `<domain>.<resource>.<action>` atau `<domain>.<action>`.
- Tenant & Branch: `tenant.settings.read`, `tenant.settings.update`, `branch.read`, `user.manage`
- Klinis & Farmasi: `visit.create`, `medical_record.read`, `medical_record.sign`, `prescription.create`, `pharmacy.dispense`
- Kasir & Keuangan: `invoice.pay`, `refund.approve`, `report.read`
- Operasional: `inventory.read`, `inventory.adjust`, `grooming.manage`, `hotel.manage`

## 3. Authorization Flow (Deny-by-Default)
1. `JwtAuthGuard` — validasi autentikasi & sesi aktif.
2. `TenantGuard` — validasi tenant aktif, `session.tenant_id`, jalur BFF, dan membership aktif.
3. `PermissionGuard` — resolusi effective permissions langsung dari database dalam transaksi `app.tenant_id` & `app.user_id`. Menolak HTTP `403` jika metadata permission kosong atau izin tidak mencukupi.
4. `BranchGuard` — memvalidasi `branchId` terhadap daftar cabang aktif yang diizinkan.

## 4. Database Privileges & FORCE RLS
Seluruh 6 tabel RBAC baru (`roles`, `permissions`, `role_permissions`, `membership_roles`, `membership_role_branches`, `platform_user_roles`) menerapkan:
- `ENABLE ROW LEVEL SECURITY` dan `FORCE ROW LEVEL SECURITY`.
- `REVOKE ALL` dari `PUBLIC`, `anon`, `authenticated`, `service_role`, dan `app_runtime`.
- `GRANT SELECT` khusus ke `app_runtime` (tanpa hak tulis).

## 5. Pengujian
Jalankan `pnpm lint && pnpm typecheck && pnpm build && pnpm test`.
