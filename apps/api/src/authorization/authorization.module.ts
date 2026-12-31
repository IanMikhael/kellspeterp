import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PrismaModule } from "../prisma/prisma.module";
import { TenantModule } from "../tenant/tenant.module";
import { AuthorizationController } from "./authorization.controller";
import { AuthorizationService } from "./authorization.service";
import { BranchGuard } from "./guards/branch.guard";
import { PermissionGuard } from "./guards/permission.guard";

@Module({
  imports: [PrismaModule, AuthModule, TenantModule],
  controllers: [AuthorizationController],
  providers: [AuthorizationService, PermissionGuard, BranchGuard],
  exports: [AuthorizationService, PermissionGuard, BranchGuard],
})
export class AuthorizationModule {}
