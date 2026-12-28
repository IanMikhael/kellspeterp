# K05.08 — Supabase Authentication & Secure Session Management

## 1. Arsitektur Autentikasi (BFF + Opaque Session)

```text
Browser (Next.js UI)
   │  Cookie HttpOnly: kells_sid (32-byte CSPRNG opaque session ID)
   ▼
Next.js 16 BFF (src/proxy.ts + /api/auth/*)
   │  1. Validasi Origin (allowlist ALLOWED_ORIGINS)
   │  2. Tidak memegang credential PostgreSQL secara langsung
   │  3. Teruskan x-kells-session-id ke NestJS
   ▼
NestJS Core API (/v1/auth/*)
   │  1. Login, refresh (in-flight mutex), dan logout/revocation
   │  2. Enkripsi token AES-256-GCM (nonce unik 12-byte + auth tag 16-byte)
   │  3. Verifikasi JWT Supabase via JWKS (signature, iss, aud, exp, sub)
   ▼
Supabase Auth & PostgreSQL (tabel non-bisnis auth_sessions & auth_identities)
```

## 2. Pemetaan Username (`auth_identities`) & Penyimpanan Sesi (`auth_sessions`)

- **Username Login:** Case-insensitive & unik global (`LOWER(username)`), dipetakan ke `supabase_user_id` & `email` di tabel non-bisnis `auth_identities` (`FORCE RLS` khusus `app_runtime`). Pesan error seragam (`Username atau password salah.`) untuk mencegah *user enumeration*.

- **Session ID:** Cookie `kells_sid` menyimpan token acak mentah; database hanya menyimpan hash **SHA-256** (`session_id_hash`).
- **Token Encryption:** `access_token` dan `refresh_token` dienkripsi di NestJS menggunakan **AES-256-GCM** dengan IV/nonce acak 12-byte unik setiap enkripsi dan authentication tag 16-byte.
- **Least Privilege:** Akses `auth_sessions` dicabut dari `PUBLIC`, `anon`, dan `authenticated`. Hanya role `app_runtime` yang memiliki hak CRUD.
- **Race Condition Refresh:** `AuthService.refreshSessionWithLock` menggunakan *in-flight mutex* per `session_id_hash` agar request paralel tidak memicu refresh ganda.

## 3. Strategi Rotasi `SESSION_ENCRYPTION_KEY`

1. Buat key 32-byte baru (`openssl rand -hex 32`).
2. Simpan sebagai `SESSION_ENCRYPTION_KEY` baru dan pertahankan key lama sementara (jika ingin zero-downtime re-encryption), atau lakukan rotasi saat maintenance window (pengguna cukup login ulang).
3. Jangan pernah menyimpan key di repository Git.

## 4. Perbedaan Revokasi Sesi Aplikasi vs Masa Berlaku JWT Supabase

- **Jalur BFF (`x-kells-session-id`):** Saat logout, `revoked_at` langsung diisi di `auth_sessions` dan cookie dihapus. Replay cookie lama **langsung ditolak HTTP 401 seketika**.
- **Jalur Bearer JWT langsung:** Jika sebuah `access_token` Supabase bocor dan dipanggil langsung ke NestJS tanpa BFF, JWT tersebut tetap valid secara kriptografis hingga masa `exp`-nya habis. Oleh karena itu, `access_token` tidak pernah dikirim ke browser maupun disimpan di `localStorage`.

## 5. Strategi Cookie, CSRF & Redirect

- **Cookie:** `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` pada production, tanpa atribut `Domain` (*host-only*).
- **CSRF Protection:** Semua endpoint mutasi BFF (`POST /api/auth/login`, `/logout`, `/refresh`) wajib lolos validasi header `Origin` terhadap `ALLOWED_ORIGINS`.
- **Cache Control:** `src/proxy.ts` dan Route Handlers menyetel `Cache-Control: no-store, no-cache, must-revalidate, private`.
- **Open Redirect Protection:** Redirect pasca-login hanya mengizinkan path internal `/dashboard` atau `/dashboard/*`.
- **Next.js 16 `proxy.ts`:** Keberadaan cookie di `proxy.ts` bukan bukti sesi valid; verifikasi sesi penuh selalu dilakukan di server (`apps/web/src/app/dashboard/page.tsx`) ke NestJS `GET /v1/auth/me`.

## 6. Environment Variables

### `apps/api/.env`
- `SUPABASE_URL`: `https://<project-ref>.supabase.co`
- `SUPABASE_ANON_KEY`: publishable/anon key project Supabase
- `SESSION_ENCRYPTION_KEY`: 32-byte key (64 hex chars atau base64)

### `apps/web/.env.local`
- `API_INTERNAL_URL`: `http://localhost:3001`
- `ALLOWED_ORIGINS`: `http://localhost:3000`

## 7. Batasan Sebelum RBAC & Tenant Resolver

Endpoint `GET /v1/auth/me` hanya mengembalikan identitas aman (`userId`, `email`, `sessionExpiresAt`). Pengguna yang sudah terautentikasi **belum** memiliki akses ke data bisnis (`tenants`/`branches`) sebelum membership, RBAC, dan tenant resolver diimplementasikan.
