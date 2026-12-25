# KELLS Pet ERP — K01.02 Data Simulasi & Skenario Pengujian

> **Status:** Draf 1.0 (Acuan Seeding & Automated Testing)
> **Peringatan:** Seluruh nama bisnis, orang, hewan, nomor kontak, email, dan angka adalah **data fiktif**. Tidak ada informasi pribadi atau data pasien asli.
> **File Data Terstruktur:** `fixtures/demo-data.json`

---

## 1. Tujuan
Menyediakan satu sumber data fiktif yang konsisten untuk:
* Pengembangan lokal & demo alur end-to-end (Budi & Milo).
* Acuan *database seeding* (`packages/database`).
* Pengujian otomatis (unit, integrasi, RLS lintas tenant, dan E2E).

---

## 2. Dua Tenant & Cabang (Uji Isolasi)

| Tenant ID | Nama Bisnis | Subdomain | Cabang |
| :--- | :--- | :--- | :--- |
| `tnt-a` | **Klinik Satwa Bahagia** | `satwa-bahagia` | `br-a1` (Cabang Utama - Bandung), `br-a2` (Cabang Kedua - Cimahi) |
| `tnt-b` | **Happy Paws Clinic** | `happy-paws` | `br-b1` (Cabang Utama - Jakarta) |

> **Catatan Isolasi:** Kedua tenant sengaja memiliki pelanggan bernama **Budi** dan hewan bernama **Milo** untuk menguji bahwa pencarian, detail, ekspor, dan API tidak pernah mencampurkan data antar-tenant maupun antar-cabang.

---

## 3. Pengguna, Role & Permission

| User ID | Tenant | Cabang | Nama | Role | Permission Utama |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `usr-super` | Platform | - | Admin Platform | `SUPER_ADMIN` | `tenant.create`, `subscription.manage` |
| `usr-a-owner` | `tnt-a` | Semua (`br-a1`, `br-a2`) | Rina Pratama | `OWNER` | `branch.manage`, `staff.manage`, `report.view` |
| `usr-a1-mgr` | `tnt-a` | `br-a1` | Dimas Santoso | `BRANCH_MANAGER` | `refund.approve`, `stock.adjust`, `shift.close` |
| `usr-a1-rcp` | `tnt-a` | `br-a1` | Sinta Wijaya | `RECEPTIONIST` | `customer.create`, `pet.create`, `visit.create` |
| `usr-a1-vet` | `tnt-a` | `br-a1` | drh. Nadia Putri | `VETERINARIAN` | `medical.write`, `medical.sign`, `prescription.issue` |
| `usr-a1-csh` | `tnt-a` | `br-a1` | Agung Setiawan | `CASHIER` | `invoice.issue`, `invoice.pay`, `retail.handover` |
| `usr-a2-csh` | `tnt-a` | `br-a2` | Tara Kusuma | `CASHIER` | `invoice.issue`, `invoice.pay`, `retail.handover` |
| `usr-b1-vet` | `tnt-b` | `br-b1` | drh. Kevin Halim | `VETERINARIAN` | `medical.write`, `medical.sign`, `prescription.issue` |
| `usr-b1-csh` | `tnt-b` | `br-b1` | Maya Lestari | `CASHIER` | `invoice.issue`, `invoice.pay`, `retail.handover` |

---

## 4. Ringkasan Data Master (Tenant A)

### Pemilik & Pasien
* **`cust-a-001` — Budi** (`081200000101`, fiktif) → Wali utama **`pet-a-001` — Milo** (Kucing Domestik, Jantan).
* **`cust-a-002` — Dewi** (`081200000102`, fiktif) → Wali utama **`pet-a-002` — Luna** (Anjing Poodle, Betina).

### Tindakan & Tarif
* **`svc-a-001` — Konsultasi Dokter Umum:** `Rp100.000`

### Produk Retail, Satuan, Batch & Stok Awal (`br-a1`)
* **`prd-a-001` — Vitamin Kucing VitalPet 30ml** (`SKU-VIT-001`, satuan: `BOTOL`, harga jual: `Rp50.000`, batch: `BATCH-2026-A1`, stok awal: **10**).
* **`prd-a-002` — Obat Cacing Kucing (Unit Terakhir)** (`SKU-MED-002`, satuan: `TABLET`, harga jual: `Rp25.000`, batch: `BATCH-2026-A2`, stok awal: **1** — dipakai untuk uji perebutan stok).

---

## 5. Simulasi Transaksi Berhasil (Budi & Milo — `tnt-a` / `br-a1`)

1. **Registrasi (`visit-a-001`):** Sinta (`usr-a1-rcp`) mendaftarkan Milo (`pet-a-001`), status `ARRIVED`.
2. **Pemeriksaan (`enc-a-001`):** drh. Nadia (`usr-a1-vet`) mengambil antrean (`IN_CARE`), mencatat SOAP, lalu `SIGNED`.
3. **Resep & Biaya:** Konsultasi `svc-a-001` (`Rp100.000`) + Resep `prd-a-001` sebanyak `1 BOTOL` (`Rp50.000`).
4. **Penyerahan Barang (`smov-a-001`):** Mutasi stok `-1` pada `prd-a-001` (`br-a1`), stok akhir: **`10 - 1 = 9`**.
5. **Invoice (`inv-a-001`):** Total **`Rp150.000`**, snapshot harga terkunci.
6. **Pembayaran (`pay-a-001`):** Agung (`usr-a1-csh`) menerima tunai **`Rp150.000`** dengan `Idempotency-Key: idem-pay-a-001`. Status invoice: **`PAID`**, piutang: **`Rp0`**.
7. **Tutup Shift:** Kas awal `Rp300.000` + Tunai masuk `Rp150.000` = Kas akhir ekspektasi **`Rp450.000`**.

---

## 6. Skenario Transaksi Gagal & Pengecualian

| Kode | Skenario | Input / Aksi | Expected Result |
| :--- | :--- | :--- | :--- |
| `SC-FAIL-01` | Klik ganda / retry bayar (`Idempotency-Key` sama, isi sama) | Kirim ulang `pay-a-001` dengan `idem-pay-a-001` dan nominal `Rp150.000` | HTTP `200/201` mengembalikan hasil pembayaran lama; **tidak** membuat baris pembayaran kedua. |
| `SC-FAIL-02` | `Idempotency-Key` sama, isi berbeda | Kirim `idem-pay-a-001` dengan nominal `Rp50.000` | Ditolak (`409 Conflict` / `422`). |
| `SC-FAIL-03` | Dua kasir berebut unit terakhir | Dua permintaan handover `prd-a-002` (stok awal `1`) secara bersamaan | Tepat **1 berhasil** (stok jadi `0`), **1 gagal** (`409 Conflict` / stok tidak cukup). |
| `SC-FAIL-04` | Pembayaran sebagian | Invoice `Rp150.000`, bayar pertama `Rp60.000` | Status invoice tetap `PARTIAL`, sisa piutang `Rp90.000`. |
| `SC-FAIL-05` | Edit catatan medis `SIGNED` | Dokter mencoba `PATCH` langsung `enc-a-001` | Ditolak; koreksi wajib membuat record **adendum** baru. |
| `SC-FAIL-06` | Kasir menyetujui refund sendiri | `usr-a1-csh` memanggil approve refund | Ditolak `403 Forbidden` (butuh `refund.approve`). |

---

## 7. Expected Result Pengujian Isolasi Antar Tenant & Cabang

| Kode Uji | Aktor | Aksi Uji | Expected Result |
| :--- | :--- | :--- | :--- |
| `ISO-01` | `usr-b1-vet` (`tnt-b`) | Cari pelanggan bernama `"Budi"` atau hewan `"Milo"` | Hanya muncul `cust-b-001` & `pet-b-001` milik Tenant B. Data Tenant A (`cust-a-001` / `pet-a-001`) **tidak pernah muncul**. |
| `ISO-02` | `usr-b1-csh` (`tnt-b`) | `GET` atau `POST` bayar ke `inv-a-001` (milik `tnt-a`) | Ditolak `404 Not Found` (RLS + validasi tenant). |
| `ISO-03` | `usr-a2-csh` (`tnt-a` / `br-a2`) | Membayar `inv-a-001` (milik `br-a1`) | Ditolak `403 Forbidden` atau `404 Not Found` karena cakupan cabang berbeda. |
| `ISO-04` | Tanpa konteks `app.tenant_id` | Query langsung tabel bisnis sebagai `app_runtime` | Mengembalikan `0` baris untuk baca dan ditolak untuk tulis (`INSERT`/`UPDATE`). |