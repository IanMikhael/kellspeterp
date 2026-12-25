import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const runtimeUrl = process.env.DATABASE_URL;
const directUrl = process.env.DIRECT_URL;

if (!runtimeUrl || !directUrl) {
  throw new Error('DATABASE_URL dan DIRECT_URL wajib diisi di apps/api/.env');
}

const adminDb = new PrismaClient({ datasources: { db: { url: directUrl } } });
const runtimeDb = new PrismaClient({ datasources: { db: { url: runtimeUrl } } });

const suffix = randomUUID().slice(0, 8);
const tenantAId = randomUUID();
const tenantBId = randomUUID();

const withTenant = async (tenantId, fn) => {
  return runtimeDb.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.tenant_id', ${tenantId}, true)`;
    return fn(tx);
  });
};

try {
  // Setup data uji dengan privileged role (postgres)
  await adminDb.tenant.createMany({
    data: [
      { id: tenantAId, slug: `rls-test-a-${suffix}`, name: 'RLS Test Tenant A' },
      { id: tenantBId, slug: `rls-test-b-${suffix}`, name: 'RLS Test Tenant B' },
    ],
  });

  const branchA = await adminDb.branch.create({
    data: { tenantId: tenantAId, code: 'HQ-A', name: 'Cabang A' },
  });
  await adminDb.branch.create({
    data: { tenantId: tenantBId, code: 'HQ-B', name: 'Cabang B' },
  });

  // 1. Tanpa tenant context -> 0 baris, UPDATE 0 affected, INSERT ditolak
  const noCtxTenants = await runtimeDb.tenant.findMany();
  const noCtxBranches = await runtimeDb.branch.findMany();
  assert.equal(noCtxTenants.length, 0, 'Tenants tanpa context harus 0 baris');
  assert.equal(noCtxBranches.length, 0, 'Branches tanpa context harus 0 baris');

  const noCtxUpdate = await runtimeDb.$executeRaw`
    UPDATE "branches" SET "name" = 'Hijacked' WHERE "id" = ${branchA.id}::uuid
  `;
  assert.equal(noCtxUpdate, 0, 'UPDATE tanpa context harus 0 affected rows');

  await assert.rejects(
    () =>
      runtimeDb.branch.create({
        data: { tenantId: tenantAId, code: 'NO-CTX', name: 'Blocked Branch' },
      }),
    /row-level security/i,
    'INSERT tanpa context harus ditolak RLS',
  );
  console.log('✓ 1. Tanpa tenant context: SELECT 0, UPDATE 0, INSERT ditolak');

  // 2. Isolasi lintas tenant
  const visibleToA = await withTenant(tenantAId, async (tx) => {
    const tenants = await tx.tenant.findMany();
    const branches = await tx.branch.findMany();
    return { tenants, branches };
  });
  assert.equal(visibleToA.tenants.length, 1);
  assert.equal(visibleToA.tenants[0].id, tenantAId);
  assert.equal(visibleToA.branches.length, 1);
  assert.equal(visibleToA.branches[0].tenantId, tenantAId);
  console.log('✓ 2. Isolasi lintas tenant: Tenant A hanya melihat data miliknya');

  // 3. Tulis lintas tenant ditolak WITH CHECK
  await assert.rejects(
    () =>
      withTenant(tenantAId, (tx) =>
        tx.branch.create({
          data: { tenantId: tenantBId, code: 'CROSS', name: 'Cross Tenant Write' },
        }),
      ),
    /row-level security/i,
    'INSERT lintas tenant harus ditolak RLS WITH CHECK',
  );
  console.log('✓ 3. Tulis lintas tenant ditolak RLS WITH CHECK');

  // 4. Pembatasan kolom sensitif (app_runtime tidak boleh UPDATE status)
  await assert.rejects(
    () =>
      withTenant(tenantAId, (tx) =>
        tx.$executeRaw`
          UPDATE "tenants" SET "status" = 'suspended' WHERE "id" = ${tenantAId}::uuid
        `,
      ),
    /permission denied/i,
    'UPDATE kolom status pada tenants harus ditolak permission denied',
  );
  console.log('✓ 4. Pembatasan kolom sensitif: UPDATE status ditolak');

  // 5. Anti kebocoran connection pooling setelah transaksi selesai
  const afterTxBranches = await runtimeDb.branch.findMany();
  assert.equal(
    afterTxBranches.length,
    0,
    'Query setelah transaksi selesai tidak boleh mewarisi app.tenant_id',
  );
  console.log('✓ 5. Anti kebocoran pooling: context tidak terbawa ke query berikutnya');

  // 6. Trigger updated_at bekerja pada SQL langsung
  const before = await adminDb.tenant.findUniqueOrThrow({ where: { id: tenantAId } });
  await new Promise((r) => setTimeout(r, 50));
  await withTenant(tenantAId, (tx) =>
    tx.$executeRaw`
      UPDATE "tenants" SET "name" = 'RLS Test Tenant A Updated' WHERE "id" = ${tenantAId}::uuid
    `,
  );
  const after = await adminDb.tenant.findUniqueOrThrow({ where: { id: tenantAId } });
  assert.ok(
    after.updatedAt.getTime() > before.updatedAt.getTime(),
    'Trigger updated_at harus memperbarui timestamp',
  );
  console.log('✓ 6. Trigger updated_at aktif pada SQL langsung');

  console.log('\n🎉 SEMUA 6 SKENARIO INTEGRATION TEST RLS LULUS!');
} finally {
  // Bersihkan data uji (branch dulu karena FK RESTRICT)
  await adminDb.branch.deleteMany({
    where: { tenantId: { in: [tenantAId, tenantBId] } },
  });
  await adminDb.tenant.deleteMany({
    where: { id: { in: [tenantAId, tenantBId] } },
  });
  await runtimeDb.$disconnect();
  await adminDb.$disconnect();
}
