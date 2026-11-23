# Panduan pengujian Bruno TransRent

Collection ini menggunakan data demo dalam memori dan memiliki 127 request dengan ID yang sama pada dokumen Word. Gunakan hanya backend uji; beberapa request membuat atau mengubah data. ID `veh-avanza`, `veh-vario`, `company-balimove`, email dan ekspektasi hanya cocok untuk data demo. Jangan arahkan rangkaian ini ke database produksi atau Supabase tanpa mengganti fixture dan meninjau seluruh tindakan.

## Memulai server demo

Buka PowerShell pada folder `backend` proyek dan jalankan perintah berikut. Variabel Supabase dikosongkan pada proses ini; database pengguna tidak digunakan. Midtrans Sandbox mengambil kunci Sandbox dari konfigurasi lokal backend. Jangan masukkan kunci ke collection atau kirimkan kepada orang lain.

```powershell
$env:PORT='4199'
$env:SUPABASE_URL=''
$env:SUPABASE_SERVICE_ROLE_KEY=''
$env:SUPABASE_SECRET_KEY=''
$env:SUPABASE_ANON_KEY=''
$env:ALLOW_DEMO_AUTH='true'
$env:PAYMENT_MODE='MIDTRANS_SANDBOX'
$env:GPS_INGEST_TOKEN='synthetic-gps-test-token-at-least-32-characters'
node src/server.js
```

Pastikan server lokal tidak dipakai proses lain. Di Bruno pilih **Open Collection**, pilih folder `Collection_TransRent`, lalu pilih environment **Demo**. Jalankan BB-001 dan periksa `persistenceMode: demo-in-memory` dan `paymentProvider: MIDTRANS_SANDBOX`. Hentikan jika berbeda. Setelah server dihentikan seluruh data demo hilang; mulai ulang server sebelum pengujian ulang agar data bersih. Salin ID dari respons ke environment aktif bila variabel runtime tidak terbawa di antara sesi Runner dan request individual.

## Urutan pelaksanaan

1. Jalankan secara berurutan BB-001–BB-043, lewati BB-044 dan BB-045, kemudian lanjutkan BB-046–BB-098. Jangan aktifkan **Run in parallel**. BB-043 membuat reservasi dan BB-059 membatalkannya, sehingga kendaraan siap untuk alur berikutnya. BB-044 dan BB-045 adalah alternatif pemeriksaan checkout awal dan tidak boleh dijalankan bila mengikuti urutan utama ini.
2. Jalankan BB-099 dan BB-100. Buka `checkout.redirectUrl` dari respons BB-100 di browser. Untuk QRIS Sandbox, salin alamat gambar QR dan gunakan [simulator QRIS Midtrans](https://simulator.sandbox.midtrans.com/v2/qris/index), pilih Scan QR lalu Pay pada simulator. **Jangan membayar dengan aplikasi atau dana sungguhan.**
3. Kembali ke Bruno, jalankan BB-101 dan BB-102. Lanjutkan hanya jika BB-102 mengembalikan order `PAID`. Jika masih menunggu, selesaikan pembayaran simulasi dan ulangi sinkronisasi. Reservation/order dapat kedaluwarsa; bila demikian buat reservasi baru dari BB-099.
4. Jalankan BB-103–BB-119 secara berurutan. BB-115 mengambil ID denda dari daftar rental dan menyimpannya untuk BB-116. BB-119 membuat checkout denda setelah sengketa selesai. Buka `checkout.redirectUrl`, selesaikan pembayaran melalui simulator Sandbox, lalu jalankan BB-120 dan BB-121. BB-120 harus menunjukkan `PAID` sebelum penyelesaian rental.
5. BB-122–BB-127 merupakan rangkaian kedua untuk pengembalian tanpa denda. Setelah BB-123, selesaikan checkout Sandbox di browser dan pastikan BB-124 `PAID` sebelum melanjutkan. Persetujuan refund pada demo tidak membuktikan transfer dana ke rekening. Skenario lama `refund/paid` khusus provider INTERNAL_MANUAL tidak digunakan untuk pembayaran Midtrans.

Token role dan ID sementara disimpan oleh script Bruno. Bila request individual tidak menerima nilai dari Runner, salin dari respons sebelumnya ke environment aktif: `reservationId`, `orderId`, `rentalId`, `fineId`, `disputeId`, serta ID alur kedua. Untuk BB-109–BB-110 token GPS sintetis sesuai perintah server di atas. Pada hasil PDF, HTTP 200 perlu dilengkapi pemeriksaan konten PDF secara manual.

## Status verifikasi 23 November 2026

Salinan request BB-001–BB-043 dan BB-046–BB-098 dijalankan berurutan di Bruno 4.3.0: **96/96 lulus** terhadap backend demo. Checkout reservasi melalui Midtrans Sandbox diuji secara terpisah; simulator QRIS menunjukkan PAID dan sinkronisasi backend menghasilkan order PAID serta reservasi CONFIRMED.

Rangkaian BB-103–BB-119 pertama menunjukkan 14 lulus dan 3 gagal karena ID denda tidak dibaca dengan benar. BB-115 telah diperbaiki untuk mengambil ID dari daftar rental, tetapi rangkaian Bruno setelah perbaikan belum diuji ulang. Pengajuan sengketa, penolakan akses customer, dan penyesuaian berhasil diuji langsung melalui API pada data demo (201, 403, 200). Pembayaran dan sinkronisasi denda, BB-120–BB-127, serta alternatif BB-044–BB-045 belum diverifikasi secara menyeluruh. Supabase, penyimpanan eksternal, undangan email nyata, dan transfer refund tidak dibuktikan oleh pengujian ini.

Paket ini menambahkan sebagian besar kategori dari 113 skenario terdahulu, tetapi belum ada pemetaan satu per satu yang membuktikan seluruh skenario lama telah tercakup. Beberapa ekspektasi lama telah berubah atau bergantung pada mode pembayaran yang berbeda. Jangan mencatat skenario yang belum dijalankan sebagai lulus. Tata letak Word belum melalui render visual karena renderer LibreOffice tidak tersedia.

## Pembaruan BB-127

Pengujian ulang pada 23 November 2026 menjalankan BB-124 sampai BB-127 dengan pembayaran Sandbox. Keempat request dan delapan pemeriksaan Bruno lulus. BB-127 memeriksa HTTP 200, refund APPROVED dengan nominal positif, dan rental RETURN_PENDING_REVIEW. Status tersebut berarti refund telah disetujui tetapi pencatatan payout masih diperlukan; hasil ini tidak membuktikan transfer dana. Pada pengujian awal, ekspektasi COMPLETED gagal dan kemudian dikoreksi agar sesuai dengan aturan tersebut.
