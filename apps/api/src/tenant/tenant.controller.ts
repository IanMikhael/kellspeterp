import { Controller, Get, NotFoundException, Query, Req, UseGuards } from "@nestjs/common";
import { JwtAuthGuard } from "../auth/auth.guard";
import { TenantResolverService } from "./tenant-resolver.service";
import { TenantGuard, type TenantScopedRequest } from "./tenant.guard";
import type { ResolvedTenantDto } from "./dto/tenant.dto";

@Controller("v1/tenant")
export class TenantController {
  constructor(private readonly resolver: TenantResolverService) {}

  @Get("resolve")
  async resolve(@Query("host") host: string): Promise<ResolvedTenantDto> {
    const tenant = await this.resolver.resolveByHost(host || "");
    if (!tenant) {
      throw new NotFoundException("Tenant tidak ditemukan untuk hostname ini.");
    }
    return tenant;
  }

  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get("current")
  current(@Req() req: TenantScopedRequest): ResolvedTenantDto {
    if (!req.tenant) {
      throw new NotFoundException("Konteks tenant tidak tersedia.");
    }
    return req.tenant;
  }
}
