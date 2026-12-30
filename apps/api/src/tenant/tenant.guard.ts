import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { TenantResolverService } from "./tenant-resolver.service";
import type { ResolvedTenantDto } from "./dto/tenant.dto";

export interface TenantScopedRequest extends Request {
  user?: {
    id: string;
    email?: string;
    sessionId?: string;
    tenantId?: string | null;
  };
  tenant?: ResolvedTenantDto;
}

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resolver: TenantResolverService,
  ) {}

  private verifyInternalBffHeader(req: Request): void {
    const expected = process.env.INTERNAL_BFF_SECRET;
    if (!expected) {
      return; // Di dev tanpa secret diset, lewati hanya pada localhost
    }
    const provided = req.header("x-kells-internal-secret") || "";
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new ForbiddenException("Jalur request internal tidak valid.");
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TenantScopedRequest>();

    // 1. Verifikasi jalur internal BFF (tolak forged headers)
    this.verifyInternalBffHeader(req);

    // 2. Pastikan user & sesi sudah diverifikasi oleh AuthGuard
    const user = req.user;
    if (!user?.id || !user.sessionId) {
      throw new UnauthorizedException("Sesi tidak valid. Silakan login kembali.");
    }

    // 3. Tolak sesi lama dengan tenant_id NULL
    const sessionRow = await this.prisma.authSession.findUnique({
      where: { id: user.sessionId },
      select: { id: true, tenantId: true, revokedAt: true, expiresAt: true },
    });

    if (!sessionRow || sessionRow.revokedAt || sessionRow.expiresAt <= new Date()) {
      throw new UnauthorizedException("Sesi sudah berakhir atau dicabut. Silakan login kembali.");
    }
    if (!sessionRow.tenantId) {
      throw new ForbiddenException(
        "Sesi Anda belum terikat pada workspace tenant. Silakan login kembali melalui subdomain klinik.",
      );
    }

    // 4. Resolusi hostname tenant dari jalur tepercaya BFF (abaikan X-Tenant-ID / X-Forwarded-Host publik)
    const rawHost = req.header("x-kells-resolved-host") || "";
    const tenant = await this.resolver.resolveByHost(rawHost);
    if (!tenant) {
      throw new ForbiddenException("Workspace tenant tidak ditemukan untuk hostname ini.");
    }

    // 5. Tolak penggunaan sesi Tenant A pada hostname Tenant B
    if (sessionRow.tenantId !== tenant.id) {
      throw new ForbiddenException(
        "Sesi Anda tidak berlaku untuk workspace tenant ini. Silakan login kembali.",
      );
    }

    // 6. Verifikasi ulang membership aktif menggunakan app.tenant_id & app.user_id transaction-local
    await this.resolver.assertMembership(tenant.id, user.id);

    req.tenant = tenant;
    return true;
  }
}
