export interface EffectiveBranch {
  id: string;
  code: string;
  name: string;
}

export interface EffectiveRole {
  code: string;
  name: string;
  allBranches: boolean;
  branchIds: string[];
  permissions: string[];
}

export interface EffectiveAuthz {
  tenantId: string;
  membershipId: string;
  roles: EffectiveRole[];
  allowedBranches: EffectiveBranch[];
  effectivePermissions: string[];
  clinicalMatrixStatus: "DRAFT_PENDING_VET_VALIDATION";
}

export function hasPermission(
  authz: EffectiveAuthz | null | undefined,
  requiredPermissions: string[],
  branchId?: string,
): boolean {
  if (!authz || requiredPermissions.length === 0) return false;

  const applicableRoles = branchId
    ? authz.roles.filter((r) => r.allBranches || r.branchIds.includes(branchId))
    : authz.roles;

  const granted = new Set<string>();
  for (const r of applicableRoles) {
    for (const p of r.permissions) granted.add(p);
  }

  return requiredPermissions.every((perm) => granted.has(perm));
}

export function hasBranchAccess(
  authz: EffectiveAuthz | null | undefined,
  branchId: string,
): boolean {
  if (!authz) return false;
  return authz.allowedBranches.some((b) => b.id === branchId);
}
