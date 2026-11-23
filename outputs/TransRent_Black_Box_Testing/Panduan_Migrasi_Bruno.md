# Migrasi pengujian TransRent ke Bruno

Paket Postman yang tersedia dapat digunakan sebagai sumber impor awal Bruno. Paket ini belum diverifikasi sebagai koleksi Bruno yang siap dijalankan seluruhnya.

1. Ekstrak `TransRent_Postman_Black_Box_Collection.zip`.
2. Di Bruno, pilih Import Collection dan pilih `TransRent API Black Box.postman_collection.json` dari folder hasil ekstrak.
3. Impor `TransRent API.postman_environment.json` melalui pengaturan environment Bruno, lalu pilih environment tersebut. Periksa `baseUrl` dan kredensial lokal.
4. Periksa script sebelum menjalankan: pembuatan tanggal, token per role, penyimpanan ID, serta logika skip dan urutan request memerlukan uji kompatibilitas Bruno.
5. Pada alur Midtrans Sandbox, jalankan checkout, buka redirect URL, selesaikan pembayaran simulasi, lalu jalankan sinkronisasi sebelum request yang bergantung pada pembayaran.

Backend dan data uji dapat berubah sejak skenario dibuat. Cocokkan skenario dengan API yang sedang berjalan sebelum mencatat hasil pengujian. Request yang membuat atau mengubah data akan mengubah database yang dituju; gunakan data uji.
