import { SetMetadata } from "@nestjs/common";

export const REQUIRED_PERMISSIONS_KEY = "kells:required_permissions";

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const BRANCH_PARAM_KEY = "kells:branch_param";

export const RequireBranchAccess = (paramName = "branchId") =>
  SetMetadata(BRANCH_PARAM_KEY, paramName);
