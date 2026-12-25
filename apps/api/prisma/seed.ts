import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const SEED_NAMESPACE = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
const isDryRun = process.argv.includes('--dry-run');

interface FixtureTenant {
  id: string;
  name: string;
  subdomain: string;
  status: string;
}

interface FixtureBranch {
  id: string;
  tenantId: string;
  name: string;
  timezone?: string;
}

interface DemoFixtures {
  meta: {
    version: string;
    generatedFor: string;
    isFictional: boolean;
    currency: string;
  };
  tenants: FixtureTenant[];
  branches: FixtureBranch[];
}

function uuidToBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replaceAll('-', ''), 'hex');
}

function deterministicUuidV5(name: string, namespace = SEED_NAMESPACE): string {
  const hash = createHash('sha1')
    .update(uuidToBytes(namespace))
    .update(name, 'utf8')
    .digest();

  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function extractSafeTargetInfo(rawUrl: string): { host: string; projectRef: string | null } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('DIRECT_URL tidak valid (gagal di-parse sebagai URL).');
  }

  const host = parsed.hostname.toLowerCase();
  const username = decodeURIComponent(parsed.username);

  let projectRef: string | null = null;
  if (username.includes('.')) {
    projectRef = username.split('.').slice(1).join('.') || null;
  } else if (host.startsWith('db.') && host.endsWith('.supabase.co')) {
    projectRef = host.slice(3, -'.supabase.co'.length) || null;
  }

  return { host, projectRef };
}

function verifyEnvironmentProtection(): { host: string; projectRef: string | null } {
  const directUrl = process.env.DIRECT_URL?.trim();
  if (!directUrl) {
    throw new Error('DIRECT_URL tidak ditemukan. Jalankan seed dengan env privileged terpisah (apps/api/.env.migrate).');
  }

  const info = extractSafeTargetInfo(directUrl);

  if (info.host.includes('prod') || info.host.includes('production')) {
    throw new Error(`DITOLAK: Target database (${info.host}) terindikasi environment production.`);
  }

  if (process.env.ALLOW_DEV_SEED !== 'true') {
    throw new Error('DITOLAK: Explicit opt-in tidak diberikan. Set ALLOW_DEV_SEED=true untuk menjalankan seed development.');
  }

  const allowedRefs = (process.env.ALLOWED_DEV_PROJECT_REFS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (allowedRefs.length === 0) {
    throw new Error('DITOLAK: ALLOWED_DEV_PROJECT_REFS wajib diisi dengan Supabase project reference development yang diizinkan.');
  }

  if (!info.projectRef || !allowedRefs.includes(info.projectRef)) {
    throw new Error(`DITOLAK: Project reference target (${info.projectRef ?? 'unknown'}) tidak ada di ALLOWED_DEV_PROJECT_REFS.`);
  }

  return info;
}

function loadFixtures() {
  const fixturesPath = resolve(__dirname, '../../../fixtures/demo-data.json');
  const raw = JSON.parse(readFileSync(fixturesPath, 'utf8')) as DemoFixtures;

  const tenantIdMap = new Map<string, string>();
  const tenants = raw.tenants.map((t) => {
    const id = deterministicUuidV5(`kells:tenant:${t.id}`);
    tenantIdMap.set(t.id, id);
    return {
      fixtureId: t.id,
      id,
      slug: t.subdomain,
      name: t.name,
      status: t.status.toLowerCase(),
    };
  });

  const branches = raw.branches.map((b) => {
    const tenantUuid = tenantIdMap.get(b.tenantId);
    if (!tenantUuid) {
      throw new Error(`Tenant fixture "${b.tenantId}" untuk cabang "${b.id}" tidak ditemukan.`);
    }
    return {
      fixtureId: b.id,
      id: deterministicUuidV5(`kells:branch:${b.tenantId}:${b.id}`),
      tenantId: tenantUuid,
      code: b.id.toUpperCase(),
      name: b.name,
      isActive: true,
    };
  });

  return { meta: raw.meta, tenants, branches };
}

function printPreview(
  data: ReturnType<typeof loadFixtures>,
  target?: { host: string; projectRef: string | null },
) {
  console.log('=== KELLS Pet ERP — K04.07 Seed Preview ===');
  console.log(`Mode            : ${isDryRun ? 'DRY-RUN (no database writes)' : 'APPLY (transactional)'}`);
  console.log(`Fixtures Version: ${data.meta.version} (${data.meta.generatedFor})`);
  if (target) {
    console.log(`Target Host     : ${target.host}`);
    console.log(`Project Ref     : ${target.projectRef ?? 'unknown'}`);
  }
  console.log('\nTenants:');
  for (const t of data.tenants) {
    console.log(`  - [${t.fixtureId}] ${t.name} | slug=${t.slug} | status=${t.status} | uuid=${t.id}`);
  }
  console.log('\nBranches:');
  for (const b of data.branches) {
    console.log(`  - [${b.fixtureId}] ${b.name} | code=${b.code} | tenantUuid=${b.tenantId} | uuid=${b.id}`);
  }
  console.log('');
}

async function main() {
  const data = loadFixtures();

  if (isDryRun) {
    const directUrl = process.env.DIRECT_URL?.trim();
    const target = directUrl ? extractSafeTargetInfo(directUrl) : undefined;
    printPreview(data, target);
    console.log('✓ Dry-run selesai. Tidak ada operasi tulis ke database.');
    return;
  }

  const target = verifyEnvironmentProtection();
  printPreview(data, target);

  const prisma = new PrismaClient({
    datasources: { db: { url: process.env.DIRECT_URL } },
  });

  try {
    await prisma.$transaction(async (tx) => {
      for (const tenant of data.tenants) {
        const bySlug = await tx.tenant.findUnique({ where: { slug: tenant.slug } });
        if (bySlug && bySlug.id !== tenant.id) {
          throw new Error(`KONFLIK DATA: Tenant dengan slug "${tenant.slug}" sudah ada dengan UUID berbeda (${bySlug.id} != ${tenant.id}). Transaksi dibatalkan.`);
        }
        const byId = await tx.tenant.findUnique({ where: { id: tenant.id } });
        if (byId && byId.slug !== tenant.slug) {
          throw new Error(`KONFLIK DATA: Tenant dengan UUID ${tenant.id} sudah ada dengan slug berbeda ("${byId.slug}" != "${tenant.slug}"). Transaksi dibatalkan.`);
        }
        await tx.tenant.upsert({
          where: { id: tenant.id },
          update: { name: tenant.name, slug: tenant.slug, status: tenant.status },
          create: { id: tenant.id, slug: tenant.slug, name: tenant.name, status: tenant.status },
        });
      }

      for (const branch of data.branches) {
        const byCode = await tx.branch.findUnique({
          where: { tenantId_code: { tenantId: branch.tenantId, code: branch.code } },
        });
        if (byCode && byCode.id !== branch.id) {
          throw new Error(`KONFLIK DATA: Branch dengan code "${branch.code}" pada tenant ${branch.tenantId} sudah ada dengan UUID berbeda. Transaksi dibatalkan.`);
        }
        const byId = await tx.branch.findUnique({ where: { id: branch.id } });
        if (byId && (byId.tenantId !== branch.tenantId || byId.code !== branch.code)) {
          throw new Error(`KONFLIK DATA: Branch dengan UUID ${branch.id} sudah ada dengan tenant/code berbeda. Transaksi dibatalkan.`);
        }
        await tx.branch.upsert({
          where: { id: branch.id },
          update: { name: branch.name, code: branch.code, isActive: branch.isActive },
          create: { id: branch.id, tenantId: branch.tenantId, code: branch.code, name: branch.name, isActive: branch.isActive },
        });
      }
    });

    console.log('✓ Seed K04.07 selesai (transaksional & idempoten).');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(`✗ Seed gagal: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
