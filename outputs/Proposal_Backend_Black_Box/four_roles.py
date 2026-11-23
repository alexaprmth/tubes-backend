from docx import Document
from docx.shared import Inches,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
from PIL import Image
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Bab IV Gambar Revisi.docx'); out=base.with_name('Proposal Backend - Bab IV Empat Peran.docx'); root=base.parent/'role_screens'
d=Document(base); first=next(p for p in d.paragraphs if p.style.name=='Heading 3' and p.text=='Antarmuka Masuk')
p=first.insert_paragraph_before('Antarmuka Pelanggan'); p.style='Heading 3'
p=first.insert_paragraph_before('Antarmuka pelanggan mencakup halaman akses akun serta fitur yang digunakan untuk mencari kendaraan, membuat dan memantau reservasi, melihat rental, transaksi, dan profil.'); p.style='Normal'
active=False
for p in d.paragraphs:
 if p is first: pass
 if p.text=='Antarmuka Masuk' and p.style.name=='Heading 3': active=True
 if active and p.style.name=='Heading 3' and p.text.startswith('Antarmuka '): p.style='Heading 4'
 if p.text=='DAFTAR PUSTAKA': break
# Add sections before bibliography, with a heading, explanatory paragraph, full UI image, and caption.
bib=next(p for p in d.paragraphs if p.text=='DAFTAR PUSTAKA')
groups=[('Antarmuka Staff Rental','Antarmuka staff rental digunakan untuk melihat jadwal serah terima, jadwal pengembalian, dan lokasi kendaraan yang sedang disewa. Gambar pada bagian ini menggunakan data demo.',[
('Jadwal Serah Terima','staff-serah.png','Halaman jadwal serah terima menampilkan kegiatan yang perlu dilakukan dan riwayat pemeriksaan kendaraan. Petugas dapat memilih kelompok waktu atau tanggal untuk melihat jadwal yang tersedia.'),
('Jadwal Pengembalian','staff-kembali.png','Halaman jadwal pengembalian digunakan untuk melihat jadwal kendaraan kembali dan riwayat pemeriksaan. Petugas dapat memilih tanggal untuk meninjau kegiatan pengembalian.'),
('Pelacakan Kendaraan','staff-pelacakan.png','Halaman pelacakan menampilkan peta dan daftar kendaraan rental aktif. Lokasi berasal dari GPS simulasi; pada data demo ini belum terdapat kendaraan aktif.')]),
('Antarmuka Admin Rental','Antarmuka admin rental digunakan untuk memantau dan mengelola kegiatan perusahaan rental. Tampilan berikut menggunakan akun dan data demo pada lingkungan terpisah.',[
('Ringkasan Admin Rental','rental-ringkasan.png','Halaman ringkasan menampilkan jumlah kendaraan tersedia, reservasi menunggu, rental aktif, dan kegiatan yang memerlukan perhatian. Informasi pesanan dan bagian rental tercatat juga ditampilkan sebagai ringkasan usaha.'),
('Transaksi Admin Rental','rental-transaksi.png','Halaman transaksi menampilkan kategori dan status tagihan serta catatan bagi hasil. Informasi bagi hasil merupakan catatan perhitungan dan tidak menunjukkan transfer otomatis.'),
('Cabang dan Perangkat GPS','rental-cabang.png','Halaman cabang dan GPS menampilkan lokasi, kontak cabang, serta kategori perangkat GPS. Admin rental dapat membuka informasi cabang dan mengelola data yang berkaitan dengan armada perusahaan.'),
('Reservasi Masuk','rental-reservasi.png','Halaman reservasi masuk menampilkan jadwal dan status reservasi pelanggan. Admin rental dapat menggunakan pilihan kegiatan, status, dan tanggal untuk meninjau reservasi.'),
('Rental Berjalan','rental-berjalan.png','Halaman rental dan penyelesaian digunakan untuk memantau rental dan proses penyelesaiannya. Daftar dapat dikelompokkan berdasarkan status untuk melihat informasi denda, sengketa, dan pengembalian dana.'),
('Armada dan GPS','rental-armada.png','Halaman armada menampilkan kendaraan, status ketersediaan, dan kesiapan GPS. Admin rental dapat membuka detail kendaraan atau menggunakan fitur penambahan armada.'),
('Perawatan Kendaraan','rental-perawatan.png','Halaman perawatan menampilkan daftar pekerjaan dan kalender perawatan kendaraan. Admin rental dapat melihat pekerjaan berdasarkan status atau menggunakan fitur penjadwalan perawatan.'),
('Pajak dan Dokumen','rental-pajak.png','Halaman pajak dan dokumen digunakan untuk memantau kewajiban kendaraan dan jatuh temponya. Daftar dapat disaring menurut status dan tanggal yang dipilih.'),
('MoU Layanan GPS','rental-mou.png','Halaman MoU layanan GPS menampilkan kerja sama yang aktif, permintaan, dan riwayat. Informasi MoU mencakup tahap, masa berlaku, dan izin pelacakan GPS.')]),
('Antarmuka Admin Pusat','Antarmuka admin pusat digunakan untuk memantau dan mengelola data perusahaan, pelanggan, undangan pengelola, dan kerja sama GPS. Gambar diambil menggunakan data demo.',[
('Ringkasan Admin Pusat','pusat-ringkasan.png','Halaman ringkasan menampilkan jumlah perusahaan, status verifikasi pelanggan, MoU aktif, serta informasi yang perlu diperiksa. Ringkasan bagi hasil merupakan nilai yang tercatat pada sistem.'),
('Undangan Pengelola Rental','pusat-undangan.png','Halaman undangan digunakan untuk melihat dan mengelola undangan pengelola rental. Daftar menyediakan pencarian dan filter status undangan.'),
('Verifikasi Pelanggan','pusat-verifikasi.png','Halaman verifikasi pelanggan menampilkan daftar akun dan status verifikasinya. Admin pusat dapat membuka detail pelanggan dan melakukan pemeriksaan sesuai proses yang tersedia pada sistem.'),
('Perusahaan Rental','pusat-perusahaan.png','Halaman perusahaan rental menampilkan daftar perusahaan, status operasional, jumlah cabang, dan informasi MoU GPS. Admin pusat dapat mencari perusahaan atau membuka detailnya.'),
('Manajemen MoU GPS','pusat-mou.png','Halaman manajemen MoU GPS menampilkan jumlah dan status kerja sama setiap perusahaan. Admin pusat dapat membuka detail MoU dan menggunakan fitur permintaan MoU.')])]
num=14
for group,opening,items in groups:
 p=bib.insert_paragraph_before(group); p.style='Heading 3'
 p=bib.insert_paragraph_before(opening); p.style='Normal'
 for title,file,description in items:
  p=bib.insert_paragraph_before(title); p.style='Heading 4'
  p=bib.insert_paragraph_before(description); p.style='Normal'
  table=d.add_table(rows=1,cols=1); table.style='Table Grid'; table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False; table.columns[0].width=Inches(5.5); c=table.cell(0,0); c.width=Inches(5.5); c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
  p=c.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1
  w,h=Image.open(root/file).size; p.add_run().add_picture(str(root/file),width=Inches(min(5.25,5.5*w/h)))
  trpr=table.rows[0]._tr.get_or_add_trPr(); trpr.append(OxmlElement('w:cantSplit')); bib._p.addprevious(table._tbl)
  p=bib.insert_paragraph_before(); p.style='Caption'; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.add_run('Gambar 4. ')
  fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); r=OxmlElement('w:r'); t=OxmlElement('w:t'); t.text=str(num); r.append(t); fld.append(r); p._p.append(fld); p.add_run(' Antarmuka '+title); num+=1
settings=d.settings.element; upd=settings.find(qn('w:updateFields'))
if upd is None: upd=OxmlElement('w:updateFields'); settings.append(upd)
upd.set(qn('w:val'),'true'); d.save(out)
c=Document(out); print('saved',out.resolve(),'new figures',num-14,'role headings',[(p.style.name,p.text) for p in c.paragraphs if p.text in [g[0] for g in groups]+['Antarmuka Pelanggan']]); print('customer features heading4',sum(p.style.name=='Heading 4' and p.text=='Antarmuka Masuk' for p in c.paragraphs))
