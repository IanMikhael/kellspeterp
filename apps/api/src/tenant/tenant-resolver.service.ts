import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { ResolvedTenantDto } from "./dto/tenant.dto";

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "auth",
  "static",
  "cdn",
  "mail",
  "staging",
  "dev",
]);

const SUBDOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

@Injectable()
export class TenantResolverService {
  constructor(private readonly prisma: PrismaService) {}

  getBaseDomain(): string {
    return (process.env.TENANT_BASE_DOMAIN || "localhost").trim().toLowerCase();
  }

  extractSubdomain(rawHost: string): string | null {
    if (!rawHost || typeof rawHost !== "string") {
      throw new BadRequestException("Hostname tidak valid.");
    }

    const trimmed = rawHost.trim().toLowerCase();
    if (
      trimmed.includes("/") ||
      trimmed.includes("?") ||
      trimmed.includes("://") ||
      /\s/.test(trimmed)
    ) {
      throw new BadRequestException("Format hostname tidak valid.");
    }

    const host = trimmed.replace(/:\d+$/, "").replace(/\.$/, "");
    const base = this.getBaseDomain();

    if (host === base || host === "127.0.0.1") {
      return null;
    }

    const suffix = `.${base}`;
    if (!host.endsWith(suffix)) {
      throw new BadRequestException("Hostname tidak berada di bawah base domain yang diizinkan.");
    }

    const subdomain = host.slice(0, -suffix.length);
    if (!subdomain || subdomain.includes(".") || !SUBDOMAIN_LABEL_RE.test(subdomain)) {
      throw new BadRequestException("Format subdomain tidak valid.");
    }

    if (RESERVED_SUBDOMAINS.has(subdomain)) {
      throw new NotFoundException("Subdomain dicadangkan dan bukan workspace tenant.");
    }

    return subdomain;
  }

  async resolveByHost(rawHost: string): Promise<ResolvedTenantDto | null> {
    const slug = this.extractSubdomain(rawHost);
    if (!slug) {
      return null;
    }
    return this.resolveBySlug(slug);
  }

  async resolveBySlug(slug: string): Promise<ResolvedTenantDto> {
    const normalized = slug.trim().toLowerCase();
    if (!SUBDOMAIN_LABEL_RE.test(normalized) || RESERVED_SUBDOMAINS.has(normalized)) {
      throw new NotFoundException("Tenant tidak ditemukan.");
    }

    const rows = await this.prisma.$queryRaw<ResolvedTenantDto[]>`
      SELECT id, slug, name, status
      FROM public.resolve_tenant_by_slug(${normalized})
    `;

    const tenant = rows[0];
    if (!tenant || tenant.status.toLowerCase() !== "active") {
      throw new NotFoundException("Tenant tidak ditemukan atau tidak aktif.");
    }

    return tenant;
  }

  async assertMembership(tenantId: string, supabaseUserId: string): Promise<void> {
    const rows = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${supabaseUserId}, true)`;
      return tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM public.tenant_memberships
        WHERE tenant_id = ${tenantId}::uuid
          AND supabase_user_id = ${supabaseUserId}::uuid
          AND is_active = true
        LIMIT 1
      `;
    });

    if (!rows[0]) {
      throw new ForbiddenException("Anda tidak memiliki akses aktif ke workspace tenant ini.");
    }
  }
}
