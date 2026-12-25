import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const runtimeUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;

if (!runtimeUrl || !directUrl) {
  throw new Error('DATABASE_URL (runtime) dan DIRECT_URL (migrate) wajib diset saat menjalankan integration test');
}

const adminDb = new PrismaClient({ datasources: { db: { url: directUrl } } });
const runtimeDb = new PrismaClient({ datasources: { db: { url: runtimeUrl } } });

const suffix = randomUUID().slice(0, 8);
const tenantAId = randomUUID();
const tenantBId = randomUUID();
const tempRefTable = `_tmp_rls_fk_test_${suffix}`;

const withTenantTransaction = async (prisma, tenantId, fn) => {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
};

try {
  const [roleInfo] = await runtimeDb.$queryRaw`
    SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user
  `;
  assert.equal(roleInfo.current_user, 'app_runtime');
  assert.equal(roleInfo.rolsuper, false);
  assert.equal(roleInfo.rolbypassrls, false);
  console.log('✓ 0. Role runtime terverifikasi: app_runtime (non-superuser, no BYPASSRLS)');

  await adminDb.tenant.createMany({
    data: [
      { id: tenantAId, slug: `rls-test-a-${suffix}`, name: 'RLS Test Tenant A' },
      { id: tenantBId, slug: `rls-test-b-${suffix}`, name: 'RLS Test Tenant B' },
    ],
  });

  const branchA = await adminDb.branch.create({
    data: { tenantId: tenantAId, code: 'HQ-A', name: 'Cabang A' },
  });
  const branchB = await adminDb.branch.create({
    data: { tenantId: tenantBId, code: 'HQ-B', name: 'Cabang B' },
  });

  const noCtxTenants = await runtimeDb.tenant.findMany();
  const noCtxBranches = await runtimeDb.branch.findMany();
  assert.equal(noCtxTenants.length, 0);
  assert.equal(noCtxBranches.length, 0);

  const noCtxUpdate = await runtimeDb.$executeRaw`
    UPDATE "branches" SET "name" = 'Hijacked' WHERE "id" = ${branchA.id}::uuid
  `;
  assert.equal(noCtxUpdate, 0);

  await assert.rejects(
    () =>
      runtimeDb.branch.create({
        data: { tenantId: tenantAId, code: 'NO-CTX', name: 'Blocked Branch' },
      }),
    /row-level security/i,
  );
  console.log('✓ 1. Tanpa tenant context: SELECT 0, UPDATE 0, INSERT ditolak');

  const visibleToA = await withTenantTransaction(runtimeDb, tenantAId, async (tx) => ({
    tenants: await tx.tenant.findMany(),
    branches: await tx.branch.findMany(),
  }));
  assert.equal(visibleToA.tenants.length, 1);
  assert.equal(visibleToA.tenants[0].id, tenantAId);
  assert.equal(visibleToA.branches.length, 1);
  assert.equal(visibleToA.branches[0].tenantId, tenantAId);
  console.log('✓ 2. Isolasi lintas tenant via withTenantTransaction helper');

  await assert.rejects(
    () =>
      withTenantTransaction(runtimeDb, tenantAId, (tx) =>
        tx.branch.create({
          data: { tenantId: tenantBId, code: 'CROSS', name: 'Cross Tenant Write' },
        }),
      ),
    /row-level security/i,
  );
  console.log('✓ 3. Tulis lintas tenant ditolak RLS WITH CHECK');

  await assert.rejects(
    () =>
      withTenantTransaction(runtimeDb, tenantAId, (tx) =>
        tx.$executeRaw`
          UPDATE "tenants" SET "status" = 'suspended' WHERE "id" = ${tenantAId}::uuid
        `,
      ),
    /permission denied/i,
  );
  console.log('✓ 4. Pembatasan kolom sensitif: UPDATE status ditolak');

  await assert.rejects(async () => {
    await withTenantTransaction(runtimeDb, tenantAId, async () => {
      throw new Error('FORCE_ROLLBACK');
    });
  }, /FORCE_ROLLBACK/);

  const afterRollback = await runtimeDb.branch.findMany();
  assert.equal(afterRollback.length, 0);

  const [resA, resB] = await Promise.all([
    withTenantTransaction(runtimeDb, tenantAId, (tx) => tx.branch.findMany()),
    withTenantTransaction(runtimeDb, tenantBId, (tx) => tx.branch.findMany()),
  ]);
  assert.ok(resA.length === 1 && resA[0].tenantId === tenantAId);
  assert.ok(resB.length === 1 && resB[0].tenantId === tenantBId);

  const afterConcurrent = await runtimeDb.branch.findMany();
  assert.equal(afterConcurrent.length, 0);
  console.log('✓ 5. Context bersih setelah COMMIT, ROLLBACK, dan concurrent transaction');

  const before = await adminDb.tenant.findUniqueOrThrow({ where: { id: tenantAId } });
  await new Promise((r) => setTimeout(r, 50));
  await withTenantTransaction(runtimeDb, tenantAId, (tx) =>
    tx.$executeRaw`
      UPDATE "tenants" SET "name" = 'RLS Test Tenant A Updated' WHERE "id" = ${tenantAId}::uuid
    `,
  );
  const after = await adminDb.tenant.findUniqueOrThrow({ where: { id: tenantAId } });
  assert.ok(after.updatedAt.getTime() > before.updatedAt.getTime());
  console.log('✓ 6. Trigger updated_at aktif pada SQL langsung');

  await adminDb.$executeRawUnsafe(`
    CREATE TABLE "${tempRefTable}" (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id uuid NOT NULL,
      branch_id uuid NOT NULL,
      CONSTRAINT "${tempRefTable}_fk"
        FOREIGN KEY (tenant_id, branch_id)
        REFERENCES "branches"(tenant_id, id)
        ON DELETE RESTRICT
    )
  `);

  await adminDb.$executeRawUnsafe(
    `INSERT INTO "${tempRefTable}" (tenant_id, branch_id) VALUES ($1::uuid, $2::uuid)`,
    tenantAId,
    branchA.id,
  );

  await assert.rejects(
    () =>
      adminDb.$executeRawUnsafe(
        `INSERT INTO "${tempRefTable}" (tenant_id, branch_id) VALUES ($1::uuid, $2::uuid)`,
        tenantAId,
        branchB.id,
      ),
    /foreign key|23503/i,
  );
  console.log('✓ 7. Composite foreign key menolak pasangan lintas tenant (tenant_id, branch_id)');

  console.log('\n🎉 SEMUA 7 SKENARIO FINAL INTEGRATION TEST K04.06 LULUS!');
} finally {
  await adminDb.$executeRawUnsafe(`DROP TABLE IF EXISTS "${tempRefTable}"`);
  await adminDb.branch.deleteMany({
    where: { tenantId: { in: [tenantAId, tenantBId] } },
  });
  await adminDb.tenant.deleteMany({
    where: { id: { in: [tenantAId, tenantBId] } },
  });
  await runtimeDb.$disconnect();
  await adminDb.$disconnect();
}
