-- Migration: add_auth_sessions (K05.08)
CREATE TABLE "auth_sessions" (
  "id"                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  "session_id_hash"   CHAR(64)     NOT NULL UNIQUE,
  "supabase_user_id"  UUID         NOT NULL,
  "email"             VARCHAR(255) NOT NULL,
  "access_token_enc"  TEXT         NOT NULL,
  "refresh_token_enc" TEXT         NOT NULL,
  "token_expires_at"  TIMESTAMPTZ  NOT NULL,
  "expires_at"        TIMESTAMPTZ  NOT NULL,
  "revoked_at"        TIMESTAMPTZ  NULL,
  "user_agent"        VARCHAR(255) NULL,
  "created_at"        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX "idx_auth_sessions_user"    ON "auth_sessions"("supabase_user_id");
CREATE INDEX "idx_auth_sessions_expires" ON "auth_sessions"("expires_at");

CREATE TRIGGER trg_auth_sessions_updated_at
  BEFORE UPDATE ON "auth_sessions"
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- RLS eksplisit tanpa ketergantungan pada app.tenant_id
ALTER TABLE "auth_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_sessions" FORCE ROW LEVEL SECURITY;

CREATE POLICY auth_sessions_app_runtime_all
  ON "auth_sessions"
  FOR ALL
  TO app_runtime
  USING (true)
  WITH CHECK (true);

-- Least privilege: cabut semua akses dari PUBLIC, anon, authenticated, service_role
REVOKE ALL ON TABLE "auth_sessions" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "auth_sessions" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "auth_sessions" FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE "auth_sessions" FROM service_role;
  END IF;
END $$;

-- Hanya app_runtime (NestJS AuthService) yang berwenang CRUD auth_sessions
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_sessions" TO app_runtime;
