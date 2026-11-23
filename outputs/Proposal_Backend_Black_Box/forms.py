from docx import Document
from docx.shared import Inches,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from PIL import Image
from pathlib import Path
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Bab IV Empat Peran.docx'); out=base.with_name('Proposal Backend - Bab IV Form dan Popup.docx'); root=base.parent/'form_screens'
d=Document(base)
items=[
('Jadwal Serah Terima','staff-kalender.png','Kalender jadwal serah terima','Kalender digunakan untuk memilih tanggal kegiatan serah terima dan melihat jumlah kegiatan pada setiap tanggal. Pada lingkungan demo belum terdapat kegiatan yang dapat dipilih.'),
('Cabang dan Perangkat GPS','rental-cabang.png','Form tambah cabang','Form tambah cabang menyediakan isian nama, alamat, nomor telepon, dan koordinat lokasi cabang. Lokasi tersebut digunakan dalam pencarian cabang oleh pelanggan.'),
('Armada dan GPS','rental-armada.png','Form tambah armada','Form tambah armada menyediakan isian identitas kendaraan, cabang, perangkat GPS, spesifikasi, tarif, deposit, dan foto kendaraan.'),
('Perawatan Kendaraan','rental-perawatan.png','Form jadwal perawatan','Form jadwal perawatan digunakan untuk memilih kendaraan, jenis pekerjaan, judul, tanggal, dan waktu perawatan.'),
('Pajak dan Dokumen','rental-kewajiban.png','Form tambah kewajiban kendaraan','Form tambah kewajiban digunakan untuk mencatat kendaraan, jenis kewajiban, nama, jatuh tempo, nominal, dan catatan. Pembayaran kewajiban dilakukan melalui layanan di luar aplikasi.'),
('Undangan Pengelola Rental','pusat-undang.png','Form undangan pengelola rental','Form undangan pengelola rental menyediakan pilihan perusahaan serta isian nama penanggung jawab dan email pengelola.'),
('Perusahaan Rental','pusat-perusahaan.png','Form tambah perusahaan rental','Form tambah perusahaan rental memuat data perusahaan, informasi pengelola opsional, dan catatan permintaan MoU.'),
('Manajemen MoU GPS','pusat-mou.png','Form permintaan MoU GPS','Form permintaan MoU digunakan untuk memilih perusahaan tujuan dan menambahkan catatan yang akan diterima pemilik rental.')]
for heading,file,title,description in items:
 h=next(p for p in d.paragraphs if p.style.name=='Heading 4' and p.text==heading)
 anchor=h._p.getnext()
 while anchor is not None:
  if anchor.tag==qn('w:p') and Paragraph(anchor,d).style.name in ('Heading 1','Heading 2','Heading 3','Heading 4'): break
  anchor=anchor.getnext()
 assert anchor is not None
 p=OxmlElement('w:p'); anchor.addprevious(p); pp=Paragraph(p,d); pp.style='Normal'; pp.add_run(description)
 table=d.add_table(rows=1,cols=1); table.style='Table Grid'; table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False; table.columns[0].width=Inches(5.5); cell=table.cell(0,0); cell.width=Inches(5.5); p=cell.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; w,hh=Image.open(root/file).size; p.add_run().add_picture(str(root/file),width=Inches(min(5.25,5.5*w/hh))); table.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit')); anchor.addprevious(table._tbl)
 p=OxmlElement('w:p'); anchor.addprevious(p); cap=Paragraph(p,d); cap.style='Caption'; cap.alignment=WD_ALIGN_PARAGRAPH.CENTER; cap.paragraph_format.first_line_indent=Pt(0); cap.add_run('Gambar 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); r=OxmlElement('w:r'); t=OxmlElement('w:t'); t.text='0'; r.append(t); fld.append(r); p.append(fld); cap.add_run(' '+title)
# Renumber cached sequence values in document order so figures display correctly before fields are refreshed.
count=0
for p in d.paragraphs:
 for fld in p._p.findall(qn('w:fldSimple')):
  if 'SEQ Gambar_4.' in fld.get(qn('w:instr'),''):
   count+=1; fld.find('.//'+qn('w:t')).text=str(count)
assert count==38,count
d.save(out)
print('saved',out.resolve(),'figures',count,'added',len(items))
