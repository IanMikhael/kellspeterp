import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly isConfigured = Boolean(process.env.DATABASE_URL?.trim());

  async onModuleInit(): Promise<void> {
    if (!this.isConfigured) {
      return;
    }
    try {
      await this.$connect();
    } catch (error) {
      console.warn(
        'Database belum tersedia saat startup:',
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.isConfigured) {
      return;
    }
    await this.$disconnect();
  }

  /**
   * Reusable helper untuk seluruh query tenant-scoped.
   * Menetapkan app.tenant_id secara transaction-local (parameterized set_config dengan is_local = true)
   * di dalam Prisma interactive transaction yang sama.
   */
  async withTenant<T>(
    tenantId: string,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (!UUID_REGEX.test(tenantId)) {
      throw new Error('Invalid tenantId format: expected a valid UUID');
    }

    return this.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
      return fn(tx);
    });
  }

  /**
   * Pengecekan koneksi database untuk endpoint /health/ready.
   * Mengembalikan status tanpa mengekspos detail koneksi atau credential.
   */
  async checkReadiness(): Promise<'up' | 'down' | 'not_configured'> {
    if (!this.isConfigured) {
      return 'not_configured';
    }

    try {
      await this.$queryRaw`SELECT 1`;
      return 'up';
    } catch {
      return 'down';
    }
  }
}
