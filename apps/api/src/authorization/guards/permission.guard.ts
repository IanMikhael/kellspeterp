import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { TenantScopedRequest } from "../../tenant/tenant.guard";
import { AuthorizationService } from "../authorization.service";
import { BRANCH_PARAM_KEY, REQUIRED_PERMISSIONS_KEY } from "../decorators/require-permissions.decorator";

export interface AuthorizedRequest extends TenantScopedRequest {
  authz?: Awaited<ReturnType<AuthorizationService["resolveEffectiveAuthz"]>>;
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authzService: AuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Deny-by-default apabila metadata permission tidak dideklarasikan
    if (!required || required.length === 0) {
      throw new ForbiddenException("Permission metadata missing (deny-by-default)");
    }

    const req = context.switchToHttp().getRequest<AuthorizedRequest>();
    const tenantId = req.tenant?.id;
    const userId = req.user?.id;

    if (!tenantId || !userId) {
      throw new ForbiddenException("Tenant or user context missing");
    }

    const authz = await this.authzService.resolveEffectiveAuthz(tenantId, userId);
    req.authz = authz;

    const branchParam = this.reflector.getAllAndOverride<string | undefined>(
      BRANCH_PARAM_KEY,
      [context.getHandler(), context.getClass()],
    );
    const branchId = branchParam ? (req.params?.[branchParam] ?? req.query?.[branchParam]) : undefined;
    const normalizedBranchId = typeof branchId === "string" && branchId.length > 0 ? branchId : undefined;

    if (!this.authzService.hasPermission(authz, required, normalizedBranchId)) {
      throw new ForbiddenException("Insufficient permissions for requested scope");
    }

    return true;
  }
}
