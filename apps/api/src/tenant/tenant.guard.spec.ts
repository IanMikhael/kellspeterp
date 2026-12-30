import { ForbiddenException, UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { TenantGuard } from "./tenant.guard";
import type { PrismaService } from "../prisma/prisma.service";
import type { TenantResolverService } from "./tenant-resolver.service";

function makeCtx(headers: Record<string, string>, user?: Record<string, unknown>): ExecutionContext {
  const req = {
    user,
    header: (name: string) => headers[name.toLowerCase()],
  };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe("TenantGuard", () => {
  const mockPrisma = {
    authSession: { findUnique: jest.fn() },
  } as unknown as PrismaService;

  const mockResolver = {
    resolveByHost: jest.fn(),
    assertMembership: jest.fn(),
  } as unknown as TenantResolverService;

  const guard = new TenantGuard(mockPrisma, mockResolver);

  beforeEach(() => {
    delete process.env.INTERNAL_BFF_SECRET;
    jest.clearAllMocks();
  });

  it("menolak request tanpa user/sessionId", async () => {
    await expect(guard.canActivate(makeCtx({}))).rejects.toThrow(UnauthorizedException);
  });

  it("menolak sesi lama dengan tenantId NULL", async () => {
    (mockPrisma.authSession.findUnique as jest.Mock).mockResolvedValue({
      id: "s1",
      tenantId: null,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      guard.canActivate(makeCtx({ "x-kells-resolved-host": "satwa-bahagia.localhost" }, { id: "u1", sessionId: "s1" })),
    ).rejects.toThrow(ForbiddenException);
  });

  it("menolak replay sesi Tenant A pada hostname Tenant B", async () => {
    (mockPrisma.authSession.findUnique as jest.Mock).mockResolvedValue({
      id: "s1",
      tenantId: "tenant-a",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    (mockResolver.resolveByHost as jest.Mock).mockResolvedValue({
      id: "tenant-b",
      slug: "happy-paws",
      name: "Happy Paws Clinic",
      status: "active",
    });
    await expect(
      guard.canActivate(makeCtx({ "x-kells-resolved-host": "happy-paws.localhost" }, { id: "u1", sessionId: "s1" })),
    ).rejects.toThrow(ForbiddenException);
  });

  it("menolak forged internal BFF secret ketika INTERNAL_BFF_SECRET aktif", async () => {
    process.env.INTERNAL_BFF_SECRET = "super-secret-bff";
    await expect(
      guard.canActivate(makeCtx({ "x-kells-internal-secret": "wrong" }, { id: "u1", sessionId: "s1" })),
    ).rejects.toThrow(ForbiddenException);
  });

  it("mengizinkan akses jika sesi, hostname tenant, dan membership aktif cocok", async () => {
    (mockPrisma.authSession.findUnique as jest.Mock).mockResolvedValue({
      id: "s1",
      tenantId: "tenant-a",
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    (mockResolver.resolveByHost as jest.Mock).mockResolvedValue({
      id: "tenant-a",
      slug: "satwa-bahagia",
      name: "Klinik Satwa Bahagia",
      status: "active",
    });
    (mockResolver.assertMembership as jest.Mock).mockResolvedValue(undefined);

    const assertMembershipMock = jest.fn().mockResolvedValue(undefined);
    mockResolver.assertMembership = assertMembershipMock;
    const ok = await guard.canActivate(
      makeCtx({ "x-kells-resolved-host": "satwa-bahagia.localhost" }, { id: "u1", sessionId: "s1" }),
    );
    expect(ok).toBe(true);
    expect(assertMembershipMock).toHaveBeenCalledWith("tenant-a", "u1");
  });
});
