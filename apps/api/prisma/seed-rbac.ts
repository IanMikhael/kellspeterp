import { PrismaClient, RoleScope } from "@prisma/client";

if (process.env.NODE_ENV === "production") {
  console.error("✗ Ditolak: seed-rbac.ts tidak boleh dijalankan di production.");
  process.exit(1);
}

const prisma = new PrismaClient();

const PERMISSIONS = [
  { code: "tenant.settings.read", module: "tenant", description: "Membaca pengaturan tenant" },
  { code: "tenant.settings.update", module: "tenant", description: "Mengubah pengaturan tenant" },
  { code: "branch.read", module: "branch", description: "Membaca daftar cabang yang diizinkan" },
  { code: "user.manage", module: "user", description: "Mengelola pengguna tenant" },
  { code: "visit.create", module: "visit", description: "Membuat kunjungan klinik" },
  { code: "medical_record.read", module: "clinical", description: "[DRAFT] Membaca rekam medis" },
  { code: "medical_record.sign", module: "clinical", description: "[DRAFT] Menandatangani rekam medis" },
  { code: "prescription.create", module: "clinical", description: "[DRAFT] Membuat resep" },
  { code: "pharmacy.dispense", module: "pharmacy", description: "[DRAFT] Menyerahkan obat" },
  { code: "invoice.pay", module: "billing", description: "Memproses pembayaran invoice" },
  { code: "refund.approve", module: "billing", description: "Menyetujui refund" },
  { code: "inventory.read", module: "inventory", description: "Membaca stok inventory" },
  { code: "inventory.adjust", module: "inventory", description: "Menyesuaikan stok inventory" },
  { code: "grooming.manage", module: "grooming", description: "Mengelola layanan grooming" },
  { code: "hotel.manage", module: "hotel", description: "Mengelola layanan pet hotel" },
  { code: "report.read", module: "report", description: "Membaca laporan operasional & keuangan" },
] as const;

const ROLES: Array<{
  code: string;
  name: string;
  scope: RoleScope;
  allBranchesDefault: boolean;
  permissions: string[];
}> = [
  { code: "SUPER_ADMIN", name: "Super Admin (Platform)", scope: RoleScope.PLATFORM, allBranchesDefault: false, permissions: [] },
  {
    code: "OWNER",
    name: "Owner",
    scope: RoleScope.TENANT,
    allBranchesDefault: true,
    permissions: [
      "tenant.settings.read", "tenant.settings.update", "branch.read", "user.manage",
      "visit.create", "medical_record.read", "invoice.pay", "refund.approve",
      "inventory.read", "inventory.adjust", "grooming.manage", "hotel.manage", "report.read",
    ],
  },
  {
    code: "BRANCH_ADMIN",
    name: "Branch Admin",
    scope: RoleScope.TENANT,
    allBranchesDefault: false,
    permissions: [
      "tenant.settings.read", "branch.read", "user.manage", "visit.create",
      "invoice.pay", "inventory.read", "inventory.adjust", "grooming.manage", "hotel.manage", "report.read",
    ],
  },
  {
    code: "VETERINARIAN",
    name: "Veterinarian",
    scope: RoleScope.TENANT,
    allBranchesDefault: false,
    permissions: ["branch.read", "visit.create", "medical_record.read", "medical_record.sign", "prescription.create", "inventory.read"],
  },
  {
    code: "VETERINARY_ASSISTANT",
    name: "Veterinary Assistant",
    scope: RoleScope.TENANT,
    allBranchesDefault: false,
    permissions: ["branch.read", "visit.create", "medical_record.read", "inventory.read"],
  },
  { code: "RECEPTIONIST", name: "Receptionist", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "visit.create"] },
  { code: "CASHIER", name: "Cashier", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "invoice.pay"] },
  { code: "PHARMACIST", name: "Pharmacist", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "pharmacy.dispense", "inventory.read"] },
  { code: "INVENTORY_OFFICER", name: "Inventory Officer", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "inventory.read", "inventory.adjust"] },
  { code: "GROOMER", name: "Groomer", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "grooming.manage"] },
  { code: "PET_HOTEL_STAFF", name: "Pet Hotel Staff", scope: RoleScope.TENANT, allBranchesDefault: false, permissions: ["branch.read", "hotel.manage"] },
  {
    code: "FINANCE",
    name: "Finance",
    scope: RoleScope.TENANT,
    allBranchesDefault: true,
    permissions: ["tenant.settings.read", "branch.read", "invoice.pay", "refund.approve", "inventory.read", "report.read"],
  },
];

async function main() {
  const permMap = new Map<string, string>();
  for (const p of PERMISSIONS) {
    const rec = await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, description: p.description },
      create: { code: p.code, module: p.module, description: p.description },
    });
    permMap.set(p.code, rec.id);
  }

  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, scope: r.scope, allBranchesDefault: r.allBranchesDefault },
      create: { code: r.code, name: r.name, scope: r.scope, allBranchesDefault: r.allBranchesDefault },
    });

    for (const pCode of r.permissions) {
      const permissionId = permMap.get(pCode);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }

  console.log(`✓ RBAC seed selesai: ${ROLES.length} roles, ${PERMISSIONS.length} permissions.`);
}

main()
  .catch((err) => {
    console.error("✗ RBAC seed gagal:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
