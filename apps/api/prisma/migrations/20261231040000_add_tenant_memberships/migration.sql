-- Migration: 20261231040000_add_tenant_memberships (K06.09)
-- Non-destruktif & idempoten: tidak menyentuh data bisnis / fixtures K04.07

CREATE TABLE IF NOT EXISTS public.tenant_memberships (
  "id"               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"        UUID        NOT NULL REFERENCES public.tenants("id") ON DELETE RESTRICT,
  "supabase_user_id" UUID        NOT NULL,
  "is_active"        BOOLEAN     NOT NULL DEFAULT true,
  "created_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at"       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "uq_tenant_memberships_tenant_user" UNIQUE ("tenant_id", "supabase_user_id")
);

CREATE INDEX IF NOT EXISTS "idx_tenant_memberships_user"
  ON public.tenant_memberships("supabase_user_id");

CREATE INDEX IF NOT EXISTS "idx_tenant_memberships_tenant"
  ON public.tenant_memberships("tenant_id");

DROP TRIGGER IF EXISTS trg_tenant_memberships_updated_at ON public.tenant_memberships;
CREATE TRIGGER trg_tenant_memberships_updated_at
  BEFORE UPDATE ON public.tenant_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_memberships FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tenant_memberships FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.tenant_memberships FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.tenant_memberships FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.tenant_memberships FROM service_role;
  END IF;
END $$;

-- app_runtime HANYA boleh SELECT (tidak boleh INSERT, UPDATE, DELETE)
REVOKE ALL ON TABLE public.tenant_memberships FROM app_runtime;
GRANT SELECT ON TABLE public.tenant_memberships TO app_runtime;

DROP POLICY IF EXISTS tenant_memberships_runtime_select ON public.tenant_memberships;
CREATE POLICY tenant_memberships_runtime_select
  ON public.tenant_memberships
  FOR SELECT
  TO app_runtime
  USING (
    "tenant_id" = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    AND "supabase_user_id" = NULLIF(current_setting('app.user_id', true), '')::uuid
  );

-- Ikat sesi ke tenant tempat login (nullable agar backward-compatible; NULL ditolak TenantGuard)
ALTER TABLE public.auth_sessions
  ADD COLUMN IF NOT EXISTS "tenant_id" UUID REFERENCES public.tenants("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "idx_auth_sessions_tenant_id"
  ON public.auth_sessions("tenant_id");

-- Dedicated role dengan privilege minimum untuk lookup slug tenant
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tenant_resolver_definer') THEN
    CREATE ROLE tenant_resolver_definer NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT tenant_resolver_definer TO %I', current_user);
END $$;

GRANT USAGE ON SCHEMA public TO tenant_resolver_definer;
REVOKE ALL ON TABLE public.tenants FROM tenant_resolver_definer;
GRANT SELECT ("id", "slug", "name", "status") ON TABLE public.tenants TO tenant_resolver_definer;

DROP POLICY IF EXISTS tenants_resolver_definer_select ON public.tenants;
CREATE POLICY tenants_resolver_definer_select
  ON public.tenants
  FOR SELECT
  TO tenant_resolver_definer
  USING (true);

CREATE OR REPLACE FUNCTION public.resolve_tenant_by_slug(p_slug TEXT)
RETURNS TABLE (
  "id"     UUID,
  "slug"   TEXT,
  "name"   TEXT,
  "status" TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    t."id",
    t."slug"::text,
    t."name"::text,
    t."status"::text
  FROM public.tenants AS t
  WHERE LOWER(t."slug") = LOWER(btrim(p_slug))
  LIMIT 1;
$$;

-- Beri hak CREATE sementara hanya untuk transfer ownership fungsi, lalu cabut kembali
GRANT CREATE ON SCHEMA public TO tenant_resolver_definer;
ALTER FUNCTION public.resolve_tenant_by_slug(TEXT) OWNER TO tenant_resolver_definer;
REVOKE CREATE ON SCHEMA public FROM tenant_resolver_definer;

REVOKE ALL ON FUNCTION public.resolve_tenant_by_slug(TEXT) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION public.resolve_tenant_by_slug(TEXT) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION public.resolve_tenant_by_slug(TEXT) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON FUNCTION public.resolve_tenant_by_slug(TEXT) FROM service_role;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.resolve_tenant_by_slug(TEXT) TO app_runtime;
