import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthModule } from "../auth/auth.module";
import { TenantResolverService } from "./tenant-resolver.service";
import { TenantController } from "./tenant.controller";
import { TenantGuard } from "./tenant.guard";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [TenantController],
  providers: [TenantResolverService, TenantGuard],
  exports: [TenantResolverService, TenantGuard],
})
export class TenantModule {}
