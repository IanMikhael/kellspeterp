BEGIN;

CREATE TYPE public.role_scope AS ENUM ('PLATFORM', 'TENANT');

ALTER TABLE public.tenant_memberships
  ADD CONSTRAINT uq_tenant_memberships_tenant_id_id UNIQUE (tenant_id, id);

CREATE TABLE public.roles (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code                 TEXT NOT NULL,
  name                 TEXT NOT NULL,
  scope                public.role_scope NOT NULL,
  all_branches_default BOOLEAN NOT NULL DEFAULT false,
  created_at           TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_roles_code UNIQUE (code),
  CONSTRAINT uq_roles_id_scope UNIQUE (id, scope)
);

CREATE TABLE public.permissions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code        TEXT NOT NULL,
  module      TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_permissions_code UNIQUE (code)
);

CREATE TABLE public.role_permissions (
  role_id       UUID NOT NULL,
  permission_id UUID NOT NULL,
  created_at    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role
    FOREIGN KEY (role_id) REFERENCES public.roles (id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT fk_role_permissions_permission
    FOREIGN KEY (permission_id) REFERENCES public.permissions (id)
    ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE TABLE public.membership_roles (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL,
  membership_id UUID NOT NULL,
  role_id       UUID NOT NULL,
  role_scope    public.role_scope NOT NULL DEFAULT 'TENANT',
  all_branches  BOOLEAN NOT NULL DEFAULT false,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT chk_membership_roles_tenant_only CHECK (role_scope = 'TENANT'),
  CONSTRAINT fk_membership_roles_membership
    FOREIGN KEY (tenant_id, membership_id)
    REFERENCES public.tenant_memberships (tenant_id, id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT fk_membership_roles_role_scope
    FOREIGN KEY (role_id, role_scope)
    REFERENCES public.roles (id, scope)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT uq_membership_roles_tenant_member_role
    UNIQUE (tenant_id, membership_id, role_id),
  CONSTRAINT uq_membership_roles_tenant_id_id
    UNIQUE (tenant_id, id)
);

CREATE INDEX idx_membership_roles_lookup
  ON public.membership_roles (tenant_id, membership_id, is_active);

CREATE TABLE public.membership_role_branches (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL,
  membership_role_id UUID NOT NULL,
  branch_id          UUID NOT NULL,
  is_active          BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT fk_mrb_membership_role
    FOREIGN KEY (tenant_id, membership_role_id)
    REFERENCES public.membership_roles (tenant_id, id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT fk_mrb_branch
    FOREIGN KEY (tenant_id, branch_id)
    REFERENCES public.branches (tenant_id, id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT uq_mrb_tenant_role_branch
    UNIQUE (tenant_id, membership_role_id, branch_id)
);

CREATE INDEX idx_mrb_lookup
  ON public.membership_role_branches (tenant_id, branch_id, is_active);

CREATE TABLE public.platform_user_roles (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supabase_user_id UUID NOT NULL,
  role_id          UUID NOT NULL,
  role_scope       public.role_scope NOT NULL DEFAULT 'PLATFORM',
  is_active        BOOLEAN NOT NULL DEFAULT true,
  created_at       TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT chk_platform_user_roles_platform_only CHECK (role_scope = 'PLATFORM'),
  CONSTRAINT fk_platform_user_roles_role_scope
    FOREIGN KEY (role_id, role_scope)
    REFERENCES public.roles (id, scope)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT uq_platform_user_roles_user_role
    UNIQUE (supabase_user_id, role_id)
);

CREATE INDEX idx_platform_user_roles_lookup
  ON public.platform_user_roles (supabase_user_id, is_active);

CREATE TRIGGER trg_roles_set_updated_at
  BEFORE UPDATE ON public.roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_permissions_set_updated_at
  BEFORE UPDATE ON public.permissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_membership_roles_set_updated_at
  BEFORE UPDATE ON public.membership_roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_mrb_set_updated_at
  BEFORE UPDATE ON public.membership_role_branches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_platform_user_roles_set_updated_at
  BEFORE UPDATE ON public.platform_user_roles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles FORCE ROW LEVEL SECURITY;
CREATE POLICY roles_select_app_runtime ON public.roles
  FOR SELECT TO app_runtime USING (true);

ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY permissions_select_app_runtime ON public.permissions
  FOR SELECT TO app_runtime USING (true);

ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions FORCE ROW LEVEL SECURITY;
CREATE POLICY role_permissions_select_app_runtime ON public.role_permissions
  FOR SELECT TO app_runtime USING (true);

ALTER TABLE public.membership_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY membership_roles_select_own ON public.membership_roles
  FOR SELECT TO app_runtime
  USING (
    tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.tenant_memberships tm
      JOIN public.tenants t ON t.id = tm.tenant_id
      WHERE tm.id = membership_roles.membership_id
        AND tm.tenant_id = membership_roles.tenant_id
        AND tm.supabase_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        AND tm.is_active = true
        AND t.status = 'active'
    )
  );

ALTER TABLE public.membership_role_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_role_branches FORCE ROW LEVEL SECURITY;
CREATE POLICY mrb_select_own ON public.membership_role_branches
  FOR SELECT TO app_runtime
  USING (
    tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    AND is_active = true
    AND EXISTS (
      SELECT 1
      FROM public.membership_roles mr
      JOIN public.tenant_memberships tm
        ON tm.id = mr.membership_id AND tm.tenant_id = mr.tenant_id
      JOIN public.tenants t ON t.id = tm.tenant_id
      JOIN public.branches b
        ON b.id = membership_role_branches.branch_id AND b.tenant_id = membership_role_branches.tenant_id
      WHERE mr.id = membership_role_branches.membership_role_id
        AND mr.tenant_id = membership_role_branches.tenant_id
        AND mr.is_active = true
        AND tm.supabase_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
        AND tm.is_active = true
        AND t.status = 'active'
        AND b.is_active = true
    )
  );

ALTER TABLE public.platform_user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_user_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_user_roles_select_own ON public.platform_user_roles
  FOR SELECT TO app_runtime
  USING (
    supabase_user_id = NULLIF(current_setting('app.user_id', true), '')::uuid
    AND is_active = true
  );

REVOKE ALL ON public.roles FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON public.permissions FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON public.role_permissions FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON public.membership_roles FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON public.membership_role_branches FROM PUBLIC, anon, authenticated, service_role, app_runtime;
REVOKE ALL ON public.platform_user_roles FROM PUBLIC, anon, authenticated, service_role, app_runtime;

GRANT SELECT ON public.roles TO app_runtime;
GRANT SELECT ON public.permissions TO app_runtime;
GRANT SELECT ON public.role_permissions TO app_runtime;
GRANT SELECT ON public.membership_roles TO app_runtime;
GRANT SELECT ON public.membership_role_branches TO app_runtime;
GRANT SELECT ON public.platform_user_roles TO app_runtime;

COMMIT;
