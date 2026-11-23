from docx import Document
from docx.shared import Inches,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
from copy import deepcopy
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Skenario Black Box Revisi.docx'); out=base.with_name('Proposal Backend - Bab IV Hasil.docx'); root=base.parent/'screenshots'
d=Document(base); bib=next(p for p in d.paragraphs if p.text=='DAFTAR PUSTAKA'); bib.paragraph_format.page_break_before=True
chapter=bib.insert_paragraph_before(); chapter.style='Heading 1'; chapter.alignment=WD_ALIGN_PARAGRAPH.CENTER; chapter.paragraph_format.page_break_before=True; chapter.add_run().add_break(); chapter.add_run('HASIL')
def para(text,style='Normal'):
 p=bib.insert_paragraph_before(); p.style=style; p.add_run(text); return p
para('Bab ini menjelaskan hasil antarmuka web TransRent pada halaman akses akun dan ruang kerja pelanggan. Setiap tampilan memperlihatkan fungsi yang digunakan pelanggan dalam mencari kendaraan, memantau reservasi, melihat rental, dan memeriksa transaksi.')
para('Antarmuka Web','Heading 2')
para('Antarmuka web TransRent digunakan untuk menghubungkan pelanggan dengan fungsi penyewaan kendaraan. Tampilan berikut menunjukkan halaman yang dapat diakses sebelum masuk dan setelah pelanggan masuk ke dalam sistem. Gambar diambil dari aplikasi menggunakan data yang tersedia pada akun pengujian.')
items=[
('Antarmuka Masuk','00-masuk.png','Halaman masuk digunakan oleh pengguna untuk mengakses TransRent sesuai dengan perannya. Pengguna memasukkan email dan kata sandi pada formulir yang tersedia, kemudian memilih tombol masuk. Halaman ini juga menyediakan pilihan untuk mendaftar dan memulihkan kata sandi.'),
('Antarmuka Pendaftaran Pelanggan','00-daftar.png','Halaman pendaftaran digunakan untuk membuat akun pelanggan. Formulir menyediakan isian data identitas dan akun serta pilihan unggah dokumen KTP dan SIM. Dokumen yang dikirimkan selanjutnya diperiksa oleh Admin Pusat sesuai proses verifikasi sistem.'),
('Antarmuka Lupa Kata Sandi','00-pemulihan.png','Halaman lupa kata sandi menyediakan kolom email untuk meminta tautan pemulihan akun. Pengguna dapat kembali ke halaman masuk melalui tombol yang tersedia. Tampilan ini menunjukkan formulir permintaan pemulihan tanpa melakukan pengiriman tautan.'),
('Antarmuka Pencarian Kendaraan','01-pencarian.png','Halaman pencarian kendaraan menyediakan pengaturan tanggal mulai, tanggal selesai, dan tipe kendaraan. Pelanggan juga dapat menggunakan lokasi untuk menentukan titik pencarian. Peta dan bagian rekomendasi ditampilkan pada halaman yang sama.'),
('Antarmuka Hasil Pencarian Kendaraan','02-hasil.png','Hasil pencarian menampilkan kendaraan yang sesuai dengan periode dan kriteria yang dipilih. Setiap pilihan menampilkan nama kendaraan, perusahaan dan cabang, jarak, informasi kendaraan, serta harga per hari. Pelanggan dapat memilih kendaraan untuk melihat konfirmasi reservasi.'),
('Antarmuka Konfirmasi Reservasi','03-konfirmasi.png','Tampilan konfirmasi reservasi memperlihatkan kendaraan dan cabang yang dipilih, durasi sewa, pilihan serah terima, biaya sewa, deposit, dan total reservasi. Pelanggan dapat memilih pengambilan di cabang atau pengantaran sebelum melanjutkan pembuatan reservasi.'),
('Antarmuka Daftar Reservasi','04-reservasi.png','Halaman reservasi menampilkan daftar pesanan pelanggan beserta informasi kendaraan, perusahaan, periode, biaya, dan status reservasi. Pelanggan dapat menggunakan filter status untuk melihat kelompok reservasi tertentu dan membuka rincian setiap pesanan.'),
('Antarmuka Detail Reservasi','05-detail.png','Detail reservasi memperlihatkan informasi kendaraan, jadwal perjalanan, status GPS, lokasi serah terima, dan rincian pembayaran. Informasi tersebut membantu pelanggan memeriksa kembali data reservasi yang telah dibuat.'),
('Antarmuka Rental dan Penyelesaian','06-rental.png','Halaman rental dan penyelesaian menampilkan daftar rental berdasarkan statusnya. Pada setiap rental tersedia informasi deposit, denda, selisih yang belum dibayar, dan sisa deposit untuk pengembalian dana. Pelanggan juga dapat membuka detail rental dan pemeriksaan kendaraan.'),
('Antarmuka Pelacakan Kendaraan','07-pelacakan.png','Halaman pelacakan kendaraan menampilkan daftar rental aktif dan lokasi terakhir yang tersedia. Informasi lokasi pada tampilan ini berasal dari GPS simulasi. Pada saat tangkapan layar diambil, latar peta masih dalam proses pemuatan.'),
('Antarmuka Transaksi','08-transaksi.png','Halaman transaksi menampilkan tagihan dan status pembayaran pelanggan. Pelanggan dapat memfilter transaksi berdasarkan kategori dan status, serta membuka detail atau bukti pembayaran pada transaksi yang tersedia.'),
('Antarmuka Detail Pembayaran','09-pembayaran.png','Detail pembayaran menampilkan jumlah tagihan, status, layanan pembayaran, dan batas waktu transaksi. Contoh pada gambar menunjukkan transaksi dengan status lunas melalui Midtrans pada lingkungan uji coba.'),
('Antarmuka Profil Pelanggan','10-profil.png','Halaman profil menampilkan informasi akun pelanggan dan status verifikasi dokumen. Pada tampilan ini, keterangan sistem menyatakan bahwa foto dokumen masih berupa contoh dan persetujuan admin mengaktifkan akun secara administratif.')]
for i,(title,img,description) in enumerate(items,1):
 para(title,'Heading 3'); para(description)
 p=bib.insert_paragraph_before(); p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.keep_with_next=True; p.add_run().add_picture(str(root/img),width=Inches(5.5))
 c=bib.insert_paragraph_before(); c.style='Caption'; c.alignment=WD_ALIGN_PARAGRAPH.CENTER; c.paragraph_format.first_line_indent=Pt(0); c.add_run('Gambar 4. ')
 fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); r=OxmlElement('w:r'); t=OxmlElement('w:t'); t.text=str(i); r.append(t); fld.append(r); c._p.append(fld); c.add_run(' '+title)
settings=d.settings.element; upd=settings.find(qn('w:updateFields'))
if upd is None: upd=OxmlElement('w:updateFields'); settings.append(upd)
upd.set(qn('w:val'),'true'); d.save(out)
a=Document(out); print('Saved:',out.resolve(),'new images:',len(items),'total inline images:',len(a.inline_shapes)); print('headings:',[p.text for p in a.paragraphs if p.style.name=='Heading 3' and p.text.startswith('Antarmuka')])
