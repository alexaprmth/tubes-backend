# TransRent

Prototipe platform rental kendaraan multi-perusahaan. Dibuat untuk tugas mata kuliah Pemrograman Backend. Data yang dipakai bersifat sintetis dan pembayaran berjalan di mode simulasi/sandbox.

TransRent mengelola proses rental dari pencarian kendaraan, reservasi, pembayaran, serah terima, pelacakan GPS, pengembalian, denda, sengketa, sampai refund. Perusahaan rental bergabung melalui MoU yang diaktifkan oleh Admin Pusat.

## Fitur per peran

| Peran | Yang bisa dilakukan |
|---|---|
| Customer | Mendaftar dan mengunggah KTP/SIM, mencari kendaraan berdasarkan lokasi dan periode, memesan (pickup di cabang atau delivery maksimal 15 km), membayar, memantau rental, mengajukan sengketa denda |
| Staff Rental | Handover dengan inspeksi BEFORE, penerimaan kendaraan dengan inspeksi AFTER, memantau kendaraan aktif |
| Admin Rental | Mengelola cabang, armada, GPS, maintenance, kewajiban kendaraan, reservasi, review pembayaran, denda, sengketa, refund, dan MoU perusahaan |
| Admin Pusat | Memverifikasi customer, mengelola perusahaan rental dan undangan admin, mengelola MoU dan bagi hasil |

## Stack

- Frontend: React 18 + Vite, Leaflet/OpenStreetMap
- Backend: Node.js (Express), dokumentasi API dengan Swagger/OpenAPI
- Database: Supabase (PostgreSQL + PostGIS) dan Supabase Auth
- Pembayaran: ledger internal atau Midtrans Snap Sandbox
- GPS: simulator yang mengirim lokasi setiap 10 detik

## Prasyarat

- Node.js 22 atau lebih baru
- Untuk mode Supabase: akun dan project Supabase

## Mulai cepat (mode demo, tanpa database)

Cara tercepat untuk mencoba. Data disimpan di memori dan hilang saat backend di-restart.

```bash
git clone <url-repo> transrent-system
cd transrent-system

npm install --prefix backend
npm install --prefix frontend

# Terminal 1
npm run dev:backend      # http://localhost:4100

# Terminal 2
npm run dev:frontend     # http://localhost:5174
```

Buka `http://localhost:5174` dan masuk dengan akun demo. Semua password: `demo123`.

| Peran | Email |
|---|---|
| Customer | `customer@transrent.demo` |
| Staff Rental | `staff@balimove.demo` |
| Admin Rental | `admin@balimove.demo` |
| Admin Pusat | `central@transrent.demo` |
| Customer belum terverifikasi | `pending@transrent.demo` |

Tautan berguna saat backend berjalan:

- Dokumentasi API (Swagger): `http://localhost:4100/api-docs/`
- Health check: `http://localhost:4100/api/health` dan `/api/health/deep` (memeriksa database)

### Alur yang bisa dicoba

```text
Customer login → cari kendaraan → pilih pickup/delivery → buat reservasi → bayar
→ Staff: handover + inspeksi BEFORE → GPS aktif dan tracking di peta
→ Staff: return + inspeksi AFTER → denda/sengketa → refund → rental selesai
```

### GPS simulator

Jalankan setelah ada handover aktif (terminal ketiga):

```bash
node simulator/gps-simulator.js
```

Untuk perangkat GPS lain (PowerShell): `$env:GPS_DEVICE_ID="GPS-VARIO-01"; node simulator/gps-simulator.js`

## Mode Supabase (data tersimpan)

1. **Buat database.** Buat project Supabase yang kosong. Di SQL Editor, tempel seluruh isi `supabase/transrent-full-schema.sql` lalu Run (sebagai owner/postgres). Hasil akhirnya `SCHEMA_OK` dengan versi 010–017, 020, dan 021. File ini hanya untuk database kosong dan menolak dijalankan pada database yang sudah berisi schema TransRent.
2. **Konfigurasi.** Salin `backend/.env.example` ke `backend/.env` dan `frontend/.env.example` ke `frontend/.env`, lalu isi:
   - `backend/.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, dan `GPS_INGEST_TOKEN` (acak, minimal 32 karakter; samakan dengan yang dipakai simulator). Biarkan `ALLOW_DEMO_AUTH=false`.
   - `frontend/.env`: `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
   - `SUPABASE_SERVICE_ROLE_KEY` hanya boleh ada di backend. Jangan taruh di frontend dan jangan di-commit (`.env` sudah di `.gitignore`).
3. **Data demo (opsional).** Di Supabase Authentication → Users, buat lima akun dari tabel di atas (centang Auto Confirm User, password `demo123`). Lalu jalankan `supabase/seed/demo_seed.sql` di SQL Editor. Seed memuat perusahaan, cabang, MoU aktif, GPS, kendaraan, dan peran akun. Reservasi dan rental dibuat lewat aplikasi. Jangan jalankan seed pada database yang sudah berisi data.
4. **Jalankan** backend dan frontend seperti di atas, lalu cek `http://localhost:4100/api/health/deep`: harus menampilkan `schemaReady: true`. Jika muncul `SUPABASE_JWT_CLOCK_SKEW`, sinkronkan tanggal, jam, dan zona waktu komputer.

Memeriksa versi schema yang terpasang: `select version from public.transrent_schema_versions order by version;`

## Pembayaran

Default `PAYMENT_MODE=INTERNAL_MANUAL`: customer mendeklarasikan pembayaran, admin me-review, lalu receipt diterbitkan. Tidak ada uang nyata.

Untuk Midtrans Snap Sandbox, isi di `backend/.env`:

```env
PAYMENT_MODE=MIDTRANS_SANDBOX
MIDTRANS_SERVER_KEY=<server-key-sandbox>
MIDTRANS_IS_PRODUCTION=false
MIDTRANS_ENABLED_PAYMENTS=other_qris
```

dan `VITE_MIDTRANS_CLIENT_KEY=<client-key-sandbox>` di `frontend/.env`, lalu restart backend dan frontend. Server Key tidak boleh masuk ke frontend. Untuk webhook otomatis, arahkan Notification URL Midtrans ke `POST /api/webhooks/midtrans` melalui URL HTTPS yang bisa dijangkau Midtrans; tanpa itu, status disinkronkan lewat endpoint backend.

## Pengujian

```bash
npm test                                             # tes backend (selalu memakai data demo sintetis)
npm run build                                        # build frontend
npm ci --prefix supabase/tests --ignore-scripts
npm test --prefix supabase/tests                     # tes schema SQL di database lokal (PGlite, tanpa menyentuh Supabase)
```

Tes schema memakai PostGIS tiruan, jadi geometri dan koneksi paralel yang sebenarnya belum teruji. Pengujian black box API memakai koleksi Bruno di `outputs/TransRent_Black_Box_Testing/TransRent_Bruno_Terbaru/` (panduan: `Panduan_Bruno.md`).

## Struktur folder

```text
backend/     API Express, logika domain, tes (src/)
frontend/    Aplikasi React + Vite (src/)
simulator/   Simulator pengirim lokasi GPS
supabase/    transrent-full-schema.sql, seed/demo_seed.sql, tests/
docs/        Requirement dan template MoU (docx/pdf)
outputs/     Koleksi dan skenario pengujian black box (Bruno)
```

## Dokumentasi

[Requirement](docs/TRANSRENT_REQUIREMENT.md): aturan bisnis, peran, model domain, sitemap, dan kontrak API. Template MoU fisik dan digital (docx/pdf) ada di `docs/templates/` dan diunduh lewat menu MoU layanan.

## Batasan

- Pembayaran hanya ledger internal atau Midtrans Sandbox; belum ada settlement nyata.
- MoU online adalah simulasi akademik, bukan tanda tangan elektronik atau e-Meterai resmi.
- Lokasi GPS berasal dari simulator; belum ada perangkat GPS nyata.
- Validasi foto (keaslian KTP/SIM, kondisi kendaraan) ditunda.
- Belum tersedia: WhatsApp/notifikasi, geofencing, dan deployment produksi.
