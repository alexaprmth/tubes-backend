from pathlib import Path
from docx import Document
from docx.shared import Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
folder=Path(r'outputs\Proposal_Backend_Black_Box'); source=folder/'Proposal Backend - Hasil BB127 Diperbaiki.docx'; output=folder/'Proposal Backend - Bab IV Arsitektur Backend.docx'; d=Document(source)
anchor=next(p for p in d.paragraphs if p.style.name=='Heading 2' and p.text=='Antarmuka Web')
intro=next(p for p in d.paragraphs if p.text.startswith('Bab ini menjelaskan hasil antarmuka web TransRent'))
intro.text='Bab ini menjelaskan hasil implementasi TransRent yang meliputi arsitektur dan mekanisme backend, antarmuka web, serta hasil pengujian Black Box Testing. Penjelasan backend mencakup komponen, alur permintaan, pengelolaan data, autentikasi, dan integrasi yang digunakan dalam proses penyewaan kendaraan.'
def add(text,style='Normal'):
 p=anchor.insert_paragraph_before(text); p.style=style; return p
add('Implementasi Arsitektur dan Backend','Heading 2')
add('Backend TransRent berfungsi sebagai penghubung antara antarmuka web, data penyewaan, dan layanan eksternal. Backend menerima permintaan melalui Application Programming Interface (API), memeriksa data dan hak akses, menjalankan aturan proses penyewaan, kemudian mengirimkan respons kepada aplikasi. Bagian ini menjelaskan implementasi yang terdapat pada proyek serta batasan lingkungan demo dan layanan yang terhubung.')
sections=[
('Arsitektur Sistem',[
'Implementasi menggunakan arsitektur client-server. Aplikasi web React bertindak sebagai client yang menampilkan halaman dan mengirimkan permintaan HTTP. Backend Node.js dan Express menyediakan endpoint API, sedangkan Supabase digunakan sebagai layanan basis data dan autentikasi ketika konfigurasi koneksi tersedia. Backend juga terhubung dengan Midtrans untuk pembayaran serta menerima data lokasi dari simulator GPS.',
'Alur permintaan dimulai ketika pengguna melakukan tindakan pada antarmuka, misalnya mencari kendaraan atau membuat reservasi. Client mengirimkan parameter atau data permintaan ke endpoint backend. Backend memproses permintaan melalui middleware dan fungsi yang sesuai, mengakses data yang diperlukan, lalu mengembalikan respons dalam format JSON. Pada proses tertentu, backend juga berkomunikasi dengan layanan eksternal sebelum memberikan hasil kepada client.',
'Secara ringkas, hubungan komponen pada implementasi adalah: antarmuka web → API Express → fungsi autentikasi dan proses bisnis → data demo atau Supabase. Untuk pembayaran, API berkomunikasi dengan Midtrans; untuk pelacakan, simulator mengirimkan lokasi ke endpoint backend dan client membaca data pelacakan melalui API.'
]),
('Teknologi dan Struktur Modul Backend',[
'Backend dikembangkan menggunakan JavaScript dengan runtime Node.js dan framework Express. Express digunakan untuk mendefinisikan route, middleware, pembacaan body JSON, dan penanganan kesalahan. Paket cors mengatur asal permintaan yang diizinkan, sedangkan dotenv membaca konfigurasi lingkungan. Dokumentasi endpoint disajikan melalui Swagger UI dan spesifikasi OpenAPI.',
'Berkas server.js menjadi titik masuk yang membentuk aplikasi Express dan menghubungkan endpoint dengan fungsi pemrosesan. Modul auth.js menangani autentikasi dan penentuan peran, db.js menyiapkan koneksi Supabase, serta data/store.js memuat fungsi pembacaan dan perubahan data untuk mode demo maupun fungsi yang berhubungan dengan Supabase.',
'Modul operations.js dan payments.js menangani operasi tagihan serta integrasi Midtrans. Modul lain menangani kebutuhan yang lebih khusus, antara lain inspection-records.js untuk catatan pemeriksaan, vehicle-obligations.js untuk kewajiban kendaraan, vehicle-media.js dan storage.js untuk media, invites.js untuk undangan, serta mou.js dan modul MoU terkait untuk dokumen kerja sama.'
]),
('Perancangan dan Pemrosesan API',[
'Endpoint utama menggunakan awalan /api dan dikelompokkan berdasarkan sumber daya atau proses. Contohnya, GET /api/branches/search digunakan untuk pencarian, POST /api/reservations untuk membuat reservasi, GET /api/reservations untuk membaca reservasi sesuai pengguna, dan POST /api/reservations/:id/handover untuk proses serah terima. Bagian :id pada alamat tersebut menunjukkan identitas sumber daya yang diproses.',
'Permintaan yang membawa data dikirimkan melalui body JSON, sedangkan pencarian menerima parameter seperti koordinat, tanggal mulai, tanggal selesai, dan tipe kendaraan melalui query. Respons berhasil dapat memuat objek atau daftar, seperti reservation, reservations, atau results. Pembuatan data tertentu menggunakan HTTP 201; pembacaan atau perubahan yang berhasil umumnya mengembalikan HTTP 200.',
'Pada implementasi Express, fungsi asyncRoute meneruskan kesalahan dari operasi asinkron ke middleware penanganan kesalahan. Middleware tersebut menggunakan status yang disediakan oleh fungsi proses, atau HTTP 500 apabila status tidak ditentukan, dan mengembalikan pesan dalam JSON. Contoh status yang digunakan adalah 400 untuk masukan tidak valid, 401 untuk autentikasi yang tidak berhasil, 403 untuk akses yang tidak diizinkan, 404 untuk data yang tidak ditemukan, dan 409 untuk konflik kondisi proses.',
'Dokumentasi API dapat dibuka melalui /api-docs, sedangkan spesifikasi OpenAPI tersedia melalui GET /api/openapi.json. Pemeriksaan layanan menggunakan GET /api/health dan GET /api/health/deep; pemeriksaan mendalam mempertimbangkan keterjangkauan dan kesiapan skema ketika basis data dikonfigurasi.'
]),
('Autentikasi dan Pembatasan Hak Akses',[
'Autentikasi dilakukan melalui endpoint /api/auth, termasuk login, registrasi, pemulihan kata sandi, dan pembaruan sesi. Pada mode Supabase, backend memeriksa access token melalui Supabase Auth dan membaca profil pengguna untuk memperoleh identitas, peran, perusahaan, serta status verifikasi. Token dikirim oleh client pada header Authorization dengan skema Bearer.',
'Middleware requireAuth memeriksa identitas pengguna sebelum permintaan dilanjutkan. Middleware requireRoles membatasi endpoint berdasarkan peran CUSTOMER, STAFF, RENTAL_ADMIN, atau CENTRAL_ADMIN. Contohnya, pembuatan reservasi ditujukan bagi customer, pengelolaan armada ditujukan bagi admin rental, sedangkan verifikasi pelanggan dan pengelolaan perusahaan ditujukan bagi admin pusat.',
'Pembatasan akses juga diterapkan pada fungsi yang memproses objek berdasarkan perusahaan dan kepemilikan. Data yang dikirim kepada staff pada beberapa endpoint disesuaikan dengan menghilangkan informasi keuangan atau identitas perangkat tertentu. Pengaturan ini menjelaskan mekanisme yang diimplementasikan dan tidak dengan sendirinya membuktikan bahwa seluruh kemungkinan celah keamanan telah teruji.'
]),
('Pengelolaan Data dan Lingkungan',[
'Modul db.js membentuk client Supabase berdasarkan variabel konfigurasi. Backend memiliki dua kondisi penyimpanan: demo-in-memory ketika koneksi Supabase tidak dikonfigurasi, dan Supabase ketika URL serta kunci backend tersedia. Pada mode demo, data berada di memori proses dan akan hilang setelah server dihentikan; hasil pengujian pada mode ini tidak dapat dianggap sebagai bukti keberhasilan penyimpanan pada Supabase.',
'Pada jalur Supabase, data yang digunakan mencakup profil, perusahaan rental, cabang, kendaraan, reservasi, pembayaran, rental, pemeriksaan, denda, refund, perawatan, perangkat dan lokasi GPS, serta MoU. Operasi yang membutuhkan transaksi tertentu diteruskan melalui fungsi basis data atau Remote Procedure Call (RPC) yang dipanggil backend. Kesiapan skema diperiksa sebelum operasi tulis tertentu agar backend tidak melanjutkan transaksi ketika basis data belum siap.',
'Konfigurasi seperti URL layanan, kunci backend, mode pembayaran, dan token GPS dibaca dari variabel lingkungan. Service-role key Supabase digunakan pada sisi backend untuk operasi tepercaya dan tidak ditampilkan pada antarmuka web. Penyimpanan dokumen dan media dapat menggunakan Supabase Storage; perilaku alternatif bergantung pada konfigurasi dan mode yang digunakan.'
]),
('Pencarian dan Ketersediaan Kendaraan',[
'Pencarian kendaraan menerima lokasi pelanggan, periode sewa, dan pilihan tipe kendaraan. Backend menghitung jarak antara koordinat pelanggan dan cabang menggunakan rumus Haversine, kemudian mengurutkan kendaraan berdasarkan jarak. Informasi jarak juga digunakan untuk menentukan apakah pengantaran berada dalam batas radius yang digunakan aplikasi, yaitu 15 kilometer.',
'Pada jalur Supabase, pencarian mempertimbangkan perusahaan aktif, MoU GPS yang aktif dan mengizinkan pelacakan, kesiapan perangkat GPS, status kendaraan, perawatan, dan benturan periode dengan reservasi atau rental. Pada jalur demo, pencarian menggunakan data dalam memori dan pemeriksaan ketersediaan demo. Perbedaan jalur tersebut perlu diperhatikan ketika membandingkan hasil antarlingkungan.',
'Sebelum reservasi dibuat, backend memeriksa kembali kelengkapan periode, verifikasi pelanggan, kesiapan kendaraan, dan konflik ketersediaan. Untuk pengantaran, alamat, nomor penerima, dan jarak pengantaran diperiksa. Pemeriksaan ulang saat reservasi diperlukan karena kondisi kendaraan dapat berubah setelah hasil pencarian ditampilkan.'
]),
('Proses Reservasi dan Siklus Rental',[
'Pelanggan yang telah terautentikasi mengirimkan kendaraan, tanggal, dan pilihan serah terima melalui POST /api/reservations. Pada jalur demo, backend memeriksa verifikasi pelanggan dan kesiapan perusahaan, MoU, GPS, kendaraan, serta periode. Jika diterima, backend membuat reservasi dengan status PENDING_PAYMENT, menghitung biaya sewa dan deposit, serta menyimpan batas waktu pembayaran.',
'Setelah pembayaran reservasi tercatat, reservasi dapat berstatus CONFIRMED sesuai hasil proses pembayaran. Staff atau admin rental dapat menjalankan handover melalui endpoint reservasi yang sesuai. Backend memeriksa peran, lingkup perusahaan, status reservasi, dan kesiapan kendaraan sebelum membentuk data rental dan pemeriksaan awal.',
'Pengembalian kendaraan diproses melalui POST /api/rentals/:id/return dan menghasilkan catatan pemeriksaan akhir serta perhitungan penyelesaian. Informasi denda dan refund diproses sesuai kondisi rental. Untuk refund positif pada aturan yang diuji, konfirmasi menghasilkan refund APPROVED sementara rental tetap RETURN_PENDING_REVIEW sampai pencatatan payout. Persetujuan tersebut tidak sama dengan bukti transfer dana ke rekening.',
'Backend juga menjalankan pemeriksaan berkala terhadap reservasi yang menunggu pembayaran. Pada proses server, expiry sweep dipanggil saat aplikasi dimulai dan dijadwalkan setiap 60 detik. Status yang dipakai dalam penjelasan ini mengikuti implementasi dan dapat berbeda menurut tahap proses serta mode pembayaran.'
]),
('Integrasi Pembayaran Midtrans',[
'Integrasi pembayaran dibuat pada backend melalui modul payments.js dan operations.js. Ketika Midtrans diaktifkan, backend membuat transaksi Snap menggunakan data order dan nominal yang telah dibentuk sistem. Respons checkout dapat berisi token atau redirect URL yang digunakan client untuk membuka halaman pembayaran. Server key hanya digunakan di backend.',
'Status pembayaran dapat diperbarui melalui sinkronisasi order atau notifikasi Midtrans ke POST /api/webhooks/midtrans. Endpoint webhook memeriksa signature notifikasi sebelum meneruskan proses pembaruan. Fungsi pembayaran juga memeriksa kesesuaian nominal notifikasi dengan nilai order sebelum memproses perubahan status pada jalur demo.',
'Pada pengujian yang dicatat di bagian berikutnya, Midtrans digunakan dalam lingkungan Sandbox dan pembayaran dilakukan melalui simulator QRIS. Karena itu, status PAID menunjukkan hasil transaksi uji; hasil tersebut tidak membuktikan pembayaran produksi atau pengiriman refund ke rekening.'
]),
('Pelacakan dan Simulator GPS',[
'Simulator GPS pada proyek mengirimkan data perangkat, latitude, longitude, kecepatan, dan arah secara periodik ke POST /api/tracking/location. Interval bawaan simulator adalah 10 detik dan dapat diatur melalui konfigurasi. Koordinat yang dikirim merupakan data simulasi, bukan pengukuran dari perangkat fisik.',
'Endpoint penerimaan lokasi memeriksa header x-gps-token terhadap token yang dikonfigurasi di backend; token yang tidak tersedia atau tidak valid menyebabkan permintaan ditolak. Pengguna yang memiliki hak akses dapat membaca kendaraan yang dapat dilacak melalui GET /api/tracking/vehicles dan riwayat lokasi kendaraan melalui GET /api/vehicles/:id/locations.'
]),
('Pemeriksaan Kondisi dan Dokumen',[
'Proses pemeriksaan kendaraan mencatat kondisi pada tahap serah terima dan pengembalian. Endpoint GET /api/rentals/:id/inspections mengembalikan catatan pemeriksaan sesuai akses pengguna dan menetapkan Cache-Control private, no-store pada respons. Data pemeriksaan membantu proses peninjauan kondisi kendaraan dan penyelesaian rental.',
'Pengelolaan dokumen meliputi media kendaraan serta dokumen yang berkaitan dengan akun dan MoU sesuai fitur yang tersedia. Modul storage.js dapat mengunggah data ke Supabase Storage ketika terhubung; pada mode demo data dapat menggunakan representasi alternatif. Mekanisme penyimpanan harus dibedakan dari pembuktian bahwa dokumen identitas telah diperiksa keasliannya.'
]),
('Konfigurasi dan Batasan Implementasi',[
'Secara lokal, backend dijalankan dari folder backend menggunakan perintah npm run dev untuk pengembangan atau npm start untuk menjalankan server. Port bawaan adalah 4100 apabila variabel PORT tidak ditetapkan. Frontend perlu mengarahkan alamat API ke server backend yang digunakan; nilai konfigurasi dan kunci layanan tidak perlu dicantumkan pada laporan.',
'Implementasi mendukung beberapa mode dan dependensi eksternal, sehingga keberhasilan suatu fungsi perlu dikaitkan dengan konfigurasi pengujiannya. Hasil pengujian pada mode demo, pembayaran Sandbox, dan GPS simulasi dijelaskan pada subbab pengujian. Hasil tersebut tidak otomatis membuktikan penggunaan Supabase produksi, perangkat GPS fisik, pengiriman email nyata, maupun transfer dana.'
])]
for heading,paras in sections:
 add(heading,'Heading 3')
 for text in paras: add(text)
# Request field refresh for Word TOC and existing numbered fields.
settings=d.settings.element; upd=settings.find(qn('w:updateFields'))
if upd is None: upd=OxmlElement('w:updateFields'); settings.append(upd)
upd.set(qn('w:val'),'true'); d.save(output)
check=Document(output); titles=[p.text for p in check.paragraphs if p.style.name=='Heading 2' and p.text in ('Implementasi Arsitektur dan Backend','Antarmuka Web','Hasil Pengujian Black Box Testing')]; print('saved',output.resolve(),'sections',len(sections),'heading order',titles)
