import { ForbiddenException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import type { EffectiveAuthzDto, EffectiveBranchDto, EffectiveRoleDto } from "./dto/authorization.dto";

@Injectable()
export class AuthorizationService {
  constructor(private readonly prisma: PrismaService) {}

  async resolveEffectiveAuthz(tenantId: string, userId: string): Promise<EffectiveAuthzDto> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      await tx.$executeRaw`SELECT set_config('app.user_id', ${userId}, true)`;

      const membership = await tx.tenantMembership.findFirst({
        where: {
          tenantId,
          supabaseUserId: userId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!membership) {
        throw new ForbiddenException("Active tenant membership required");
      }

      const activeBranches = await tx.branch.findMany({
        where: { tenantId, isActive: true },
        select: { id: true, code: true, name: true },
        orderBy: { code: "asc" },
      });

      const activeBranchMap = new Map<string, EffectiveBranchDto>(
        activeBranches.map((b) => [b.id, b]),
      );

      const assignments = await tx.membershipRole.findMany({
        where: {
          tenantId,
          membershipId: membership.id,
          isActive: true,
          roleScope: "TENANT",
        },
        include: {
          role: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
          branches: {
            where: { isActive: true },
            select: { branchId: true },
          },
        },
      });

      const roles: EffectiveRoleDto[] = assignments.map((mr) => {
        const assignedBranchIds = mr.allBranches
          ? activeBranches.map((b) => b.id)
          : mr.branches.map((b) => b.branchId).filter((id) => activeBranchMap.has(id));

        return {
          code: mr.role.code,
          name: mr.role.name,
          allBranches: mr.allBranches,
          branchIds: Array.from(new Set(assignedBranchIds)),
          permissions: mr.role.permissions.map((rp) => rp.permission.code),
        };
      });

      const allowedBranchIds = new Set<string>();
      const effectivePermissions = new Set<string>();
      for (const r of roles) {
        for (const bId of r.branchIds) allowedBranchIds.add(bId);
        for (const p of r.permissions) effectivePermissions.add(p);
      }

      return {
        tenantId,
        membershipId: membership.id,
        roles,
        allowedBranches: activeBranches.filter((b) => allowedBranchIds.has(b.id)),
        effectivePermissions: Array.from(effectivePermissions).sort(),
        clinicalMatrixStatus: "DRAFT_PENDING_VET_VALIDATION",
      };
    });
  }

  /**
   * Evaluasi ketat per-role-assignment:
   * - Jika branchId diberikan, permission HARUS berasal dari role assignment yang juga mencakup branchId tsb.
   * - Jika branchId tidak diberikan (tenant-level), permission harus ada di salah satu role assignment aktif.
   */
  hasPermission(
    authz: EffectiveAuthzDto,
    requiredPermissions: string[],
    branchId?: string,
  ): boolean {
    if (requiredPermissions.length === 0) return false; // deny-by-default

    const applicableRoles = branchId
      ? authz.roles.filter((r) => r.allBranches || r.branchIds.includes(branchId))
      : authz.roles;

    const granted = new Set<string>();
    for (const r of applicableRoles) {
      for (const p of r.permissions) granted.add(p);
    }

    return requiredPermissions.every((perm) => granted.has(perm));
  }

  hasBranchAccess(authz: EffectiveAuthzDto, branchId: string): boolean {
    return authz.allowedBranches.some((b) => b.id === branchId);
  }
}
