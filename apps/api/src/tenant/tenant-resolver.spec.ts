import { BadRequestException, NotFoundException } from "@nestjs/common";
import { TenantResolverService } from "./tenant-resolver.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("TenantResolverService", () => {
  const mockPrisma = {
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  } as unknown as PrismaService;

  const service = new TenantResolverService(mockPrisma);

  beforeEach(() => {
    process.env.TENANT_BASE_DOMAIN = "localhost";
    jest.clearAllMocks();
  });

  it("mengembalikan subdomain valid untuk satwa-bahagia dan happy-paws", () => {
    expect(service.extractSubdomain("satwa-bahagia.localhost:3000")).toBe("satwa-bahagia");
    expect(service.extractSubdomain("HAPPY-PAWS.LOCALHOST:3000")).toBe("happy-paws");
  });

  it("mengembalikan null untuk base domain localhost", () => {
    expect(service.extractSubdomain("localhost:3000")).toBeNull();
  });

  it("menolak reserved subdomains (admin, api, www)", () => {
    expect(() => service.extractSubdomain("admin.localhost:3000")).toThrow(NotFoundException);
    expect(() => service.extractSubdomain("api.localhost:3000")).toThrow(NotFoundException);
    expect(() => service.extractSubdomain("www.localhost:3000")).toThrow(NotFoundException);
  });

  it("menolak malformed hostname dan multi-level subdomain", () => {
    expect(() => service.extractSubdomain("a.b.localhost:3000")).toThrow(BadRequestException);
    expect(() => service.extractSubdomain("evil.com")).toThrow(BadRequestException);
    expect(() => service.extractSubdomain("satwa-bahagia.localhost/evil")).toThrow(
      BadRequestException,
    );
  });
});
