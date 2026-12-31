import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/auth.guard";
import { TenantGuard, type TenantScopedRequest } from "../tenant/tenant.guard";
import { AuthorizationService } from "./authorization.service";

@Controller("v1/authz")
export class AuthorizationController {
  constructor(private readonly authzService: AuthorizationService) {}

  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get("me")
  async getMyAuthz(@Req() req: TenantScopedRequest) {
    return this.authzService.resolveEffectiveAuthz(req.tenant!.id, req.user!.id);
  }
}
