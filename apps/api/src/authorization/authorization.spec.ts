import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthorizationService } from "./authorization.service";
import type { EffectiveAuthzDto } from "./dto/authorization.dto";
import { BranchGuard } from "./guards/branch.guard";
import { PermissionGuard } from "./guards/permission.guard";

describe("AuthorizationService & Guards (K07.10)", () => {
  const service = new AuthorizationService({} as never);

  // Skenario Owner (all branches) sekaligus Veterinarian (HANYA BR-A1)
  const multiRoleAuthz: EffectiveAuthzDto = {
    tenantId: "tenant-a",
    membershipId: "mem-1",
    roles: [
      {
        code: "OWNER",
        name: "Owner",
        allBranches: true,
        branchIds: ["br-a1", "br-a2"],
        permissions: ["tenant.settings.read", "branch.read", "invoice.pay", "report.read"],
      },
      {
        code: "VETERINARIAN",
        name: "Veterinarian",
        allBranches: false,
        branchIds: ["br-a1"],
        permissions: ["branch.read", "medical_record.read", "medical_record.sign", "prescription.create"],
      },
    ],
    allowedBranches: [
      { id: "br-a1", code: "BR-A1", name: "Bandung" },
      { id: "br-a2", code: "BR-A2", name: "Cimahi" },
    ],
    effectivePermissions: [
      "branch.read",
      "invoice.pay",
      "medical_record.read",
      "medical_record.sign",
      "prescription.create",
      "report.read",
      "tenant.settings.read",
    ],
    clinicalMatrixStatus: "DRAFT_PENDING_VET_VALIDATION",
  };

  it("mengizinkan medical_record.sign pada BR-A1 tetapi menolak pada BR-A2 (no permission leakage)", () => {
    expect(service.hasPermission(multiRoleAuthz, ["medical_record.sign"], "br-a1")).toBe(true);
    expect(service.hasPermission(multiRoleAuthz, ["medical_record.sign"], "br-a2")).toBe(false);
    expect(service.hasPermission(multiRoleAuthz, ["invoice.pay"], "br-a2")).toBe(true);
  });

  it("menerapkan deny-by-default ketika requiredPermissions kosong", () => {
    expect(service.hasPermission(multiRoleAuthz, [], "br-a1")).toBe(false);
  });

  it("menolak akses cabang di luar allowedBranches (BR-B1 / cabang nonaktif)", () => {
    expect(service.hasBranchAccess(multiRoleAuthz, "br-a1")).toBe(true);
    expect(service.hasBranchAccess(multiRoleAuthz, "br-b1")).toBe(false);
  });

  it("PermissionGuard menolak request jika metadata permission tidak tersedia (deny-by-default)", async () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) } as unknown as Reflector;
    const guard = new PermissionGuard(reflector, service);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({}) }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it("BranchGuard menolak request jika branchId tidak termasuk allowedBranches", async () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue("branchId") } as unknown as Reflector;
    const mockAuthzService = {
      resolveEffectiveAuthz: jest.fn().mockResolvedValue(multiRoleAuthz),
      hasBranchAccess: service.hasBranchAccess.bind(service),
    } as unknown as AuthorizationService;

    const guard = new BranchGuard(reflector, mockAuthzService);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          tenant: { id: "tenant-a" },
          user: { id: "user-1" },
          params: { branchId: "br-b1" },
          query: {},
        }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it("BranchGuard mengizinkan request jika branchId termasuk allowedBranches", async () => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue("branchId") } as unknown as Reflector;
    const mockAuthzService = {
      resolveEffectiveAuthz: jest.fn().mockResolvedValue(multiRoleAuthz),
      hasBranchAccess: service.hasBranchAccess.bind(service),
    } as unknown as AuthorizationService;

    const guard = new BranchGuard(reflector, mockAuthzService);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          tenant: { id: "tenant-a" },
          user: { id: "user-1" },
          params: { branchId: "br-a1" },
          query: {},
        }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });
});
