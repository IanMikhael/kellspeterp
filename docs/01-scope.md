# KELLS Pet ERP — K01.01 Ruang Lingkup Demo & MVP

> **Status:** Draf 1.0 (Rancangan Ruang Lingkup)
> **Catatan:** Seluruh nama orang, hewan, bisnis, dan angka pada dokumen ini adalah **data fiktif** untuk kebutuhan perancangan dan pengujian.
> **Arsitektur & Stack (Terkunci):** `pnpm` monorepo · Next.js 16 App Router (UI + BFF) · NestJS TypeScript (Modular Monolith) · Prisma + PostgreSQL (RLS) · Supabase Auth & Storage.

---

## 1. Tujuan dan Ruang Lingkup MVP

### Tujuan Utama
Membangun fondasi SaaS ERP multi-tenant komersial jangka panjang yang dapat menjalankan satu siklus kunjungan klinik hewan beserta penjualan retail sederhana secara **end-to-end**, terukur, aman, dan **terisolasi penuh antar-tenant dan antar-cabang**.

### Ruang Lingkup MVP (Rilis Pertama)
MVP berfokus pada **1 cabang klinik hewan dengan penjualan retail sederhana** per tenant, diuji menggunakan **2 tenant fiktif terpisah** (Tenant A dan Tenant B) untuk membuktikan isolasi data:
* Manajemen pelanggan (pemilik/wali) dan profil hewan.
* Pendaftaran kunjungan dan antrean klinik.
* Pencatatan pemeriksaan klinis (draf, tanda tangan, adendum) dan pencatatan biaya tindakan.
* Manajemen produk retail sederhana, stok awal, dan mutasi pengurangan stok saat penyerahan barang.
* Kasir bersama: penerbitan invoice, pembayaran (tunai/metode dasar), pencegahan bayar ganda, dan rekonsiliasi/tutup shift.
* Audit log untuk aksi penting dan kontrol akses berbasis peran (RBAC) per cabang.

---

## 2. Target Pengguna Sistem

1. **Pengelola Platform (RunDev):** Tim internal yang membuat tenant, mengatur paket/langganan, modul aktif, dan undangan admin bisnis.
2. **Pemilik Bisnis / Klinik Hewan (Tenant Owner):** Mengelola cabang, staf, harga layanan/produk, serta memantau laporan kas dan operasional.
3. **Tim Operasional Harian Klinik & Pet Shop:**
   * Resepsionis / Front Desk
   * Dokter Hewan
   * Petugas Farmasi / Retail (atau dirangkap oleh staf operasional pada klinik kecil)
   * Kasir
   * Manajer Cabang / Admin Cabang

---

## 3. Role dan Tanggung Jawab Pengguna

| Role | Cakupan | Tanggung Jawab Utama | Contoh Izin (`permission`) | Batasan Penting |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin (Platform)** | Lintas platform (terbatas audit) | Membuat tenant, mengatur langganan, hak modul, dan undangan admin pertama. | `tenant.create`, `subscription.manage` | Wajib MFA. Akses bantuan ke data tenant memerlukan persetujuan, tujuan, batas waktu, dan tercatat di audit. |
| **Owner (Tenant)** | Seluruh cabang dalam 1 tenant | Mengatur cabang, staf, peran, harga, produk, serta melihat laporan konsolidasi. | `branch.manage`, `staff.manage`, `report.view` | Tidak bisa mengakses data tenant lain. |
| **Admin Cabang / Manajer** | Cabang tertentu | Mengelola operasional cabang, menyetujui koreksi/refund bernilai, opname stok, dan tutup shift. | `refund.approve`, `stock.adjust`, `shift.close` | Tidak bisa mengubah pengaturan cabang lain tanpa penugasan. |
| **Resepsionis** | Cabang tertentu | Mencari pelanggan/hewan, mendaftarkan kunjungan, mengelola antrean kedatangan. | `customer.create`, `pet.create`, `visit.create` | Tidak boleh menandatangani rekam medis atau menyetujui refund. |
| **Dokter Hewan** | Cabang tertentu | Mengambil pasien dari antrean, menulis catatan SOAP, menandatangani rekam medis, membuat resep & tindakan. | `medical.write`, `medical.sign`, `prescription.issue` | Tidak menyetujui refund secara bawaan. Koreksi catatan yang sudah ditandatangani wajib lewat adendum. |
| **Kasir** | Cabang tertentu | Menerbitkan invoice dari biaya layanan/retail, menerima pembayaran, menyerahkan barang retail, cetak bukti bayar. | `invoice.issue`, `invoice.pay`, `retail.handover` | Tidak boleh membayar invoice cabang lain walau punya `invoice.pay`. Tidak menyetujui refund sendiri. |

---

## 4. Alur Bisnis Klinik Hewan dan Pet Retail

Seluruh layanan (klinik maupun retail) bermuara pada **satu kasir bersama** (tidak membuat kasir terpisah per modul).

```text
[KLINIK]     Registrasi & Antrean ──▶ Pemeriksaan (SOAP & Resep) ──▶ Baris Biaya Layanan ──┐
                                                                                           ├──▶ [KASIR BERSAMA]
[PET RETAIL] Pilih Produk / Barcode ──▶ Cek Stok & Penyerahan    ──▶ Baris Biaya Produk  ──┘    (Terbit Invoice → Bayar → Bukti → Tutup Shift)
