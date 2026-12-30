import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthorizationService } from "../authorization.service";
import { BRANCH_PARAM_KEY } from "../decorators/require-permissions.decorator";
import type { AuthorizedRequest } from "./permission.guard";

@Injectable()
export class BranchGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authzService: AuthorizationService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthorizedRequest>();
    const paramName =
      this.reflector.getAllAndOverride<string | undefined>(BRANCH_PARAM_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? "branchId";

    const rawBranchId = req.params?.[paramName] ?? req.query?.[paramName];
    if (typeof rawBranchId !== "string" || rawBranchId.length === 0) {
      throw new ForbiddenException("Branch context required");
    }

    const tenantId = req.tenant?.id;
    const userId = req.user?.id;
    if (!tenantId || !userId) {
      throw new ForbiddenException("Tenant or user context missing");
    }

    const authz = req.authz ?? (await this.authzService.resolveEffectiveAuthz(tenantId, userId));
    req.authz = authz;

    if (!this.authzService.hasBranchAccess(authz, rawBranchId)) {
      throw new ForbiddenException("Access to requested branch denied");
    }

    return true;
  }
}
