from __future__ import annotations

import json
import os
import shutil
import zipfile
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor


ROOT = Path(r"C:\Kuliah\SEMESTER 7\Pemrograman Backend\transrent-system")
OUT = ROOT / "outputs" / "TransRent_Black_Box_Testing"
TMP = ROOT / "tmp" / "transrent_blackbox_build"
DOCX_PATH = OUT / "TransRent_Skenario_Pengujian_Black_Box.docx"
ZIP_PATH = OUT / "TransRent_Postman_Black_Box_Collection.zip"


def add_case(cases, section, case_id, scenario, data, expected, group=None):
    cases.append({
        "section": section,
        "id": case_id,
        "scenario": scenario,
        "data": data,
        "expected": expected,
        "group": group,
    })


cases = []

# The table content is intentionally kept to the four-column structure used by the reference.
add_case(cases, "Kesiapan API dan Dokumentasi", "TC-API-01", "Memeriksa ketersediaan backend", "GET /api/health tanpa autentikasi", "Sistem mengembalikan HTTP 200, ok bernilai true, dan informasi service tersedia.")
add_case(cases, "Kesiapan API dan Dokumentasi", "TC-API-02", "Memeriksa kesiapan database dan skema", "GET /api/health/deep tanpa autentikasi", "Jika database dan migration siap, sistem mengembalikan HTTP 200 dan schemaReady bernilai true. Jika migration belum siap, sistem mengembalikan HTTP 503 dengan pesan yang informatif.")
add_case(cases, "Kesiapan API dan Dokumentasi", "TC-API-03", "Menampilkan kontrak OpenAPI", "GET /api/openapi.json tanpa autentikasi", "Sistem mengembalikan HTTP 200 dan objek paths berisi endpoint TransRent.")

add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-01", "Login customer dengan kredensial valid", "POST /api/auth/login atau /api/auth/demo-login; email customer@transrent.demo dan password demo123", "Sistem mengembalikan HTTP 200, data user ber-role CUSTOMER, dan accessToken dapat digunakan untuk endpoint terlindungi.", "Login")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-02", "Login staff rental dengan kredensial valid", "POST endpoint login; email staff@balimove.demo dan password demo123", "Sistem mengembalikan HTTP 200 dan data user ber-role STAFF.", "Login")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-03", "Login Admin Rental dengan kredensial valid", "POST endpoint login; email admin@balimove.demo dan password demo123", "Sistem mengembalikan HTTP 200 dan data user ber-role RENTAL_ADMIN.", "Login")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-04", "Login Admin Pusat dengan kredensial valid", "POST endpoint login; email central@transrent.demo dan password demo123", "Sistem mengembalikan HTTP 200 dan data user ber-role CENTRAL_ADMIN.", "Login")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-05", "Login dengan password salah", "POST endpoint login; email customer valid dan password salah", "Sistem menolak login dengan HTTP 401 dan tidak memberikan accessToken.", "Validasi kredensial")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-06", "Registrasi customer dengan data valid", "POST /api/auth/register; nama, email unik, password, nomor KTP, dan nomor SIM valid", "Sistem membuat akun customer dengan HTTP 201 dan status verifikasi awal PENDING.", "Registrasi")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-07", "Registrasi menggunakan email yang sudah terdaftar", "POST /api/auth/register; email customer@transrent.demo", "Sistem menolak registrasi dengan HTTP 400 atau 409 dan menampilkan pesan email sudah digunakan.", "Registrasi")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-08", "Membaca profil user yang sedang login", "GET /api/auth/me dengan Bearer customerToken", "Sistem mengembalikan HTTP 200 dan user sesuai token.", "Profil dan sesi")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-09", "Mengakses profil tanpa autentikasi", "GET /api/auth/me tanpa header Authorization", "Sistem menolak akses dengan HTTP 401.", "Profil dan sesi")
add_case(cases, "Manajemen Autentikasi dan Otorisasi", "TC-AUTH-10", "Refresh sesi dengan refresh token tidak valid", "POST /api/auth/refresh; refreshToken palsu atau kosong", "Sistem menolak permintaan dengan HTTP 401.", "Profil dan sesi")

add_case(cases, "Perusahaan dan Pencarian Kendaraan", "TC-PUB-01", "Menampilkan perusahaan rental aktif", "GET /api/companies tanpa autentikasi", "Sistem mengembalikan HTTP 200 dan array companies berisi perusahaan aktif beserta cabangnya.", "Perusahaan")
add_case(cases, "Perusahaan dan Pencarian Kendaraan", "TC-PUB-02", "Mencari kendaraan berdasarkan lokasi dan periode valid", "GET /api/branches/search?latitude=-8.6884&longitude=115.2631&startDate={{startDate}}&endDate={{endDate}}&type=ALL", "Sistem mengembalikan HTTP 200, array results, jarak kendaraan, dan informasi delivery radius.", "Pencarian")
add_case(cases, "Perusahaan dan Pencarian Kendaraan", "TC-PUB-03", "Mencari kendaraan tanpa lokasi yang valid", "GET /api/branches/search dengan latitude bukan angka", "Sistem menolak pencarian dengan HTTP 400 dan pesan lokasi customer diperlukan.", "Pencarian")
add_case(cases, "Perusahaan dan Pencarian Kendaraan", "TC-PUB-04", "Memfilter kendaraan berdasarkan tipe", "GET /api/branches/search dengan type=MOTORCYCLE", "Sistem mengembalikan HTTP 200 dan setiap kendaraan pada results bertipe MOTORCYCLE.", "Pencarian")
add_case(cases, "Perusahaan dan Pencarian Kendaraan", "TC-PUB-05", "Menampilkan reservasi tanpa autentikasi", "GET /api/reservations tanpa header Authorization", "Sistem menolak akses dengan HTTP 401.", "Akses data")

add_case(cases, "Manajemen Reservasi", "TC-RES-01", "Membuat reservasi dengan periode tidak valid", "POST /api/reservations; endDate sama atau lebih awal dari startDate", "Sistem menolak reservasi dengan HTTP 400.")
add_case(cases, "Manajemen Reservasi", "TC-RES-02", "Membuat reservasi delivery di luar radius", "POST /api/reservations; pickupMode DELIVERY dan lokasi lebih dari 15 km dari cabang", "Sistem menolak reservasi dengan HTTP 400 dan memberi informasi batas radius delivery.")
add_case(cases, "Manajemen Reservasi", "TC-RES-03", "Membuat reservasi dengan role bukan customer", "POST /api/reservations menggunakan staffToken", "Sistem menolak operasi dengan HTTP 403.")
add_case(cases, "Manajemen Reservasi", "TC-RES-04", "Membuat reservasi pickup dengan data valid", "POST /api/reservations; vehicleId hasil pencarian, startDate hari ini, endDate tiga hari setelahnya, pickupMode PICKUP", "Sistem mengembalikan HTTP 201, reservation berstatus PENDING_PAYMENT, dan rentalAmount, depositAmount, serta totalAmount dihitung server.")
add_case(cases, "Manajemen Reservasi", "TC-RES-05", "Membuat reservasi pada kendaraan dan periode yang sama", "POST /api/reservations dengan kendaraan dan periode yang sudah dipesan", "Sistem menolak benturan ketersediaan dengan HTTP 409.")
add_case(cases, "Manajemen Reservasi", "TC-RES-06", "Menampilkan reservasi milik customer", "GET /api/reservations dengan customerToken", "Sistem mengembalikan HTTP 200 dan hanya reservasi customer tersebut.")
add_case(cases, "Manajemen Reservasi", "TC-RES-07", "Membatalkan reservasi tanpa alasan", "POST /api/reservations/:id/cancel; reason kosong", "Sistem menolak pembatalan dengan HTTP 400.")
add_case(cases, "Manajemen Reservasi", "TC-RES-08", "Membatalkan reservasi sebelum handover", "POST /api/reservations/:id/cancel; alasan pembatalan valid", "Sistem mengembalikan HTTP 200, status reservasi CANCELLED, dan informasi refund sesuai provider pembayaran.")

add_case(cases, "Handover dan Rental Aktif", "TC-HAND-01", "Membuat reservasi untuk alur rental aktif", "POST /api/reservations dengan kendaraan kedua dari perusahaan Admin Rental hasil pencarian dan periode hari ini sampai tiga hari berikutnya", "Sistem mengembalikan HTTP 201 dan reservationId tersimpan untuk pengujian handover.", "Persiapan")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-01A", "Membuat checkout Midtrans sebelum handover", "POST /api/reservations/:id/checkout dengan customerToken; paymentProvider MIDTRANS_SANDBOX", "Sistem mengembalikan HTTP 200, order tersimpan, dan checkout memuat token atau redirectUrl untuk dibuka pada halaman Sandbox Midtrans.", "Persiapan")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-01B", "Menyinkronkan pembayaran Midtrans sebelum handover", "POST /api/payment-orders/:id/sync setelah pembayaran Sandbox diselesaikan melalui web", "Sistem membaca status dari Midtrans. Jika transaksi telah dibayar, order berstatus PAID dan reservasi berubah menjadi CONFIRMED; jika belum, sistem mengembalikan status waiting tanpa mengubah reservasi.", "Persiapan")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-02", "Handover menggunakan role customer", "POST /api/reservations/:id/handover dengan customerToken", "Sistem menolak handover dengan HTTP 403.", "Handover")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-03", "Handover dengan data inspeksi tidak valid", "POST /api/reservations/:id/handover; staffPhotos berisi path atau format bukan data URL gambar", "Sistem menolak inspeksi dengan HTTP 400.", "Handover")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-04", "Handover dengan inspeksi BEFORE valid", "POST /api/reservations/:id/handover dengan adminToken dan checklist valid", "Sistem mengembalikan HTTP 200, membuat rental berstatus ACTIVE, dan menyimpan inspeksi BEFORE.", "Handover")
add_case(cases, "Handover dan Rental Aktif", "TC-HAND-05", "Mengulangi handover pada reservasi yang sama", "POST endpoint handover untuk reservationId yang sudah menjadi rental", "Sistem menolak operasi dengan HTTP 409.", "Handover")
add_case(cases, "Handover dan Rental Aktif", "TC-RENT-01", "Menampilkan daftar rental customer", "GET /api/rentals dengan customerToken", "Sistem mengembalikan HTTP 200 dan rental aktif milik customer tersedia pada array rentals.")

add_case(cases, "GPS dan Tracking", "TC-GPS-01", "Mengirim telemetry tanpa token GPS", "POST /api/tracking/location tanpa header X-GPS-Token", "Jika GPS_INGEST_TOKEN aktif, sistem mengembalikan HTTP 401. Jika konfigurasi token belum tersedia, sistem mengembalikan HTTP 503.")
add_case(cases, "GPS dan Tracking", "TC-GPS-02", "Mengirim telemetry dengan koordinat tidak valid", "POST /api/tracking/location; latitude di luar -90 sampai 90 atau heading di luar 0 sampai kurang dari 360, dengan token valid", "Sistem menolak telemetry dengan HTTP 400.")
add_case(cases, "GPS dan Tracking", "TC-GPS-03", "Mengirim telemetry kendaraan rental aktif", "POST /api/tracking/location; deviceId kendaraan aktif, latitude dan longitude valid, X-GPS-Token valid", "Sistem mengembalikan HTTP 201 dan menyimpan location pada rental aktif.")
add_case(cases, "GPS dan Tracking", "TC-GPS-04", "Menampilkan kendaraan yang sedang dilacak", "GET /api/tracking/vehicles dengan customerToken", "Sistem mengembalikan HTTP 200 dan kendaraan rental aktif yang diizinkan tampil.")
add_case(cases, "GPS dan Tracking", "TC-GPS-05", "Menampilkan histori lokasi kendaraan milik customer", "GET /api/vehicles/:id/locations dengan customerToken", "Sistem mengembalikan HTTP 200 dan lokasi hanya berasal dari rental aktif customer tersebut.")

add_case(cases, "Return Denda dan Dispute", "TC-RET-01", "Return dengan nominal kerusakan negatif", "POST /api/rentals/:id/return; damageItems.amount bernilai negatif", "Sistem menolak return dengan HTTP 400 dan tidak mengubah status rental.", "Return")
add_case(cases, "Return Denda dan Dispute", "TC-RET-02", "Return dengan kerusakan dan denda valid", "POST /api/rentals/:id/return; actualReturnDate hari ini, returnMethod SELF_RETURN, damageItems melebihi deposit", "Sistem mengembalikan HTTP 200, membuat inspeksi AFTER, denda ISSUED, refund PENDING_CONFIRMATION, dan rental RETURN_PENDING_REVIEW.", "Return")
add_case(cases, "Return Denda dan Dispute", "TC-RET-03", "Menampilkan settlement setelah return", "GET /api/rentals dengan customerToken", "Sistem mengembalikan HTTP 200 dan settlement memuat fineTotal, depositApplied, balanceDue, refundAmount, serta status dispute.", "Return")
add_case(cases, "Return Denda dan Dispute", "TC-FINE-01", "Mengajukan dispute denda", "POST /api/fines/:id/disputes; reason valid", "Sistem mengembalikan HTTP 201 dan dispute berstatus OPEN.", "Dispute")
add_case(cases, "Return Denda dan Dispute", "TC-FINE-02", "Memutus dispute menggunakan role customer", "POST /api/disputes/:id/resolve dengan customerToken", "Sistem menolak pemutusan dispute dengan HTTP 403.", "Dispute")
add_case(cases, "Return Denda dan Dispute", "TC-FINE-03", "Memutus dispute dengan keputusan ADJUSTED", "POST /api/disputes/:id/resolve dengan adminToken, decision ADJUSTED, amount tidak melebihi denda awal, dan notes valid", "Sistem mengembalikan HTTP 200 dan denda menggunakan nominal penyesuaian.", "Dispute")
add_case(cases, "Return Denda dan Dispute", "TC-FINE-04", "Membuat checkout Midtrans untuk selisih denda", "POST /api/rentals/:id/fine-checkout dengan customerToken setelah dispute selesai", "Sistem mengembalikan HTTP 200, membuat payment order denda, dan menyediakan token atau redirectUrl checkout Midtrans.", "Pelunasan denda")
add_case(cases, "Return Denda dan Dispute", "TC-FINE-05", "Menyinkronkan pembayaran selisih denda dari Midtrans", "POST /api/payment-orders/:id/sync setelah pembayaran denda diselesaikan melalui web Sandbox", "Jika pembayaran berhasil, order dan finePayment berstatus PAID. Jika belum selesai, sistem mengembalikan status waiting tanpa membuat pembayaran duplikat.", "Pelunasan denda")
add_case(cases, "Return Denda dan Dispute", "TC-REF-01", "Mengonfirmasi refund setelah denda dilunasi", "POST /api/rentals/:id/refund/confirm dengan adminToken", "Sistem mengembalikan HTTP 200 dan rental menjadi COMPLETED ketika seluruh kewajiban telah selesai.", "Refund")

add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-01", "Mengakses data master menggunakan customer", "GET /api/admin/master dengan customerToken", "Sistem menolak akses dengan HTTP 403.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-02", "Menambahkan entitas master yang tidak dikenal", "POST /api/admin/master/unknown dengan adminToken", "Sistem menolak jenis entitas dengan HTTP 400.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-03", "Menambahkan cabang dengan koordinat tidak valid", "POST /api/admin/master/branches; latitude atau longitude di luar rentang", "Sistem menolak data cabang dengan HTTP 400.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-04", "Menambahkan cabang dengan data valid", "POST /api/admin/master/branches; name, address, latitude, longitude valid", "Sistem mengembalikan HTTP 201 dan record cabang tersimpan.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-05", "Menambahkan perangkat GPS dengan status tidak valid", "POST /api/admin/master/devices; status UNKNOWN", "Sistem menolak perangkat dengan HTTP 400.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-06", "Menambahkan perangkat GPS dengan data valid", "POST /api/admin/master/devices; deviceCode unik dan status READY", "Sistem mengembalikan HTTP 201 dan record perangkat tersimpan.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-07", "Menambahkan deviceCode yang sudah digunakan", "POST /api/admin/master/devices menggunakan deviceCode yang sama", "Sistem menolak duplikasi dengan HTTP 409.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-08", "Menambahkan kendaraan dengan data valid", "POST /api/admin/master/vehicles; branchId dan gpsDeviceId satu perusahaan, tarif dan deposit bilangan bulat", "Sistem mengembalikan HTTP 201 dan record kendaraan tersimpan.")
add_case(cases, "Master Armada dan Perangkat GPS", "TC-MASTER-09", "Mengubah data kendaraan yang belum dipakai transaksi", "PATCH /api/admin/master/vehicles/:id; data kendaraan valid dan status AVAILABLE", "Sistem mengembalikan HTTP 200 dan perubahan kendaraan tersimpan.")

add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-01", "Menampilkan ringkasan operasional Admin Rental", "GET /api/admin/summary dengan adminToken", "Sistem mengembalikan HTTP 200 dan summary memuat perusahaan, cabang, kendaraan, reservasi, rental, dan customer terverifikasi.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-02", "Menampilkan armada sesuai lingkup perusahaan", "GET /api/admin/fleet dengan adminToken", "Sistem mengembalikan HTTP 200 dan fleet hanya memuat armada perusahaan Admin Rental.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-03", "Menampilkan daftar customer untuk verifikasi", "GET /api/admin/customers dengan centralToken", "Sistem mengembalikan HTTP 200 dan array customers tersedia.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-04", "Mengubah status verifikasi customer", "PATCH /api/admin/customers/:id/verification; status VERIFIED dengan centralToken", "Sistem mengembalikan HTTP 200 dan verificationStatus customer menjadi VERIFIED.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-05", "Mengubah verifikasi dengan status tidak valid", "PATCH endpoint verifikasi; status UNKNOWN", "Sistem menolak perubahan dengan HTTP 400.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-06", "Mengakses daftar customer menggunakan Admin Rental", "GET /api/admin/customers dengan adminToken", "Sistem menolak akses dengan HTTP 403.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-07", "Menampilkan seluruh agreement GPS sebagai Admin Pusat", "GET /api/admin/gps-agreements dengan centralToken", "Sistem mengembalikan HTTP 200 dan daftar agreement tersedia.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-08", "Menampilkan agreement perusahaan sebagai Admin Rental", "GET /api/rental/gps-agreements dengan adminToken", "Sistem mengembalikan HTTP 200 dan agreement dibatasi pada perusahaan Admin Rental.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-09", "Mengakses agreement rental menggunakan customer", "GET /api/rental/gps-agreements dengan customerToken", "Sistem menolak akses dengan HTTP 403.")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-10", "Menambahkan perusahaan rental baru", "POST /api/admin/companies; nama unik dan creationKey UUID dengan centralToken", "Sistem mengembalikan HTTP 201 dan perusahaan baru berstatus PENDING.", "Perusahaan rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-11", "Mengulangi pembuatan perusahaan dengan creationKey sama", "POST endpoint perusahaan menggunakan creationKey yang sama", "Sistem melanjutkan checkpoint dan mengembalikan perusahaan dengan ID yang sama.", "Perusahaan rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-12", "Mengubah perusahaan dengan status tidak valid", "PATCH /api/admin/companies/:id; status UNKNOWN", "Sistem menolak perubahan dengan HTTP 400.", "Perusahaan rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-13", "Mengaktifkan perusahaan rental baru", "PATCH /api/admin/companies/:id; status ACTIVE", "Sistem mengembalikan HTTP 200 dan status perusahaan menjadi ACTIVE.", "Perusahaan rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-14", "Mengundang Admin Rental dengan email tidak valid", "POST /api/admin/companies/:id/admin-invite; email bukan format email", "Sistem menolak undangan dengan HTTP 400.", "Undangan Admin Rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-15", "Mengundang Admin Rental dengan data valid", "POST /api/admin/companies/:id/admin-invite; email unik dan nama valid", "Sistem mengembalikan HTTP 201 dan status undangan SENT atau checkpoint undangan tersimpan. Memerlukan Supabase Auth untuk pengiriman email nyata.", "Undangan Admin Rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-16", "Menampilkan daftar undangan sebagai Admin Pusat", "GET /api/admin/invitations dengan centralToken", "Sistem mengembalikan HTTP 200 dan array invitations tersedia.", "Undangan Admin Rental")
add_case(cases, "Operasional Admin dan Onboarding", "TC-ADMIN-17", "Menampilkan daftar undangan menggunakan customer", "GET /api/admin/invitations dengan customerToken", "Sistem menolak akses dengan HTTP 403.", "Undangan Admin Rental")

add_case(cases, "Maintenance Kendaraan", "TC-MAINT-01", "Menampilkan maintenance menggunakan customer", "GET /api/maintenance dengan customerToken", "Sistem menolak akses dengan HTTP 403.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-02", "Membuat maintenance dengan tipe tidak valid", "POST /api/maintenance; vehicleId valid tetapi type UNKNOWN", "Sistem menolak pembuatan maintenance dengan HTTP 400.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-03", "Membuat jadwal maintenance valid", "POST /api/maintenance; vehicleId master, type SERVICE atau REPAIR, title valid", "Sistem mengembalikan HTTP 201, maintenance berstatus SCHEDULED, dan kendaraan diblokir dari ketersediaan.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-04", "Memulai maintenance", "POST /api/maintenance/:id/start dengan adminToken", "Sistem mengembalikan HTTP 200 dan status maintenance menjadi IN_PROGRESS.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-05", "Memulai ulang maintenance yang sudah berjalan", "POST endpoint start untuk maintenance berstatus IN_PROGRESS", "Sistem menolak transisi status dengan HTTP 409.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-06", "Menyelesaikan maintenance", "POST /api/maintenance/:id/complete dengan adminToken", "Sistem mengembalikan HTTP 200 dan status menjadi COMPLETED; kendaraan dapat kembali AVAILABLE jika tidak ada guard lain.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-07", "Membuat maintenance kedua untuk uji pembatalan", "POST /api/maintenance; kendaraan master sudah AVAILABLE kembali", "Sistem mengembalikan HTTP 201 dan maintenance kedua berstatus SCHEDULED.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-08", "Membatalkan maintenance", "POST /api/maintenance/:id/cancel dengan adminToken", "Sistem mengembalikan HTTP 200 dan status maintenance menjadi CANCELLED.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-09", "Mengubah status maintenance menggunakan staff", "POST endpoint start dengan staffToken", "Sistem menolak operasi dengan HTTP 403.")
add_case(cases, "Maintenance Kendaraan", "TC-MAINT-10", "Menampilkan daftar maintenance sesuai lingkup", "GET /api/maintenance dengan adminToken", "Sistem mengembalikan HTTP 200 dan array maintenance tersedia.")

add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-02", "Membuat reservasi untuk uji refund deposit", "POST /api/reservations; masterVehicleId, periode hari ini sampai tiga hari berikutnya, pickupMode PICKUP", "Sistem mengembalikan HTTP 201 dan reservation tersimpan.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-03", "Membuat checkout Midtrans untuk reservasi refund deposit", "POST /api/reservations/:id/checkout dengan customerToken", "Sistem mengembalikan HTTP 200 dan menyediakan token atau redirectUrl checkout Midtrans.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-03A", "Menyinkronkan pembayaran reservasi refund deposit", "POST /api/payment-orders/:id/sync setelah pembayaran Sandbox diselesaikan melalui web", "Jika pembayaran berhasil, order PAID dan reservasi CONFIRMED; jika belum, sistem mengembalikan status waiting.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-04", "Handover reservasi refund deposit", "POST /api/reservations/:id/handover dengan adminToken dan inspeksi valid", "Sistem mengembalikan HTTP 200 dan rental menjadi ACTIVE.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-05", "Return tanpa kerusakan", "POST /api/rentals/:id/return dengan returnMethod SELF_RETURN dan damageItems kosong", "Sistem mengembalikan HTTP 200, refund dibuat dengan nominal deposit, dan rental RETURN_PENDING_REVIEW.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-06", "Menyetujui refund deposit", "POST /api/rentals/:id/refund/confirm dengan adminToken", "Sistem mengembalikan HTTP 200 dan mencatat status refund sesuai settlement rental setelah pembayaran Midtrans berhasil.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-07", "Mencatat payout refund deposit", "POST /api/rentals/:id/refund/paid; reference valid, dijalankan pada provider INTERNAL_MANUAL", "Sistem mengembalikan HTTP 200, refund PAID, dan rental COMPLETED.")
add_case(cases, "Refund Deposit Tanpa Denda", "TC-REF-08", "Mengulangi pencatatan payout refund", "POST endpoint refund/paid untuk rental yang sudah PAID", "Sistem mengembalikan HTTP 200 tanpa membuat payout duplikat.")

add_case(cases, "Integrasi Midtrans Sandbox", "TC-MID-01", "Membuat reservasi untuk checkout Midtrans", "POST /api/reservations; dijalankan saat paymentProvider MIDTRANS_SANDBOX", "Sistem mengembalikan HTTP 201.")
add_case(cases, "Integrasi Midtrans Sandbox", "TC-MID-02", "Membuat token checkout Midtrans", "POST /api/reservations/:id/checkout dengan customerToken", "Sistem mengembalikan HTTP 200, order tersimpan, dan checkout memuat token atau redirectUrl.")
add_case(cases, "Integrasi Midtrans Sandbox", "TC-MID-03", "Menerima webhook dengan signature tidak valid", "POST /api/webhooks/midtrans; payload status transaksi dan signature_key palsu", "Sistem menolak webhook dengan HTTP 401.")
add_case(cases, "Integrasi Midtrans Sandbox", "TC-MID-04", "Sinkronisasi status payment order setelah pembayaran web", "POST /api/payment-orders/:id/sync; checkout sudah dibuat dan pembayaran Sandbox sudah dicoba", "Sistem mengembalikan order dengan status PAID jika pembayaran selesai, atau waiting jika status Midtrans belum berubah.")
add_case(cases, "Integrasi Midtrans Sandbox", "TC-MID-05", "Menampilkan daftar payment order Midtrans", "GET /api/payment-orders dengan customerToken", "Sistem mengembalikan HTTP 200 dan daftar order sesuai lingkup customer.")

add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-01", "Mengunduh template MoU oleh Admin Rental", "GET /api/mou/templates/mou-transrent-digital.pdf dengan adminToken", "Sistem mengembalikan HTTP 200 dengan Content-Type application/pdf.", "Template")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-02", "Mengunduh template MoU menggunakan customer", "GET endpoint template dengan customerToken", "Sistem menolak akses dengan HTTP 403.", "Template")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-03", "Mengakses daftar MoU rental menggunakan customer", "GET /api/rental/gps-agreements dengan customerToken", "Sistem menolak akses dengan HTTP 403.", "Akses dan permintaan")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-04", "Mengirim permintaan MoU baru", "POST /api/admin/companies/:companyId/agreements dengan centralToken dan notes valid", "Sistem mengembalikan HTTP 201 dan agreement berstatus PENDING.", "Akses dan permintaan")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-05", "Menampilkan MoU milik perusahaan Admin Rental", "GET /api/rental/gps-agreements dengan adminToken", "Sistem mengembalikan HTTP 200 dan agreement sesuai perusahaan.", "Akses dan permintaan")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-06", "Membaca ketentuan simulasi online", "GET /api/mou/online-terms dengan adminToken", "Sistem mengembalikan HTTP 200, version, termsHash, clauses, checks, dan schemaReady.", "Simulasi online")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-07", "Membaca ketentuan simulasi menggunakan customer", "GET /api/mou/online-terms dengan customerToken", "Sistem menolak akses dengan HTTP 403.", "Simulasi online")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-08", "Mengirim persetujuan online yang tidak lengkap", "POST /api/rental/gps-agreements/:id/online-simulation; salah satu consents false atau kosong", "Sistem menolak pengajuan dengan HTTP 400.", "Simulasi online")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-09", "Membuat draf MoU simulasi online dengan persetujuan lengkap", "POST endpoint online-simulation; termsVersion dan termsHash dari server, empat consent true, includeSimulatedMeterai true, expiresAt masa depan", "Sistem mengembalikan HTTP 201, receipt mode ACADEMIC_SIMULATION tersimpan, dan status MoU resmi tetap PENDING.", "Simulasi online")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-10", "Mengulangi pembuatan draf simulasi online", "POST endpoint online-simulation untuk agreement yang sudah memiliki receipt", "Sistem menolak pembuatan receipt kedua dengan HTTP 409.", "Simulasi online")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-11", "Mengunggah PDF final MoU yang valid", "POST /api/rental/gps-agreements/:id/document; data URL PDF, stampType valid, kedua pihak true, signedAt hari ini, expiresAt masa depan", "Sistem mengembalikan HTTP 200, status PENDING, dan metadata hash dokumen tersimpan.", "Review final")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-12", "Mengaktifkan MoU dengan hash review yang salah", "PATCH /api/admin/gps-agreements/:id; status ACTIVE, reviewed true, reviewedSha256 tidak sama dengan hash dokumen", "Sistem menolak aktivasi dengan HTTP 409.", "Review final")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-13", "Mengaktifkan MoU setelah review hash yang benar", "PATCH endpoint agreement; status ACTIVE, reviewed true, reviewedSha256 sama dengan metadata SHA-256", "Sistem mengembalikan HTTP 200, status ACTIVE, dan gpsTrackingAllowed true.", "Review final")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-14", "Mengunduh PDF final MoU oleh Admin Rental", "GET /api/gps-agreements/:id/document dengan adminToken", "Sistem mengembalikan HTTP 200 dengan Content-Type application/pdf.", "Download privat")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-15", "Mengunduh PDF final MoU menggunakan customer", "GET endpoint dokumen final dengan customerToken", "Sistem menolak akses dengan HTTP 403.", "Download privat")
add_case(cases, "MoU GPS dan Simulasi Online", "TC-MOU-16", "Mengunduh PDF simulasi online", "GET /api/gps-agreements/:id/online-simulation/document dengan adminToken", "Sistem mengembalikan HTTP 200 dengan Content-Type application/pdf dan dokumen tidak mengubah dokumen final.", "Download privat")


case_meta = {item["id"]: item for item in cases}


def ev(listen, lines):
    return {"listen": listen, "script": {"type": "text/javascript", "exec": lines}}


def status_lines(statuses, label=None):
    values = statuses if isinstance(statuses, list) else [statuses]
    label = label or "status code sesuai skenario"
    if len(values) == 1:
        return [
            f'pm.test("{label}", function () {{',
            f'    pm.expect(pm.response.code).to.eql({values[0]});',
            '});',
        ]
    joined = ", ".join(str(v) for v in values)
    return [
        f'pm.test("{label}", function () {{',
        f'    pm.expect([{joined}]).to.include(pm.response.code);',
        '});',
    ]


def json_lines():
    return [
        'pm.test("response Content-Type JSON", function () {',
        '    pm.expect(pm.response.headers.get("Content-Type") || "").to.include("application/json");',
        '});',
    ]


def add_req(folder, case_id, name, method, path, token=None, body=None, tests=None, prereq=None, skip_expr=None, headers=None, is_file=False):
    if case_id not in case_meta:
        raise RuntimeError(f"Request case is not documented: {case_id}")
    events = []
    pre_lines = []
    if skip_expr:
        pre_lines.extend([
            f'if ({skip_expr}) {{',
            '    pm.execution.skipRequest();',
            '}',
        ])
    if prereq:
        pre_lines.extend(prereq)
    if pre_lines:
        events.append(ev("prerequest", pre_lines))
    test_lines = []
    if tests:
        test_lines.extend(tests)
    if not test_lines:
        test_lines.extend(status_lines(200))
    events.append(ev("test", test_lines))

    hdrs = []
    if body is not None:
        hdrs.append({"key": "Content-Type", "value": "application/json", "type": "text"})
    if token:
        hdrs.append({"key": "Authorization", "value": f"Bearer {{{{{token}Token}}}}", "type": "text"})
    if headers:
        hdrs.extend(headers)
    request = {
        "method": method,
        "header": hdrs,
        # Keep the URL as a collection-schema string. Postman versions that
        # import a raw-only Url object can leave the request URL field empty.
        # A string URL is rendered reliably while still resolving baseUrl.
        "url": "{{baseUrl}}" + path,
    }
    if body is not None:
        request["body"] = {"mode": "raw", "raw": body, "options": {"raw": {"language": "json"}}}
    item = {"name": f"[{case_id}] {name}", "event": events, "request": request, "response": []}
    folder.setdefault("item", []).append(item)
    request_case_ids.add(case_id)


def custom_json_assertions(lines):
    return json_lines() + lines


request_case_ids = set()
folders = []


def folder(name):
    item = {"name": name, "item": []}
    folders.append(item)
    return item


# Setup and public API.
f = folder("00 Setup and API")
date_setup = [
    # Postman's sandbox may not expose Intl. Makassar is UTC+08:00, so derive
    # the local calendar date using a fixed offset instead.
    'const makassarNow = new Date(Date.now() + (8 * 60 * 60 * 1000));',
    'const today = makassarNow.toISOString().slice(0, 10);',
    'function addDays(value, amount) { const d = new Date(value + "T12:00:00+08:00"); d.setUTCDate(d.getUTCDate() + amount); return d.toISOString().slice(0, 10); }',
    'pm.environment.set("today", today);',
    'pm.environment.set("startDate", today);',
    'pm.environment.set("endDate", addDays(today, 3));',
    'pm.environment.set("nextStartDate", today);',
    'pm.environment.set("nextEndDate", addDays(today, 3));',
    'pm.environment.set("mouExpiresAt", addDays(today, 30));',
    'pm.environment.set("farDeliveryLatitude", "-8.7000");',
    'pm.environment.set("farDeliveryLongitude", "115.5000");',
    '["rentalPaid", "finePaid", "cleanPaid", "midtransPaid"].forEach(function (key) { pm.environment.unset(key); });',
    'const health = pm.response.json();',
    'pm.environment.set("paymentProvider", health.paymentProvider || "UNKNOWN");',
    'pm.environment.set("persistenceMode", health.persistenceMode || "UNKNOWN");',
]
add_req(f, "TC-API-01", "Health endpoint", "GET", "/health", tests=status_lines(200, "health mengembalikan HTTP 200") + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.ok).to.eql(true);',
]) + date_setup)
add_req(f, "TC-API-02", "Deep health endpoint", "GET", "/health/deep", tests=status_lines([200, 503], "deep health merespons status kesiapan") + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j).to.have.property("database");',
]))
add_req(f, "TC-API-03", "OpenAPI document", "GET", "/openapi.json", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.paths).to.be.an("object");',
    'pm.expect(j.paths).to.have.property("/api/reservations");',
]))


f = folder("01 Authentication and Authorization")
for case_id, label, email_var, token_var, role in [
    ("TC-AUTH-01", "Login customer", "customerEmail", "customer", "CUSTOMER"),
    ("TC-AUTH-02", "Login staff", "staffEmail", "staff", "STAFF"),
    ("TC-AUTH-03", "Login Admin Rental", "adminEmail", "admin", "RENTAL_ADMIN"),
    ("TC-AUTH-04", "Login Admin Pusat", "centralEmail", "central", "CENTRAL_ADMIN"),
]:
    password_var = "customerPassword" if token_var == "customer" else "adminPassword"
    tests = status_lines(200, "login berhasil") + custom_json_assertions([
        'const j = pm.response.json();',
        'pm.expect(j.accessToken).to.be.a("string");',
        f'pm.expect(j.user.role).to.eql("{role}");',
        f'pm.environment.set("{token_var}Token", j.accessToken);',
        f'pm.environment.set("{token_var}UserId", j.user.id);',
    ])
    add_req(f, case_id, label, "POST", "{{authPath}}", body=f'{{\n  "email": "{{{{{email_var}}}}}",\n  "password": "{{{{{password_var}}}}}"\n}}', tests=tests)
add_req(f, "TC-AUTH-05", "Login invalid credential", "POST", "{{authPath}}", body='{"email":"customer@transrent.demo","password":"wrong-password"}', tests=status_lines(401) + json_lines())
add_req(f, "TC-AUTH-06", "Register unique customer", "POST", "/auth/register", body='{"name":"Postman QA Customer","email":"{{registeredEmail}}","password":"demo123","phone":"081299999999","address":"Denpasar, Bali","ktpNumber":"5171010101019999","simNumber":"SIM-QA-9999"}', prereq=[
    'pm.environment.set("registeredEmail", pm.variables.replaceIn("postman.qa.{{$timestamp}}@example.test"));',
], tests=status_lines(201) + custom_json_assertions([
    'if (pm.response.code === 201) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.user.role).to.eql("CUSTOMER");',
    '    pm.expect(j.user.verificationStatus).to.eql("PENDING");',
    '    pm.environment.set("registeredCustomerId", j.user.id);',
    '}',
]))
add_req(f, "TC-AUTH-07", "Register duplicate email", "POST", "/auth/register", body='{"name":"Duplicate QA","email":"{{registeredEmail}}","password":"demo123","ktpNumber":"5171010101019998","simNumber":"SIM-QA-9998"}', tests=status_lines([400, 409], "duplikasi email ditolak") + json_lines())
add_req(f, "TC-AUTH-08", "Get current user", "GET", "/auth/me", token="customer", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.user.id).to.eql(pm.environment.get("customerUserId"));',
]))
add_req(f, "TC-AUTH-09", "Get current user without auth", "GET", "/auth/me", tests=status_lines(401) + json_lines())
add_req(f, "TC-AUTH-10", "Refresh invalid session", "POST", "/auth/refresh", body='{"refreshToken":"invalid-refresh-token"}', tests=status_lines(401) + json_lines())


f = folder("02 Companies and Vehicle Search")
add_req(f, "TC-PUB-01", "List active companies", "GET", "/companies", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.companies).to.be.an("array");',
    'pm.expect(j.companies.length).to.be.at.least(1);',
    'const c = j.companies[0];',
    'pm.environment.set("companyId", c.id);',
    'pm.environment.set("companyName", c.name || "");',
    'if (c.branches && c.branches.length) pm.environment.set("branchId", c.branches[0].id);',
]))
add_req(f, "TC-PUB-02", "Search available vehicles", "GET", "/branches/search?latitude=-8.6884&longitude=115.2631&startDate={{startDate}}&endDate={{endDate}}&type=ALL", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.results).to.be.an("array");',
    'pm.expect(j.results.length).to.be.at.least(1);',
    'const primary = j.results[0];',
    'const sameCompany = j.results.find(function (v) { return v.companyId === primary.companyId && v.id !== primary.id; });',
    'const second = sameCompany || primary;',
    'pm.environment.set("vehicleId", primary.id);',
    'pm.environment.set("vehicle2Id", second.id);',
    'pm.environment.set("rentalVehicleId", second.id);',
    'pm.environment.set("companyId", primary.companyId);',
    'pm.environment.set("branchId", primary.branchId);',
    'pm.environment.set("vehicleGpsDeviceId", primary.gpsDeviceId || "");',
    'pm.environment.set("rentalGpsDeviceId", second.gpsDeviceId || primary.gpsDeviceId || "");',
    'pm.environment.set("vehicleDeposit", String(primary.deposit || 0));',
    'pm.environment.set("rentalDeposit", String(second.deposit || primary.deposit || 0));',
    'pm.environment.set("damageAmount", String(Number(second.deposit || primary.deposit || 0) + 100000));',
    'pm.environment.set("adjustedFineAmount", String(Number(second.deposit || primary.deposit || 0) + 50000));',
    'pm.environment.set("deliveryLatitude", String(primary.branch && primary.branch.latitude || -8.6884));',
    'pm.environment.set("deliveryLongitude", String(primary.branch && primary.branch.longitude || 115.2631));',
]))
add_req(f, "TC-PUB-03", "Search with invalid location", "GET", "/branches/search?latitude=invalid&longitude=115.2631&startDate={{startDate}}&endDate={{endDate}}&type=ALL", tests=status_lines(400) + json_lines())
add_req(f, "TC-PUB-04", "Search motorcycles only", "GET", "/branches/search?latitude=-8.6884&longitude=115.2631&startDate={{startDate}}&endDate={{endDate}}&type=MOTORCYCLE", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'j.results.forEach(function (v) { pm.expect(v.type).to.eql("MOTORCYCLE"); });',
]))
add_req(f, "TC-PUB-05", "List reservations without auth", "GET", "/reservations", tests=status_lines(401) + json_lines())


f = folder("03 Reservations")
reservation_body = '{\n  "vehicleId": "{{vehicleId}}",\n  "startDate": "{{startDate}}",\n  "endDate": "{{endDate}}",\n  "pickupMode": "PICKUP"\n}'
add_req(f, "TC-RES-01", "Invalid reservation period", "POST", "/reservations", token="customer", body='{"vehicleId":"{{vehicleId}}","startDate":"{{startDate}}","endDate":"{{startDate}}","pickupMode":"PICKUP"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-RES-02", "Delivery outside 15 km", "POST", "/reservations", token="customer", body='{"vehicleId":"{{vehicleId}}","startDate":"{{startDate}}","endDate":"{{endDate}}","pickupMode":"DELIVERY","deliveryAddress":"Lokasi terlalu jauh","deliveryLatitude":{{farDeliveryLatitude}},"deliveryLongitude":{{farDeliveryLongitude}},"recipientPhone":"081299999999"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-RES-03", "Reservation by non-customer", "POST", "/reservations", token="admin", body=reservation_body, tests=status_lines(403) + json_lines())
add_req(f, "TC-RES-04", "Create valid pickup reservation", "POST", "/reservations", token="customer", body=reservation_body, tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.reservation.status).to.eql("PENDING_PAYMENT");',
    'pm.expect(j.reservation.totalAmount).to.be.a("number");',
    'pm.environment.set("reservationId", j.reservation.id);',
    'pm.environment.set("reservationTotal", String(j.reservation.totalAmount));',
    'pm.environment.set("reservationDeposit", String(j.reservation.depositAmount));',
]))
add_req(f, "TC-RES-05", "Overlapping reservation", "POST", "/reservations", token="customer", body=reservation_body, tests=status_lines(409) + json_lines())
add_req(f, "TC-RES-06", "List customer reservations", "GET", "/reservations", token="customer", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.reservations).to.be.an("array");',
]))
add_req(f, "TC-RES-07", "Cancel without reason", "POST", "/reservations/{{reservationId}}/cancel", token="customer", body='{"reason":""}', tests=status_lines(400) + json_lines())
add_req(f, "TC-RES-08", "Cancel before handover", "POST", "/reservations/{{reservationId}}/cancel", token="customer", body='{"reason":"Postman black box cancellation before handover"}', tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.reservation.status).to.eql("CANCELLED");',
]))


f = folder("04 Handover Rental GPS Return and Dispute")
handover_reservation_body = '{\n  "vehicleId": "{{rentalVehicleId}}",\n  "startDate": "{{startDate}}",\n  "endDate": "{{endDate}}",\n  "pickupMode": "PICKUP"\n}'
midtrans_skip = '!String(pm.environment.get("paymentProvider") || "").includes("MIDTRANS")'
rental_payment_skip = 'pm.environment.get("rentalPaid") !== "true"'
fine_payment_skip = 'pm.environment.get("finePaid") !== "true"'
add_req(f, "TC-HAND-01", "Create rental reservation", "POST", "/reservations", token="customer", body=handover_reservation_body, tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.reservation.status).to.eql("PENDING_PAYMENT");',
    'pm.environment.set("rentalReservationId", j.reservation.id);',
    'pm.environment.set("rentalDeposit", String(j.reservation.depositAmount));',
    'pm.environment.set("damageAmount", String(Number(j.reservation.depositAmount) + 100000));',
    'pm.environment.set("adjustedFineAmount", String(Number(j.reservation.depositAmount) + 50000));',
]))
add_req(f, "TC-HAND-01A", "Create Midtrans rental checkout", "POST", "/reservations/{{rentalReservationId}}/checkout", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.order).to.be.an("object");',
    'pm.expect(j.checkout.token || j.checkout.redirectUrl).to.be.ok;',
    'pm.environment.set("rentalOrderId", j.order.id);',
    'pm.environment.set("rentalCheckoutUrl", j.checkout.redirectUrl || "");',
    'pm.environment.set("rentalCheckoutToken", j.checkout.token || "");',
]))
add_req(f, "TC-HAND-01B", "Sync Midtrans rental payment", "POST", "/payment-orders/{{rentalOrderId}}/sync", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines([200, 503], "sinkronisasi pembayaran rental") + custom_json_assertions([
    'if (pm.response.code === 200) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.order).to.be.an("object");',
    '    pm.expect(["PENDING","DECLARED","PAID","EXPIRED","CANCELLED","REJECTED"]).to.include(j.order.status);',
    '    if (j.order.status === "PAID") pm.environment.set("rentalPaid", "true");',
    '}',
]))
add_req(f, "TC-HAND-02", "Handover as customer", "POST", "/reservations/{{rentalReservationId}}/handover", token="customer", body="{}", skip_expr=rental_payment_skip, tests=status_lines(403) + json_lines())
add_req(f, "TC-HAND-03", "Invalid inspection payload", "POST", "/reservations/{{rentalReservationId}}/handover", token="admin", body='{"staffPhotos":["/tmp/photo.jpg"],"staffChecklist":["Body checked"]}', skip_expr=rental_payment_skip, tests=status_lines(400) + json_lines())
add_req(f, "TC-HAND-04", "Valid handover and BEFORE inspection", "POST", "/reservations/{{rentalReservationId}}/handover", token="admin", body='{"staffChecklist":["Body checked","Fuel noted"],"notes":"Postman BEFORE inspection"}', skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'if (pm.response.code === 200) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.rental.status).to.eql("ACTIVE");',
    '    pm.expect(j.inspection.type).to.eql("BEFORE");',
    '    pm.environment.set("rentalId", j.rental.id);',
    '    pm.environment.set("rentalVehicleId", j.rental.vehicleId);',
    '}',
]))
add_req(f, "TC-HAND-05", "Repeat handover", "POST", "/reservations/{{rentalReservationId}}/handover", token="admin", body="{}", skip_expr=rental_payment_skip, tests=status_lines(409) + json_lines())
add_req(f, "TC-RENT-01", "List active rentals", "GET", "/rentals", token="customer", skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.rentals).to.be.an("array");',
    'pm.expect(j.rentals.some(function (r) { return r.id === pm.environment.get("rentalId"); })).to.eql(true);',
]))
add_req(f, "TC-GPS-01", "GPS telemetry without token", "POST", "/tracking/location", body='{"deviceId":"{{rentalGpsDeviceId}}","latitude":-8.68,"longitude":115.21}', skip_expr=rental_payment_skip, tests=status_lines([401, 503], "token GPS ditolak atau belum dikonfigurasi") + json_lines())
gps_header = [{"key": "X-GPS-Token", "value": "{{gpsToken}}", "type": "text"}]
add_req(f, "TC-GPS-02", "GPS telemetry invalid coordinate", "POST", "/tracking/location", body='{"deviceId":"{{rentalGpsDeviceId}}","latitude":-91,"longitude":115.21,"speed":10,"heading":90}', skip_expr=rental_payment_skip, headers=gps_header, tests=status_lines([400, 401, 503], "validasi GPS atau konfigurasi token") + json_lines())
add_req(f, "TC-GPS-03", "GPS telemetry valid", "POST", "/tracking/location", body='{"deviceId":"{{rentalGpsDeviceId}}","latitude":-8.68,"longitude":115.21,"speed":18,"heading":120}', skip_expr=rental_payment_skip, headers=gps_header, tests=status_lines([201, 401, 503], "telemetry diterima atau konfigurasi token belum aktif") + custom_json_assertions([
    'if (pm.response.code === 201) { pm.expect(pm.response.json().location.vehicleId).to.eql(pm.environment.get("rentalVehicleId")); }',
]))
add_req(f, "TC-GPS-04", "Tracking vehicles", "GET", "/tracking/vehicles", token="customer", skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.vehicles).to.be.an("array");',
]))
add_req(f, "TC-GPS-05", "Vehicle locations", "GET", "/vehicles/{{rentalVehicleId}}/locations", token="customer", skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.locations).to.be.an("array");',
]))
add_req(f, "TC-RET-01", "Return invalid damage", "POST", "/rentals/{{rentalId}}/return", token="admin", body='{"actualReturnDate":"{{today}}","returnMethod":"SELF_RETURN","damageItems":[{"label":"Invalid","amount":-1}]}', skip_expr=rental_payment_skip, tests=status_lines(400) + json_lines())
add_req(f, "TC-RET-02", "Return with damage and AFTER inspection", "POST", "/rentals/{{rentalId}}/return", token="admin", body='{"actualReturnDate":"{{today}}","returnMethod":"SELF_RETURN","damageItems":[{"label":"Postman test damage","amount":{{damageAmount}}}],"staffChecklist":["After body checked"],"notes":"Postman AFTER inspection"}', skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.rental.status).to.eql("RETURN_PENDING_REVIEW");',
    'pm.expect(j.fine.amount).to.be.above(0);',
    'pm.environment.set("fineId", j.fine.id);',
]))
add_req(f, "TC-RET-03", "Read settlement", "GET", "/rentals", token="customer", skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'const r = j.rentals.find(function (x) { return x.id === pm.environment.get("rentalId"); });',
    'pm.expect(r).to.be.an("object");',
    'pm.expect(r.settlement).to.have.property("balanceDue");',
    'pm.environment.set("fineId", r.fine && r.fine.id || pm.environment.get("fineId"));',
]))
add_req(f, "TC-FINE-01", "Submit fine dispute", "POST", "/fines/{{fineId}}/disputes", token="customer", body='{"reason":"Nominal denda perlu diperiksa kembali oleh admin."}', skip_expr=rental_payment_skip, tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.dispute.status).to.eql("OPEN");',
    'pm.environment.set("disputeId", j.dispute.id);',
]))
add_req(f, "TC-FINE-02", "Resolve dispute as customer", "POST", "/disputes/{{disputeId}}/resolve", token="customer", body='{"decision":"ACCEPTED","notes":"Tidak berwenang"}', skip_expr=rental_payment_skip, tests=status_lines(403) + json_lines())
add_req(f, "TC-FINE-03", "Resolve dispute adjusted", "POST", "/disputes/{{disputeId}}/resolve", token="admin", body='{"decision":"ADJUSTED","amount":{{adjustedFineAmount}},"notes":"Penyesuaian hasil pemeriksaan Postman."}', skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.dispute.status).to.eql("ADJUSTED");',
]))
add_req(f, "TC-FINE-04", "Create Midtrans fine checkout", "POST", "/rentals/{{rentalId}}/fine-checkout", token="customer", body="{}", skip_expr=rental_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.order).to.be.an("object");',
    'pm.expect(j.checkout.token || j.checkout.redirectUrl).to.be.ok;',
    'pm.environment.set("fineOrderId", j.order.id);',
    'pm.environment.set("fineCheckoutUrl", j.checkout.redirectUrl || "");',
]))
add_req(f, "TC-FINE-05", "Sync Midtrans fine payment", "POST", "/payment-orders/{{fineOrderId}}/sync", token="customer", body="{}", skip_expr=rental_payment_skip, tests=status_lines([200, 503], "sinkronisasi pembayaran denda") + custom_json_assertions([
    'if (pm.response.code === 200) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.order).to.be.an("object");',
    '    if (j.order.status === "PAID") pm.environment.set("finePaid", "true");',
    '}',
]))
add_req(f, "TC-REF-01", "Confirm refund after fine settlement", "POST", "/rentals/{{rentalId}}/refund/confirm", token="admin", body="{}", skip_expr=fine_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.rental.status).to.eql("COMPLETED");',
]))


f = folder("05 Master Fleet Maintenance and Admin")
add_req(f, "TC-MASTER-01", "Master access as customer", "GET", "/admin/master", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MASTER-02", "Unknown master entity", "POST", "/admin/master/unknown", token="admin", body="{}", tests=status_lines(400) + json_lines())
add_req(f, "TC-MASTER-03", "Invalid branch coordinates", "POST", "/admin/master/branches", token="admin", body='{"name":"Invalid QA Branch","address":"QA","latitude":-91,"longitude":115.2}', tests=status_lines(400) + json_lines())
add_req(f, "TC-MASTER-04", "Create valid branch", "POST", "/admin/master/branches", token="admin", body='{"name":"Postman QA Branch {{qaSuffix}}","address":"Jl. QA Postman","latitude":-8.68,"longitude":115.21,"phone":"081299991111"}', prereq=[
    'if (!pm.environment.get("qaSuffix")) pm.environment.set("qaSuffix", String(Date.now()));',
], tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.environment.set("masterBranchId", j.record.id);',
]))
add_req(f, "TC-MASTER-05", "Invalid GPS device status", "POST", "/admin/master/devices", token="admin", body='{"deviceCode":"POSTMAN-INVALID-{{qaSuffix}}","status":"UNKNOWN"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-MASTER-06", "Create valid GPS device", "POST", "/admin/master/devices", token="admin", body='{"deviceCode":"POSTMAN-GPS-{{qaSuffix}}","status":"READY","provider":"ACADEMIC"}', tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.environment.set("masterDeviceId", j.record.id);',
    'pm.environment.set("masterDeviceCode", j.record.deviceCode);',
]))
add_req(f, "TC-MASTER-07", "Duplicate GPS device", "POST", "/admin/master/devices", token="admin", body='{"deviceCode":"POSTMAN-GPS-{{qaSuffix}}","status":"READY","provider":"ACADEMIC"}', tests=status_lines(409) + json_lines())
add_req(f, "TC-MASTER-08", "Create valid vehicle", "POST", "/admin/master/vehicles", token="admin", body='{"name":"Postman QA Vehicle {{qaSuffix}}","plateNumber":"QA-{{qaSuffix}}","type":"CAR","transmission":"Automatic","seats":5,"year":2024,"branchId":"{{masterBranchId}}","gpsDeviceId":"{{masterDeviceId}}","pricePerDay":100000,"deposit":200000,"status":"AVAILABLE"}', tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.environment.set("masterVehicleId", j.record.id);',
    'pm.environment.set("masterVehicleGpsDeviceId", j.record.gpsDeviceId || pm.environment.get("masterDeviceCode"));',
]))
add_req(f, "TC-MASTER-09", "Update valid vehicle", "PATCH", "/admin/master/vehicles/{{masterVehicleId}}", token="admin", body='{"name":"Postman QA Vehicle Updated {{qaSuffix}}","plateNumber":"QAU-{{qaSuffix}}","type":"CAR","transmission":"Automatic","seats":5,"year":2024,"branchId":"{{masterBranchId}}","gpsDeviceId":"{{masterDeviceId}}","pricePerDay":110000,"deposit":200000,"status":"AVAILABLE"}', tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().record.status).to.eql("AVAILABLE");',
]))
add_req(f, "TC-ADMIN-01", "Admin summary", "GET", "/admin/summary", token="admin", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().summary).to.be.an("object");',
]))
add_req(f, "TC-ADMIN-02", "Admin fleet", "GET", "/admin/fleet", token="admin", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().fleet).to.be.an("array");',
]))
add_req(f, "TC-ADMIN-03", "Central customer list", "GET", "/admin/customers", token="central", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().customers).to.be.an("array");',
]))
add_req(f, "TC-ADMIN-04", "Verify registered customer", "PATCH", "/admin/customers/{{registeredCustomerId}}/verification", token="central", body='{"status":"VERIFIED"}', tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().customer.verificationStatus).to.eql("VERIFIED");',
]))
add_req(f, "TC-ADMIN-05", "Invalid verification status", "PATCH", "/admin/customers/{{registeredCustomerId}}/verification", token="central", body='{"status":"UNKNOWN"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-ADMIN-06", "Customer list as rental admin", "GET", "/admin/customers", token="admin", tests=status_lines(403) + json_lines())
add_req(f, "TC-ADMIN-07", "Central GPS agreements", "GET", "/admin/gps-agreements", token="central", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().agreements).to.be.an("array");',
]))
add_req(f, "TC-ADMIN-08", "Rental admin GPS agreements", "GET", "/rental/gps-agreements", token="admin", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().agreements).to.be.an("array");',
]))
add_req(f, "TC-ADMIN-09", "GPS agreements as customer", "GET", "/rental/gps-agreements", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-ADMIN-10", "Create rental company", "POST", "/admin/companies", token="central", body='{"name":"Postman QA Company {{companyCreationKey}}","legalName":"PT Postman QA","email":"qa-company@example.test","phone":"081299992222","description":"Company for black box testing","deliveryRadiusKm":15,"creationKey":"{{companyCreationKey}}"}', prereq=[
    'if (!pm.environment.get("companyCreationKey")) pm.environment.set("companyCreationKey", pm.variables.replaceIn("{{$guid}}"));',
], tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.environment.set("createdCompanyId", j.company.id);',
]))
add_req(f, "TC-ADMIN-11", "Retry company creation checkpoint", "POST", "/admin/companies", token="central", body='{"name":"Postman QA Company {{companyCreationKey}}","creationKey":"{{companyCreationKey}}"}', tests=status_lines(201) + custom_json_assertions([
    'pm.expect(pm.response.json().company.id).to.eql(pm.environment.get("createdCompanyId"));',
]))
add_req(f, "TC-ADMIN-12", "Invalid company status", "PATCH", "/admin/companies/{{createdCompanyId}}", token="central", body='{"status":"UNKNOWN"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-ADMIN-13", "Activate rental company", "PATCH", "/admin/companies/{{createdCompanyId}}", token="central", body='{"status":"ACTIVE"}', tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().company.status).to.eql("ACTIVE");',
]))
add_req(f, "TC-ADMIN-14", "Invalid admin invite email", "POST", "/admin/companies/{{createdCompanyId}}/admin-invite", token="central", body='{"name":"Invalid Invite","email":"not-an-email"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-ADMIN-15", "Valid admin invite", "POST", "/admin/companies/{{createdCompanyId}}/admin-invite", token="central", body='{"name":"Postman Invited Admin","email":"{{inviteEmail}}"}', prereq=[
    'if (!pm.environment.get("inviteEmail")) pm.environment.set("inviteEmail", "postman.invite." + Date.now() + "@example.test");',
], tests=status_lines([201, 502], "undangan dibuat atau layanan email eksternal belum siap") + custom_json_assertions([
    'if (pm.response.code === 201) pm.expect(pm.response.json().invitation).to.be.an("object");',
]))
add_req(f, "TC-ADMIN-16", "List invitations", "GET", "/admin/invitations", token="central", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().invitations).to.be.an("array");',
]))
add_req(f, "TC-ADMIN-17", "List invitations as customer", "GET", "/admin/invitations", token="customer", tests=status_lines(403) + json_lines())


f = folder("06 Maintenance")
add_req(f, "TC-MAINT-01", "Maintenance list as customer", "GET", "/maintenance", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MAINT-02", "Invalid maintenance type", "POST", "/maintenance", token="admin", body='{"vehicleId":"{{masterVehicleId}}","type":"UNKNOWN","title":"Invalid QA maintenance"}', tests=status_lines(400) + json_lines())
add_req(f, "TC-MAINT-03", "Create scheduled maintenance", "POST", "/maintenance", token="admin", body='{"vehicleId":"{{masterVehicleId}}","type":"SERVICE","title":"Postman service maintenance","scheduledAt":"{{today}}T09:00:00+08:00","notes":"Black box test"}', tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.maintenance.status).to.eql("SCHEDULED");',
    'pm.environment.set("maintenanceId", j.maintenance.id);',
]))
add_req(f, "TC-MAINT-04", "Start maintenance", "POST", "/maintenance/{{maintenanceId}}/start", token="admin", body="{}", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().maintenance.status).to.eql("IN_PROGRESS");',
]))
add_req(f, "TC-MAINT-05", "Repeat start maintenance", "POST", "/maintenance/{{maintenanceId}}/start", token="admin", body="{}", tests=status_lines(409) + json_lines())
add_req(f, "TC-MAINT-06", "Complete maintenance", "POST", "/maintenance/{{maintenanceId}}/complete", token="admin", body="{}", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().maintenance.status).to.eql("COMPLETED");',
]))
add_req(f, "TC-MAINT-07", "Create maintenance for cancellation", "POST", "/maintenance", token="admin", body='{"vehicleId":"{{masterVehicleId}}","type":"REPAIR","title":"Postman cancel maintenance"}', tests=status_lines(201) + custom_json_assertions([
    'pm.environment.set("cancelMaintenanceId", pm.response.json().maintenance.id);',
]))
add_req(f, "TC-MAINT-08", "Cancel maintenance", "POST", "/maintenance/{{cancelMaintenanceId}}/cancel", token="admin", body="{}", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().maintenance.status).to.eql("CANCELLED");',
]))
add_req(f, "TC-MAINT-09", "Start maintenance as staff", "POST", "/maintenance/{{cancelMaintenanceId}}/start", token="staff", body="{}", tests=status_lines(403) + json_lines())
add_req(f, "TC-MAINT-10", "Maintenance list as admin", "GET", "/maintenance", token="admin", tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().maintenance).to.be.an("array");',
]))


f = folder("07 Refund Deposit")
clean_body = '{\n  "vehicleId": "{{masterVehicleId}}",\n  "startDate": "{{startDate}}",\n  "endDate": "{{endDate}}",\n  "pickupMode": "PICKUP"\n}'
add_req(f, "TC-REF-02", "Create clean refund reservation", "POST", "/reservations", token="customer", body=clean_body, tests=status_lines(201) + custom_json_assertions([
    'pm.environment.set("cleanReservationId", pm.response.json().reservation.id);',
]))
add_req(f, "TC-REF-03", "Create Midtrans clean checkout", "POST", "/reservations/{{cleanReservationId}}/checkout", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.order).to.be.an("object");',
    'pm.expect(j.checkout.token || j.checkout.redirectUrl).to.be.ok;',
    'pm.environment.set("cleanOrderId", j.order.id);',
    'pm.environment.set("cleanCheckoutUrl", j.checkout.redirectUrl || "");',
]))
add_req(f, "TC-REF-03A", "Sync Midtrans clean payment", "POST", "/payment-orders/{{cleanOrderId}}/sync", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines([200, 503], "sinkronisasi pembayaran refund deposit") + custom_json_assertions([
    'if (pm.response.code === 200) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.order).to.be.an("object");',
    '    if (j.order.status === "PAID") pm.environment.set("cleanPaid", "true");',
    '}',
]))
clean_payment_skip = 'pm.environment.get("cleanPaid") !== "true"'
add_req(f, "TC-REF-04", "Handover clean reservation", "POST", "/reservations/{{cleanReservationId}}/handover", token="admin", body='{"staffChecklist":["Clean handover"]}', skip_expr=clean_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.environment.set("cleanRentalId", pm.response.json().rental.id);',
]))
add_req(f, "TC-REF-05", "Return without damage", "POST", "/rentals/{{cleanRentalId}}/return", token="admin", body='{"actualReturnDate":"{{today}}","returnMethod":"SELF_RETURN","damageItems":[]}', skip_expr=clean_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().rental.status).to.eql("RETURN_PENDING_REVIEW");',
]))
add_req(f, "TC-REF-06", "Approve clean refund", "POST", "/rentals/{{cleanRentalId}}/refund/confirm", token="admin", body="{}", skip_expr=clean_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().refund).to.be.an("object");',
]))
add_req(f, "TC-REF-07", "Record deposit payout", "POST", "/rentals/{{cleanRentalId}}/refund/paid", token="admin", body='{"reference":"POSTMAN-DEPOSIT-001"}', skip_expr=clean_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().refund.status).to.eql("PAID");',
]))
add_req(f, "TC-REF-08", "Repeat deposit payout", "POST", "/rentals/{{cleanRentalId}}/refund/paid", token="admin", body='{"reference":"POSTMAN-DEPOSIT-RETRY"}', skip_expr=clean_payment_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().refund.status).to.eql("PAID");',
]))


f = folder("09 Midtrans Sandbox")
add_req(f, "TC-MID-01", "Create Midtrans reservation", "POST", "/reservations", token="customer", body=clean_body, skip_expr=midtrans_skip, tests=status_lines(201) + custom_json_assertions([
    'pm.environment.set("midtransReservationId", pm.response.json().reservation.id);',
]))
add_req(f, "TC-MID-02", "Create Midtrans checkout", "POST", "/reservations/{{midtransReservationId}}/checkout", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.order).to.be.an("object");',
    'pm.expect(j.checkout.token || j.checkout.redirectUrl).to.be.ok;',
    'pm.environment.set("midtransOrderId", j.order.id);',
    'pm.environment.set("midtransCheckoutUrl", j.checkout.redirectUrl || "");',
]))
add_req(f, "TC-MID-03", "Invalid Midtrans webhook signature", "POST", "/webhooks/midtrans", body='{"order_id":"FAKE-POSTMAN","status_code":"200","gross_amount":"10000.00","signature_key":"invalid","transaction_status":"settlement"}', skip_expr=midtrans_skip, tests=status_lines(401) + json_lines())
add_req(f, "TC-MID-04", "Sync Midtrans payment after web checkout", "POST", "/payment-orders/{{midtransOrderId}}/sync", token="customer", body="{}", skip_expr=midtrans_skip, tests=status_lines([200, 503], "sinkronisasi Midtrans atau konfigurasi provider") + custom_json_assertions([
    'if (pm.response.code === 200) {',
    '    const j = pm.response.json();',
    '    pm.expect(j.order).to.be.an("object");',
    '    if (j.order.status === "PAID") pm.environment.set("midtransPaid", "true");',
    '}',
]))
add_req(f, "TC-MID-05", "List Midtrans payment orders", "GET", "/payment-orders", token="customer", skip_expr=midtrans_skip, tests=status_lines(200) + custom_json_assertions([
    'pm.expect(pm.response.json().orders).to.be.an("array");',
]))


f = folder("10 MoU GPS and Online Simulation")
add_req(f, "TC-MOU-01", "Download digital MoU template", "GET", "/mou/templates/mou-transrent-digital.pdf", token="admin", is_file=True, tests=status_lines(200) + [
    'pm.test("response Content-Type PDF", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.include("application/pdf"); });',
])
add_req(f, "TC-MOU-02", "Download template as customer", "GET", "/mou/templates/mou-transrent-digital.pdf", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MOU-03", "Rental agreements as customer", "GET", "/rental/gps-agreements", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MOU-04", "Request new GPS agreement", "POST", "/admin/companies/{{companyId}}/agreements", token="central", body='{"notes":"Permintaan MoU untuk pengujian black box Postman."}', tests=status_lines(201) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.environment.set("agreementId", j.agreement.id);',
    'if (j.agreement.documentMetadata && j.agreement.documentMetadata.sha256) pm.environment.set("uploadedSha", j.agreement.documentMetadata.sha256);',
]))
add_req(f, "TC-MOU-05", "List rental agreements", "GET", "/rental/gps-agreements", token="admin", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.agreements).to.be.an("array");',
    'const a = j.agreements.find(function (x) { return x.id === pm.environment.get("agreementId"); }) || j.agreements[0];',
    'if (a) { pm.environment.set("agreementId", a.id); if (a.documentMetadata && a.documentMetadata.sha256) pm.environment.set("uploadedSha", a.documentMetadata.sha256); }',
]))
add_req(f, "TC-MOU-06", "Read online MoU terms", "GET", "/mou/online-terms", token="admin", tests=status_lines(200) + custom_json_assertions([
    'const j = pm.response.json();',
    'pm.expect(j.version).to.be.a("string");',
    'pm.expect(j.termsHash).to.be.a("string");',
    'pm.expect(j.checks).to.be.an("array");',
    'pm.environment.set("termsVersion", j.version);',
    'pm.environment.set("termsHash", j.termsHash);',
]))
add_req(f, "TC-MOU-07", "Read terms as customer", "GET", "/mou/online-terms", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MOU-08", "Invalid online consent", "POST", "/rental/gps-agreements/{{agreementId}}/online-simulation", token="admin", body='{"termsVersion":"{{termsVersion}}","termsHash":"{{termsHash}}","consents":{},"includeSimulatedMeterai":true,"expiresAt":"{{mouExpiresAt}}"}', tests=status_lines(400) + json_lines())
online_body = '{\n  "termsVersion": "{{termsVersion}}",\n  "termsHash": "{{termsHash}}",\n  "consents": {"terms": true, "authority": true, "privacy": true, "simulation": true},\n  "includeSimulatedMeterai": true,\n  "expiresAt": "{{mouExpiresAt}}"\n}'
add_req(f, "TC-MOU-09", "Create online MoU simulation", "POST", "/rental/gps-agreements/{{agreementId}}/online-simulation", token="admin", body=online_body, tests=status_lines([201, 409], "simulasi dibuat atau sudah tersedia") + custom_json_assertions([
    'if (pm.response.code === 201) { pm.expect(pm.response.json().simulation.mode).to.eql("ACADEMIC_SIMULATION"); pm.environment.set("simulationReceiptId", pm.response.json().simulation.receiptId); }',
]))
add_req(f, "TC-MOU-10", "Repeat online MoU simulation", "POST", "/rental/gps-agreements/{{agreementId}}/online-simulation", token="admin", body=online_body, tests=status_lines(409) + json_lines())
add_req(f, "TC-MOU-11", "Upload final MoU PDF", "POST", "/rental/gps-agreements/{{agreementId}}/document", token="admin", body='{"documentDataUrl":"{{mouPdfDataUrl}}","stampType":"PHYSICAL","signedAt":"{{today}}","expiresAt":"{{mouExpiresAt}}","bothPartiesSigned":true}', tests=status_lines([200, 409], "PDF final tersimpan atau sudah final") + custom_json_assertions([
    'if (pm.response.code === 200) { pm.expect(pm.response.json().status).to.eql("PENDING"); pm.environment.set("uploadedSha", pm.response.json().documentMetadata.sha256); }',
]))
add_req(f, "TC-MOU-12", "Activate MoU with stale hash", "PATCH", "/admin/gps-agreements/{{agreementId}}", token="central", body='{"status":"ACTIVE","reviewed":true,"reviewedSha256":"stale-hash"}', tests=status_lines(409) + json_lines())
add_req(f, "TC-MOU-13", "Activate MoU with reviewed hash", "PATCH", "/admin/gps-agreements/{{agreementId}}", token="central", body='{"status":"ACTIVE","reviewed":true,"reviewedSha256":"{{uploadedSha}}"}', tests=status_lines([200, 409], "MoU aktif atau sudah diproses") + custom_json_assertions([
    'if (pm.response.code === 200) { pm.expect(pm.response.json().agreement.status).to.eql("ACTIVE"); pm.expect(pm.response.json().agreement.gpsTrackingAllowed).to.eql(true); }',
]))
add_req(f, "TC-MOU-14", "Download final MoU PDF", "GET", "/gps-agreements/{{agreementId}}/document", token="admin", is_file=True, tests=status_lines([200, 404], "PDF final tersedia atau belum ada pada rerun") + [
    'if (pm.response.code === 200) pm.test("response Content-Type PDF", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.include("application/pdf"); });',
])
add_req(f, "TC-MOU-15", "Download final MoU as customer", "GET", "/gps-agreements/{{agreementId}}/document", token="customer", tests=status_lines(403) + json_lines())
add_req(f, "TC-MOU-16", "Download online simulation PDF", "GET", "/gps-agreements/{{agreementId}}/online-simulation/document", token="admin", is_file=True, tests=status_lines([200, 404], "PDF simulasi tersedia atau belum ada pada rerun") + [
    'if (pm.response.code === 200) pm.test("response Content-Type PDF", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.include("application/pdf"); });',
])


# The reference collection is intended to be run top-to-bottom. Keep the setup variables explicit.
collection = {
    "info": {
        "_postman_id": "d2d36d5f-8d51-4e2b-9b9e-2b6e1a8f7e38",
        "name": "TransRent Black Box API Test",
        "description": "Collection pengujian black box untuk REST API TransRent dengan Midtrans Sandbox sebagai provider pembayaran. Jalankan folder secara berurutan; setelah checkout, selesaikan pembayaran pada halaman Sandbox lalu jalankan request Sync sebelum melanjutkan alur yang bergantung pada status PAID.",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "item": folders,
    "variable": [
        {"key": "baseUrl", "value": "http://localhost:4100/api", "type": "string"},
        {"key": "authPath", "value": "/auth/login", "type": "string"},
        {"key": "customerEmail", "value": "customer@transrent.demo", "type": "string"},
        {"key": "staffEmail", "value": "staff@balimove.demo", "type": "string"},
        {"key": "adminEmail", "value": "admin@balimove.demo", "type": "string"},
        {"key": "centralEmail", "value": "central@transrent.demo", "type": "string"},
        {"key": "customerPassword", "value": "demo123", "type": "string"},
        {"key": "adminPassword", "value": "demo123", "type": "string"},
        {"key": "gpsToken", "value": "replace-with-backend-GPS_INGEST_TOKEN", "type": "string"},
        {"key": "mouPdfDataUrl", "value": "data:application/pdf;base64,JVBERi0xLjQKc3ludGhldGljIHRlc3QgZml4dHVyZQolJUVPRg==", "type": "string"},
        {"key": "registeredEmail", "value": "", "type": "string"},
        {"key": "paymentProvider", "value": "", "type": "string"},
    ],
}


def write_docx():
    doc = Document()
    section = doc.sections[0]
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Cm(21)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.2)
    section.bottom_margin = Cm(2.0)
    section.left_margin = Cm(2.2)
    section.right_margin = Cm(2.2)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Times New Roman")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Times New Roman")
    normal.font.size = Pt(11)
    normal.paragraph_format.line_spacing = 1.15
    normal.paragraph_format.space_after = Pt(5)

    for style_name, size in [("Title", 16), ("Heading 1", 14), ("Heading 2", 12), ("Heading 3", 11)]:
        style = styles[style_name]
        style.font.name = "Times New Roman"
        style._element.rPr.rFonts.set(qn("w:ascii"), "Times New Roman")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Times New Roman")
        style.font.color.rgb = RGBColor(0, 0, 0)
        style.font.size = Pt(size)
        style.font.bold = True
        style.paragraph_format.space_before = Pt(8 if style_name != "Title" else 0)
        style.paragraph_format.space_after = Pt(5)

    title = doc.add_paragraph(style="Title")
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.add_run("Skenario Pengujian Black Box Sistem TransRent")
    subtitle = doc.add_paragraph()
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = subtitle.add_run("Pengujian RESTful API menggunakan Postman")
    r.italic = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(11)
    doc.add_paragraph()

    doc.add_heading("Tujuan dan Lingkup", level=1)
    p = doc.add_paragraph()
    p.add_run("Pengujian black box ").italic = True
    p.add_run("ini dirancang untuk memverifikasi fungsi eksternal REST API TransRent melalui request dan response pada Postman. Pengujian mencakup autentikasi, otorisasi berbasis role, pencarian kendaraan, reservasi, pembayaran, handover, tracking GPS, return, denda, dispute, refund, master armada, maintenance, onboarding Admin Pusat, dan MoU GPS.")
    p = doc.add_paragraph()
    p.add_run("Kondisi pelaksanaan. ").bold = True
    p.add_run("Backend dijalankan pada http://localhost:4100 dan collection menggunakan variabel {{baseUrl}}. Jalankan request dalam urutan folder yang tersedia karena beberapa ID pengujian diambil dari response request sebelumnya. Tanggal pengujian dibuat otomatis dengan zona waktu Asia/Makassar sehingga alur handover dan return dapat diuji pada hari yang sama.")
    p = doc.add_paragraph()
    p.add_run("Catatan konfigurasi. ").bold = True
    p.add_run("Skenario GPS yang berhasil membutuhkan GPS_INGEST_TOKEN di backend dan nilai yang sama pada environment Postman. Pembayaran pada dokumen ini menggunakan Midtrans Sandbox; setelah request checkout mengembalikan token atau redirectUrl, selesaikan transaksi melalui halaman web Sandbox lalu jalankan request sync. Untuk database Supabase, migration yang dirujuk oleh endpoint harus sudah tersedia.")

    doc.add_heading("Petunjuk Pelaksanaan di Postman", level=1)
    steps = [
        "Import file environment dan collection yang disediakan.",
        "Pilih environment TransRent API dan periksa baseUrl, authPath, serta gpsToken bila pengujian GPS dilakukan.",
        "Jalankan folder 00 Setup and API terlebih dahulu, kemudian jalankan folder berikutnya secara berurutan.",
        "Periksa tab Test Results. Request dengan status PASS menunjukkan hasil aktual sesuai assertion pada collection.",
        "Pada skenario Midtrans, buka checkoutUrl atau token dari response checkout di halaman Sandbox, selesaikan pembayaran, lalu jalankan request Sync. Webhook otomatis memerlukan URL backend yang dapat dijangkau Midtrans; pada localhost gunakan Sync.",
        "Untuk pengujian ulang dari kondisi bersih, gunakan reservasi dan payment order baru pada database pengujian yang datanya dapat diisolasi.",
    ]
    for s in steps:
        p = doc.add_paragraph(style="List Number")
        p.add_run(s)

    doc.add_heading("Skenario Pengujian Black Box", level=1)
    doc.add_paragraph("Setiap tabel menggunakan format ID Test, Skenario Pengujian, Data Uji, dan Hasil yang Diharapkan. Status aktual PASS atau FAIL dihasilkan oleh assertion pada Postman Collection.")

    table_no = 1
    current_section = None
    for item in cases:
        if item["section"] != current_section:
            current_section = item["section"]
            section_heading = doc.add_heading(item["section"], level=2)
            section_heading.paragraph_format.keep_with_next = True
            desc = doc.add_paragraph()
            desc.paragraph_format.keep_with_next = True
            desc.add_run("Pengujian pada modul ini ").italic = True
            desc.add_run("memastikan endpoint, validasi input, kontrol role, dan perubahan status data memberikan response sesuai kebutuhan alur TransRent.")
            caption = doc.add_paragraph()
            caption.paragraph_format.space_before = Pt(3)
            caption.paragraph_format.space_after = Pt(4)
            caption.paragraph_format.keep_with_next = True
            rr = caption.add_run(f"Tabel {table_no}. Skenario Pengujian {item['section']}")
            rr.bold = True
            table_no += 1
            table = doc.add_table(rows=1, cols=4)
            table.autofit = False
            table.style = "Table Grid"
            widths = [0.86, 2.10, 1.92, 2.00]
            hdr = table.rows[0]
            for idx, text in enumerate(["ID Test", "Skenario Pengujian", "Data Uji", "Hasil yang Diharapkan"]):
                cell = hdr.cells[idx]
                cell.width = Inches(widths[idx])
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
                cell.text = ""
                par = cell.paragraphs[0]
                par.alignment = WD_ALIGN_PARAGRAPH.CENTER
                par.paragraph_format.space_after = Pt(0)
                run = par.add_run(text)
                run.bold = True
                run.font.name = "Times New Roman"
                run.font.size = Pt(9.5)
                set_cell_shading(cell, "EDEDED")
                set_cell_margins(cell, top=80, start=90, bottom=80, end=90)
            mark_repeat_header(hdr)
            current_group = None
        table = doc.tables[-1]
        if item.get("group") and item["group"] != current_group:
            current_group = item["group"]
            gr = table.add_row()
            merged = gr.cells[0].merge(gr.cells[1]).merge(gr.cells[2]).merge(gr.cells[3])
            merged.text = ""
            par = merged.paragraphs[0]
            par.paragraph_format.space_after = Pt(0)
            run = par.add_run(item["group"])
            run.bold = True
            run.font.name = "Times New Roman"
            run.font.size = Pt(9.5)
            set_cell_shading(merged, "F5F5F5")
            set_cell_margins(merged, top=70, start=90, bottom=70, end=90)
            mark_no_split(gr)
        row = table.add_row()
        mark_no_split(row)
        values = [item["id"], item["scenario"], item["data"], item["expected"]]
        for idx, value in enumerate(values):
            cell = row.cells[idx]
            cell.width = Inches([0.86, 2.10, 1.92, 2.00][idx])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            cell.text = ""
            par = cell.paragraphs[0]
            par.alignment = WD_ALIGN_PARAGRAPH.CENTER if idx == 0 else WD_ALIGN_PARAGRAPH.LEFT
            par.paragraph_format.space_after = Pt(0)
            par.paragraph_format.line_spacing = 1.0
            run = par.add_run(value)
            run.font.name = "Times New Roman"
            run._element.rPr.rFonts.set(qn("w:ascii"), "Times New Roman")
            run._element.rPr.rFonts.set(qn("w:hAnsi"), "Times New Roman")
            run.font.size = Pt(8.8)
            if idx == 0:
                run.bold = True
            set_cell_margins(cell, top=70, start=90, bottom=70, end=90)
            if len(table.rows) % 2 == 0:
                set_cell_shading(cell, "FAFAFA")
    # Footer with a simple page number field.
    footer = section.footer
    fp = footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    fp.paragraph_format.space_before = Pt(0)
    fr = fp.add_run("TransRent | Black Box Testing | ")
    fr.font.name = "Times New Roman"
    fr.font.size = Pt(8)
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    fp._p.append(fld)

    for section in doc.sections:
        section.header_distance = Cm(1.0)
        section.footer_distance = Cm(1.0)
    DOCX_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc.save(DOCX_PATH)


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=90, bottom=80, end=90):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def mark_repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def mark_no_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def write_postman_files():
    TMP.mkdir(parents=True, exist_ok=True)
    collection_path = TMP / "TransRent API Black Box.postman_collection.json"
    environment_path = TMP / "TransRent API.postman_environment.json"
    readme_path = TMP / "README.md"
    collection_path.write_text(json.dumps(collection, ensure_ascii=False, indent=2), encoding="utf-8")
    environment = {
        "id": "8c7a2f10-37c2-4fe3-bde4-9b1f09a42a7c",
        "name": "TransRent API",
        "values": [
            {"key": "baseUrl", "value": "http://localhost:4100/api", "type": "default", "enabled": True},
            {"key": "authPath", "value": "/auth/login", "type": "default", "enabled": True},
            {"key": "customerEmail", "value": "customer@transrent.demo", "type": "default", "enabled": True},
            {"key": "staffEmail", "value": "staff@balimove.demo", "type": "default", "enabled": True},
            {"key": "adminEmail", "value": "admin@balimove.demo", "type": "default", "enabled": True},
            {"key": "centralEmail", "value": "central@transrent.demo", "type": "default", "enabled": True},
            {"key": "customerPassword", "value": "demo123", "type": "default", "enabled": True},
            {"key": "adminPassword", "value": "demo123", "type": "default", "enabled": True},
            {"key": "gpsToken", "value": "replace-with-backend-GPS_INGEST_TOKEN", "type": "default", "enabled": True},
            {"key": "mouPdfDataUrl", "value": "data:application/pdf;base64,JVBERi0xLjQKc3ludGhldGljIHRlc3QgZml4dHVyZQolJUVPRg==", "type": "default", "enabled": True},
            {"key": "registeredEmail", "value": "", "type": "default", "enabled": True},
        ],
        "_postman_variable_scope": "environment",
        "_postman_exported_using": "Codex TransRent Black Box Builder",
    }
    environment_path.write_text(json.dumps(environment, ensure_ascii=False, indent=2), encoding="utf-8")
    readme_path.write_text(
        """# TransRent API Black Box Test

Import the collection and the `TransRent API` environment into Postman.

## Running

1. Start the backend at `http://localhost:4100` with `PAYMENT_MODE=MIDTRANS_SANDBOX`.
2. Select the environment and run the folders in order, starting from `00 Setup and API`.
3. Set `gpsToken` to the exact backend `GPS_INGEST_TOKEN` when GPS ingestion is configured.
4. Payment scenarios use Midtrans Sandbox only. After a checkout request returns `checkout.redirectUrl` or `checkout.token`, complete the payment in the Sandbox web page, then run the matching `Sync Midtrans` request.
5. If the backend is only on localhost, Midtrans cannot deliver a webhook directly; the sync request is the supported local verification path.
6. Requests that depend on an unpaid order are skipped until the sync response reports `PAID`. Re-run the dependent folder after completing the web payment.
7. The collection creates synthetic QA records. Use a fresh test backend or an isolated database for repeatable runs.

The collection stores IDs and response-derived values in the environment so later requests can consume the records created by earlier requests.
""",
        encoding="utf-8",
    )
    ZIP_PATH.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        prefix = "TransRent RESTful API Black Box Test/"
        zf.write(environment_path, prefix + environment_path.name)
        zf.write(collection_path, prefix + collection_path.name)
        zf.write(readme_path, prefix + readme_path.name)


def main():
    if set(case_meta) != request_case_ids:
        missing = sorted(set(case_meta) - request_case_ids)
        extra = sorted(request_case_ids - set(case_meta))
        raise RuntimeError(f"Document/collection mismatch. Missing: {missing}; extra: {extra}")
    OUT.mkdir(parents=True, exist_ok=True)
    write_docx()
    write_postman_files()
    print(json.dumps({
        "docx": str(DOCX_PATH),
        "zip": str(ZIP_PATH),
        "scenario_count": len(cases),
        "collection_request_count": len(request_case_ids),
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
