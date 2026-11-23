from pathlib import Path
from docx import Document
from docx.shared import Inches,Pt
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
root=Path(r'outputs\Proposal_Backend_Black_Box'); d=Document(root/'Proposal Backend - Bab IV Arsitektur Backend.docx'); out=root/'Proposal Backend - Bab IV Kode Backend.docx'; images=root/'kode_backend_screens'
items=[
('Arsitektur Sistem','Inisialisasi Server Express','Potongan kode memperlihatkan pembentukan aplikasi Express, pembacaan port, pengaturan CORS dan body JSON, serta pemasangan Swagger UI. Bagian ini merupakan titik awal server yang menerima permintaan dari client.'),
('Teknologi dan Struktur Modul Backend','Impor Modul Backend','Potongan kode pada awal server.js menunjukkan pemanggilan fungsi dari modul yang menangani pemeriksaan, kewajiban kendaraan, media, operasi pembayaran, undangan, dan MoU. Fungsi yang diimpor kemudian dapat digunakan pada route yang sesuai.'),
('Perancangan dan Pemrosesan API','Endpoint Pencarian dan Reservasi','Potongan kode menunjukkan endpoint pencarian yang membaca parameter query, endpoint daftar reservasi yang memeriksa autentikasi dan peran, serta awal endpoint pembuatan reservasi. Backend mengirimkan data hasil proses dalam respons JSON.'),
('Autentikasi dan Pembatasan Hak Akses','Middleware Autentikasi dan Peran','Fungsi requireAuth memperoleh identitas pengguna dan menolak permintaan tanpa identitas yang valid. Fungsi requireRoles membandingkan peran pengguna dengan daftar peran yang diizinkan sebelum permintaan diteruskan.'),
('Pengelolaan Data dan Lingkungan','Konfigurasi Koneksi Supabase','Potongan kode membaca konfigurasi koneksi dari variabel lingkungan dan membentuk client Supabase ketika URL serta kunci yang diperlukan tersedia. Nilai kunci tidak dituliskan pada gambar.'),
('Pencarian dan Ketersediaan Kendaraan','Pencarian Kendaraan pada Mode Demo','Fungsi pencarian pada mode demo memeriksa koordinat, menyaring tipe dan ketersediaan kendaraan, menghitung jarak ke cabang, lalu mengurutkan hasil berdasarkan jarak. Jalur ini menggunakan data demo dalam memori.'),
('Proses Reservasi dan Siklus Rental','Validasi Awal Reservasi Demo','Potongan kode menunjukkan pemeriksaan peran customer, status verifikasi, keberadaan kendaraan dan cabang, serta validitas periode. Validasi ini berlangsung sebelum reservasi demo dibentuk.'),
('Integrasi Pembayaran Midtrans','Verifikasi Signature Notifikasi Midtrans','Potongan kode membentuk nilai signature menggunakan SHA-512 dan memeriksa kelengkapan data notifikasi sebelum melakukan perbandingan signature. Server key diperoleh melalui konfigurasi backend.'),
('Pelacakan dan Simulator GPS','Pembentukan Data pada Simulator GPS','Fungsi simulator membentuk data lokasi yang berisi identitas perangkat, koordinat, kecepatan, dan arah, kemudian mengirimkannya ke endpoint tracking backend. Nilai koordinat tersebut berasal dari simulasi.'),
('Pemeriksaan Kondisi dan Dokumen','Endpoint Catatan Pemeriksaan','Endpoint pemeriksaan membatasi akses kepada peran yang ditentukan, menetapkan Cache-Control private, no-store, dan mengirimkan hasil pembacaan catatan pemeriksaan sebagai JSON.'),
('Konfigurasi dan Batasan Implementasi','Penjadwalan Pemeriksaan Kedaluwarsa','Potongan kode menjalankan pemeriksaan kedaluwarsa reservasi saat server dimulai dan menjadwalkan pemeriksaan berikutnya setiap 60 detik. Kesalahan pada proses tersebut dicatat sebagai peringatan.')]
for idx,(heading,title,explain) in enumerate(items,1):
 h=next(p for p in d.paragraphs if p.style.name=='Heading 3' and p.text==heading); anchor=h._p.getnext()
 while anchor is not None:
  if anchor.tag==qn('w:p') and Paragraph(anchor,d).style.name in ('Heading 1','Heading 2','Heading 3'): break
  anchor=anchor.getnext()
 assert anchor is not None
 p=OxmlElement('w:p'); anchor.addprevious(p); a=Paragraph(p,d); a.style='Normal'; a.add_run('Potongan kode yang berkaitan dengan '+heading.lower()+' ditunjukkan pada gambar berikut.')
 table=d.add_table(rows=1,cols=1); table.style='Table Grid'; table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False; table.columns[0].width=Inches(5.5); cell=table.cell(0,0); cell.width=Inches(5.5); cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER; p=cell.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; p.add_run().add_picture(str(images/f'{idx:02d}.png'),width=Inches(5.25)); table.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit')); anchor.addprevious(table._tbl)
 p=OxmlElement('w:p'); anchor.addprevious(p); cap=Paragraph(p,d); cap.style='Caption'; cap.alignment=WD_ALIGN_PARAGRAPH.CENTER; cap.paragraph_format.first_line_indent=Pt(0); cap.add_run('Gambar 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); r=OxmlElement('w:r'); v=OxmlElement('w:t'); v.text=str(idx); r.append(v); fld.append(r); p.append(fld); cap.add_run(' '+title)
 p=OxmlElement('w:p'); anchor.addprevious(p); a=Paragraph(p,d); a.style='Normal'; a.add_run(explain)
count=0
for p in d.paragraphs:
 for fld in p._p.findall(qn('w:fldSimple')):
  if 'SEQ Gambar_4.' in fld.get(qn('w:instr'),''):
   count+=1; fld.find('.//'+qn('w:t')).text=str(count)
settings=d.settings.element; upd=settings.find(qn('w:updateFields'))
if upd is None: upd=OxmlElement('w:updateFields'); settings.append(upd)
upd.set(qn('w:val'),'true'); d.save(out); print('saved',out.resolve(),'inserted',len(items),'chapter4 figure captions',count)
