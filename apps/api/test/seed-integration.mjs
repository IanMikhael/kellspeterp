import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const directUrl = process.env.DIRECT_URL;
const databaseUrl = process.env.DATABASE_URL;

if (!directUrl || !databaseUrl) {
  throw new Error('DIRECT_URL dan DATABASE_URL wajib diset untuk seed integration test.');
}

const EXPECTED_TENANTS = [
  { id: 'b289c442-c688-5f87-bcd5-64189ab077fc', slug: 'satwa-bahagia', branches: 2 },
  { id: '5d299dd2-772e-5954-a08c-b81ee97f2606', slug: 'happy-paws', branches: 1 },
];

function runSeed(extraEnv = {}, args = []) {
  return execFileSync('pnpm', ['--filter', '@kells/api', 'exec', 'ts-node', 'prisma/seed.ts', ...args], {
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    stdio: 'pipe',
  });
}

async function main() {
  const admin = new PrismaClient({ datasources: { db: { url: directUrl } } });
  const tempTenantId = randomUUID();
  const tempSlug = `temp-non-fixture-${tempTenantId.slice(0, 8)}`;
  const conflictTenantId = randomUUID();

  try {
    // 1. Dry-run tidak melakukan operasi tulis
    const countBeforeDryRun = await admin.tenant.count();
    runSeed({ ALLOW_DEV_SEED: '', ALLOWED_DEV_PROJECT_REFS: '' }, ['--dry-run']);
    const countAfterDryRun = await admin.tenant.count();
    assert.equal(countAfterDryRun, countBeforeDryRun, 'Dry-run tidak boleh mengubah jumlah tenant');
    console.log('✓ 1. Dry-run tidak melakukan operasi tulis');

    // 2. Data non-fixtures tidak berubah oleh seed
    await admin.tenant.create({
      data: { id: tempTenantId, slug: tempSlug, name: 'Temp Non Fixture Clinic', status: 'active' },
    });
    runSeed({ ALLOW_DEV_SEED: 'true', ALLOWED_DEV_PROJECT_REFS: 'jfrnyqpenauflxnvamzt' });
    const tempAfterSeed = await admin.tenant.findUnique({ where: { id: tempTenantId } });
    assert.ok(tempAfterSeed, 'Data non-fixtures tidak boleh dihapus oleh seed');
    assert.equal(tempAfterSeed.name, 'Temp Non Fixture Clinic', 'Data non-fixtures tidak boleh berubah');
    console.log('✓ 2. Data non-fixtures tidak berubah saat seed dijalankan');

    // 3. Konflik slug dengan UUID non-fixtures membatalkan transaksi
    await admin.tenant.delete({ where: { id: tempTenantId } });
    const tempBranchCountBefore = await admin.branch.count();
    const existingTenantA = await admin.tenant.findUnique({ where: { id: EXPECTED_TENANTS[0].id } });
    assert.ok(existingTenantA, 'Tenant A fixtures wajib ada');
    await admin.tenant.update({ where: { id: EXPECTED_TENANTS[0].id }, data: { slug: `${EXPECTED_TENANTS[0].slug}-tmp` } });
    await admin.tenant.create({
      data: { id: conflictTenantId, slug: EXPECTED_TENANTS[0].slug, name: 'Conflict Clinic', status: 'active' },
    });
    let conflictThrown = false;
    try {
      runSeed({ ALLOW_DEV_SEED: 'true', ALLOWED_DEV_PROJECT_REFS: 'jfrnyqpenauflxnvamzt' });
    } catch (err) {
      conflictThrown = true;
      const msg = String(err.stderr || err.stdout || err.message);
      assert.match(msg, /KONFLIK DATA/, 'Pesan error harus menyatakan konflik data');
    } finally {
      await admin.tenant.delete({ where: { id: conflictTenantId } });
      await admin.tenant.update({ where: { id: EXPECTED_TENANTS[0].id }, data: { slug: EXPECTED_TENANTS[0].slug } });
    }
    assert.ok(conflictThrown, 'Seed harus gagal saat terjadi konflik slug');
    assert.equal(await admin.branch.count(), tempBranchCountBefore, 'Transaksi konflik harus di-rollback');
    console.log('✓ 3. Konflik slug membatalkan transaksi tanpa menimpa data');

    // 4. Verifikasi 2 tenant & 3 cabang fixtures tetap utuh dan tidak duplikat
    for (const t of EXPECTED_TENANTS) {
      const tenant = await admin.tenant.findUnique({ where: { id: t.id }, include: { branches: true } });
      assert.ok(tenant, `Tenant ${t.slug} harus ada`);
      assert.equal(tenant.slug, t.slug, `Slug ${t.slug} harus sesuai`);
      assert.equal(tenant.branches.length, t.branches, `Jumlah cabang ${t.slug} harus ${t.branches}`);
    }
    console.log('✓ 4. Dua tenant dan tiga cabang fixtures utuh tanpa duplikasi');
  } finally {
    await admin.tenant.deleteMany({ where: { id: { in: [tempTenantId, conflictTenantId] } } }).catch(() => {});
    await admin.$disconnect();
  }
}

main().catch((err) => {
  console.error(`✗ Seed integration test gagal: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
