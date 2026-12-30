# K06.09 — Tenant Subdomain Resolver & Secure Tenant Context

## 1. Arsitektur Tenant Routing
- Routing tenant menggunakan subdomain dari `TENANT_BASE_DOMAIN` (development: `localhost`).
- Contoh development:
  - Tenant A: `http://satwa-bahagia.localhost:3000` (`Klinik Satwa Bahagia`)
  - Tenant B: `http://happy-paws.localhost:3000` (`Happy Paws Clinic`)
- Request ke subdomain divalidasi di `apps/web/src/proxy.ts` dan diteruskan ke NestJS `GET /v1/tenant/resolve?host=<host>`.

## 2. Hostname Validation & Reserved Subdomains
- Normalisasi: lowercase, hapus port (`:\d+`), hapus trailing dot.
- Menolak malformed host (whitespace, `/`, `?`, `://`, multi-level subdomain tidak valid).
- Reserved subdomains (`www`, `api`, `admin`, `app`, `auth`, `static`, `cdn`, `mail`, `staging`, `dev`) mengembalikan HTTP 404.
- Backend tidak mempercayai header `X-Tenant-ID` atau `X-Forwarded-Host` dari klien publik.

## 3. RLS, `SECURITY DEFINER`, & Least Privilege
- Tabel `public.tenant_memberships` mengaktifkan `FORCE ROW LEVEL SECURITY`.
- Role `app_runtime` **hanya memiliki hak `SELECT`** berbasis `app.tenant_id` dan `app.user_id` (`INSERT`, `UPDATE`, `DELETE` ditolak).
- Fungsi `public.resolve_tenant_by_slug(TEXT)` dimiliki oleh dedicated role `tenant_resolver_definer` (`NOLOGIN NOINHERIT NOBYPASSRLS`) dengan `search_path = pg_catalog, public`, schema-qualified names, dan `REVOKE ALL FROM PUBLIC`.
- Sesi di `public.auth_sessions` memiliki kolom nullable `tenant_id UUID` (FK ke `public.tenants`).

## 4. Session Isolation & Development macOS
- Session cookie bersifat host-only (tanpa atribut `Domain=`).
- `Cache-Control: no-store, no-cache, must-revalidate, private` diterapkan pada `/dashboard` dan `/api/*`.
- Di macOS, `*.localhost` otomatis ter-resolve ke `127.0.0.1` / `::1` tanpa perlu mengedit `/etc/hosts`.
