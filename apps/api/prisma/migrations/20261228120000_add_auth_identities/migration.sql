-- Migration: add_auth_identities (K05.08 - username login mapping)
CREATE TABLE "auth_identities" (
  "id"               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  "supabase_user_id" UUID         NOT NULL UNIQUE,
  "username"         VARCHAR(64)  NOT NULL,
  "email"            VARCHAR(255) NOT NULL,
  "is_active"        BOOLEAN      NOT NULL DEFAULT true,
  "created_at"       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX "uq_auth_identities_username_lower" ON "auth_identities"(LOWER("username"));
CREATE INDEX "idx_auth_identities_email_lower" ON "auth_identities"(LOWER("email"));

CREATE TRIGGER trg_auth_identities_updated_at
  BEFORE UPDATE ON "auth_identities"
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

ALTER TABLE "auth_identities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auth_identities" FORCE ROW LEVEL SECURITY;

CREATE POLICY auth_identities_app_runtime_all
  ON "auth_identities"
  FOR ALL
  TO app_runtime
  USING (true)
  WITH CHECK (true);

REVOKE ALL ON TABLE "auth_identities" FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "auth_identities" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "auth_identities" FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE "auth_identities" FROM service_role;
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "auth_identities" TO app_runtime;
