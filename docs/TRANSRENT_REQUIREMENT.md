# TransRent — Requirement

Diperbarui: 10 Desember 2026. Dokumen ini disusun dari kode, schema database (`supabase/transrent-full-schema.sql`), dan antarmuka yang ada saat ini. Daftar endpoint yang lengkap dan selalu terbaru ada di Swagger (`/api-docs/`).

## 1. Ringkasan

TransRent adalah platform multi-perusahaan untuk pemesanan kendaraan. Platform memusatkan pencarian rental, reservasi, pembayaran, serah terima dan pengembalian dengan inspeksi, denda dan sengketa, refund, perawatan, kewajiban kendaraan (pajak dan dokumen), pelacakan GPS, serta pengelolaan MoU dan bagi hasil antara platform dan perusahaan rental.

Cakupan: prototipe untuk mata kuliah Pemrograman Backend. Data bersifat sintetis. Pembayaran memakai ledger internal atau Midtrans Snap Sandbox, tanpa uang nyata.

## 2. Aturan bisnis

### Reservasi dan ketersediaan

- Satu reservasi untuk satu customer, satu kendaraan, satu perusahaan rental, dan satu cabang. Perusahaan boleh memiliki banyak cabang.
- Customer memilih pickup di cabang atau delivery ke lokasi customer. Delivery maksimal 15 km dari cabang dan tanpa biaya.
- Customer harus berstatus VERIFIED (disetujui Admin Pusat) sebelum memesan dan membayar.
- Reservasi PENDING_PAYMENT kedaluwarsa (EXPIRED) setelah 30 menit; pengecekan berjalan otomatis setiap 60 detik.
- Satu kendaraan tidak boleh memiliki dua rental aktif yang periodenya bertabrakan. Ketersediaan juga memperhitungkan reservasi yang masih menahan kendaraan dan jadwal perawatan.
- Kendaraan yang diarsipkan tidak muncul dalam pencarian, tetapi seluruh riwayatnya tetap tersimpan.

### GPS dan MoU

- Kendaraan hanya bisa dicari, dipesan, atau di-handover jika GPS-nya READY dan perusahaan memiliki MoU berstatus ACTIVE dengan `gps_tracking_allowed = true` yang belum kedaluwarsa.
- Customer hanya melihat lokasi kendaraan saat rentalnya ACTIVE dan MoU perusahaan aktif.
- Pengiriman lokasi GPS dilindungi `GPS_INGEST_TOKEN`; tanpa token, ingest ditutup.
- Alur MoU: Admin Pusat membuat MoU (DRAFT/PENDING) untuk perusahaan → pemilik rental mengunggah dokumen final atau memakai persetujuan online akademik → Admin Pusat me-review (setujui, minta revisi, atau cabut) → MoU ACTIVE. Perpanjangan menggantikan MoU lama. Persetujuan online akademik bukan tanda tangan elektronik atau e-Meterai resmi.

### Pembayaran, pembatalan, refund

- Sewa dan deposit dibayar dalam satu tagihan. Denda dibayar lewat tagihan terpisah (pelunasan denda).
- Mode pembayaran `INTERNAL_MANUAL` (default): checkout → customer mendeklarasikan pembayaran → Admin Rental me-review → receipt. Mode `MIDTRANS_SANDBOX`: Snap Sandbox dengan sinkronisasi status dan webhook.
- Customer atau Admin Rental dapat membatalkan reservasi sebelum handover; pembayaran yang sudah masuk dikembalikan penuh.
- Refund deposit dilakukan setelah Admin Rental mengonfirmasi hasil inspeksi. Refund bernilai positif harus dicatat payout-nya (referensi dan tanggal); sistem tidak mentransfer uang.

### Serah terima, pengembalian, denda

- Handover dilakukan Staff atau Admin Rental dengan inspeksi BEFORE; rental menjadi ACTIVE.
- Pengembalian dilakukan ke cabang atau lewat penjemputan staf, dengan inspeksi AFTER. Denda dapat timbul karena keterlambatan atau kerusakan.
- Customer dapat mengajukan sengketa atas denda. Selama sengketa OPEN, penyelesaian rental ditahan. Admin Rental menyelesaikannya dengan mempertahankan atau mengubah nominal; selisih denda dilunasi lewat tagihan denda.
- Kendaraan yang rusak tetap berstatus MAINTENANCE sampai pekerjaan perbaikan (REPAIR) selesai; membatalkan atau menyelesaikan perawatan biasa tidak membuka kembali kendaraan itu.

### Bagi hasil

- Untuk perusahaan dengan MoU yang memuat bagi hasil, setiap reservasi menyimpan snapshot rasio: 10% platform dan 90% perusahaan rental (`platform_bps = 1000`).
- Pencatatan terpisah untuk sewa (RENT), pembatalan (RENT_REVERSAL), dan denda (FINE). Admin Pusat melihat ringkasan platform; Admin Rental melihat bagiannya.

### Kewajiban kendaraan dan perawatan

- Admin Rental mencatat kewajiban kendaraan (pajak, STNK, asuransi, lainnya) dengan jatuh tempo dan nominal, lalu menandainya selesai saat dibayar. Tidak ada pembayaran eksternal.
- Perawatan memiliki jenis (SERVICE atau REPAIR) dan status SCHEDULED → IN_PROGRESS → COMPLETED atau CANCELLED. Kendaraan yang sedang dirawat tidak bisa dipesan.

### Di luar cakupan saat ini

Notifikasi WhatsApp, geofencing, Midtrans Production dan settlement nyata, perangkat GPS fisik, deployment produksi, validasi foto otomatis (keaslian KTP/SIM, kondisi kendaraan, deteksi kerusakan), serta tanda tangan elektronik dan e-Meterai resmi.

## 3. Peran dan hak akses

| Aksi | Customer | Staff | Admin Rental | Admin Pusat |
|---|:-:|:-:|:-:|:-:|
| Registrasi, login, pemulihan password | ✓ | via akun | via undangan | via akun |
| Unggah KTP/SIM | ✓ | - | - | melihat |
| Verifikasi customer | - | - | - | ✓ |
| Cari kendaraan, buat reservasi | ✓ | - | - | - |
| Bayar reservasi dan denda | ✓ | - | review | - |
| Batalkan reservasi | ✓ | - | ✓ | - |
| Handover, return, inspeksi | - | ✓ | ✓ | - |
| Ajukan sengketa denda | ✓ | - | - | - |
| Selesaikan sengketa, konfirmasi refund, catat payout | - | - | ✓ | - |
| Pelacakan GPS | miliknya | perusahaan | perusahaan | - |
| Cabang, GPS, armada, foto, arsip kendaraan | - | - | miliknya | - |
| Perawatan, kewajiban kendaraan | - | - | ✓ | - |
| Unggah MoU, persetujuan online, ajukan MoU | - | - | ✓ | - |
| Kelola perusahaan, undang admin rental | - | - | - | ✓ |
| Buat, review, aktifkan, cabut MoU | - | - | - | ✓ |
| Ringkasan bagi hasil | - | - | bagiannya | seluruhnya |

Data selalu dibatasi per perusahaan: Staff dan Admin Rental hanya melihat data perusahaannya sendiri.

## 4. Model domain

```text
rental_companies 1 ─── N branches
rental_companies 1 ─── N rental_company_agreements (MoU, versi dokumen, bagi hasil)
rental_companies 1 ─── N company_admin_invites
branches         1 ─── N vehicles
gps_devices      1 ─── 0..1 vehicles
profiles         N ─── 1 rental_companies (staff/admin)
profiles         1 ─── N reservations
vehicles         1 ─── N reservations
reservations     1 ─── N payment_orders (purpose = RESERVATION)
reservations     1 ─── 0..1 rentals
reservations     1 ─── 0..1 revenue_share_snapshots, N revenue_share_entries
rentals          1 ─── N inspections ── N inspection_items, inspection_photos
rentals          1 ─── 0..1 fines ── N fine_disputes
rentals          1 ─── N payment_orders (purpose = FINE)
rentals          1 ─── 0..1 refunds
vehicles         1 ─── N maintenances
vehicles         1 ─── N vehicle_obligations
vehicles         1 ─── N vehicle_locations
```

Tabel `payments` lama tetap ada untuk simulator bawaan. Koordinat cabang, lokasi delivery, dan lokasi kendaraan disimpan sebagai `geography(Point, 4326)` (PostGIS). Penulisan transaksi lewat fungsi database (RPC) yang atomik dan hanya dapat dipanggil oleh backend (`service_role`). Versi schema tercatat di `transrent_schema_versions`.

## 5. Antarmuka per peran

| Peran | Menu |
|---|---|
| Customer | Cari kendaraan, Reservasi saya, Rental & denda, Transaksi |
| Staff Rental | Jadwal serah terima, Jadwal pengembalian, Pelacakan kendaraan |
| Admin Rental | Ringkasan, Transaksi, Cabang & GPS, Reservasi masuk, Rental berjalan, Armada & GPS, Perawatan, Pajak & dokumen, MoU layanan |
| Admin Pusat | Ringkasan, Undangan pengelola rental, Verifikasi pelanggan, Perusahaan rental, Manajemen MoU GPS |

## 6. API

Kelompok endpoint (semua berawalan `/api`; rincian dan skema di Swagger):

| Kelompok | Contoh endpoint |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/accept-invite`, `GET /auth/me`, `POST /auth/demo-login` (mode demo) |
| Pencarian | `GET /companies`, `GET /branches/search` |
| Reservasi | `GET/POST /reservations`, `POST /reservations/:id/checkout`, `/cancel` |
| Pembayaran | `GET /payment-orders`, `POST /payment-orders/:id/checkout`, `/sync`, `POST /webhooks/midtrans` |
| Rental | `POST /reservations/:id/handover`, `GET /rentals`, `POST /rentals/:id/return`, `GET /rentals/:id/inspections` |
| Denda, sengketa, refund | `POST /rentals/:id/fine-checkout`, `POST /fines/:id/disputes`, `POST /disputes/:id/resolve`, `POST /rentals/:id/refund/confirm`, `/refund/paid` |
| GPS | `POST /tracking/location`, `GET /tracking/vehicles`, `GET /vehicles/:id/locations` |
| Armada | `GET /admin/fleet`, `GET /admin/gps/diagnostics`, `DELETE /admin/vehicles/:id` (arsip), `PUT /admin/vehicles/:id/photo`, `GET/POST/PATCH /admin/master` (cabang, GPS, kendaraan) |
| Perawatan dan kewajiban | `GET/POST /maintenance`, `POST /maintenance/:id/start`, `/complete`, `/cancel`, `GET/POST/PATCH /vehicle-obligations` |
| MoU | `GET /admin/gps-agreements`, `POST /admin/companies/:id/agreements`, `PATCH /admin/gps-agreements/:id`, `POST /rental/gps-agreements/:id/document`, `/online-simulation`, `/academic-submit`, `POST /admin/gps-agreements/:id/academic-approve`, `GET /mou/templates/:name` |
| Bagi hasil | `GET /admin/revenue-share/summary`, `GET /rental/revenue-share` |
| Admin Pusat | `GET/POST/PATCH /admin/companies`, `POST /admin/companies/:id/admin-invite`, `GET /admin/invitations`, `GET /admin/customers`, `PATCH /admin/customers/:id/verification` |
| Sistem | `GET /health`, `GET /health/deep`, `GET /openapi.json` (Swagger UI di `/api-docs/`) |
