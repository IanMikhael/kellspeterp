export interface EffectiveBranchDto {
  id: string;
  code: string;
  name: string;
}

export interface EffectiveRoleDto {
  code: string;
  name: string;
  allBranches: boolean;
  branchIds: string[];
  permissions: string[];
}

export interface EffectiveAuthzDto {
  tenantId: string;
  membershipId: string;
  roles: EffectiveRoleDto[];
  allowedBranches: EffectiveBranchDto[];
  effectivePermissions: string[];
  clinicalMatrixStatus: "DRAFT_PENDING_VET_VALIDATION";
}
