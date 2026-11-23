from docx import Document
from docx.shared import Inches, Pt
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from copy import deepcopy
from pathlib import Path
src=Path(r'C:\Kuliah\SEMESTER 7\Pemrograman Backend\transrent-system\outputs\TransRent_Black_Box_Testing\TransRent_Bruno_Terbaru\TransRent_Skenario_Black_Box_Bruno.docx')
proposal=Path(r'C:\Users\Alee\OneDrive\Documents\Proposal Backend.docx')
out=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Skenario Black Box.docx')
d=Document(proposal); s=Document(src)
head=next(p for p in d.paragraphs if p.text=='Perancangan Skenario Pengujian Black Box')
intro=next(p for p in d.paragraphs if p.text.startswith('Pengujian Black Box membandingkan masukan'))
intro.text='Pengujian Black Box membandingkan masukan dan keluaran sistem dengan persyaratan tanpa melihat struktur internal kode. Setiap skenario memuat ID pengujian, skenario, data uji, dan hasil yang diharapkan. Hasil aktual dan status pengujian dicatat pada saat pelaksanaan. Rancangan skenario pengujian ditunjukkan pada Tabel 3. 28.'
p=intro.insert_paragraph_before(); intro._p.addnext(p._p)
p.style=intro.style
p.add_run(s.paragraphs[1].text.replace('Jalankan sesuai urutan dan ikuti jeda pembayaran Sandbox pada panduan.', 'Pengujian dilakukan sesuai urutan dan mengikuti jeda pembayaran Sandbox pada panduan.').replace('untuk rangkaian lengkap lewati keduanya, jalankan', 'pada rangkaian lengkap kedua skenario tersebut dilewati, kemudian dilakukan').replace('selesaikan pembayaran di browser, lalu lanjutkan', 'pembayaran diselesaikan melalui browser, kemudian dilanjutkan').replace('dan bayar denda sebelum', 'dan pembayaran denda dilakukan sebelum'))
t=next(t for t in d.tables if t.cell(0,0).text=='ID' and len(t.rows)==2)
t.autofit=False
widths=[0.70,1.25,2.15,1.40]
for grid,w in zip(t._tbl.tblGrid.gridCol_lst,widths): grid.set(qn('w:w'),str(round(w*1440)))
for row in t.rows:
 for cell,w in zip(row.cells,widths): cell.width=Inches(w)
trpr=t.rows[0]._tr.get_or_add_trPr(); repeat=OxmlElement('w:tblHeader'); repeat.set(qn('w:val'),'true'); trpr.append(repeat)
t._tbl.remove(t.rows[1]._tr)
notes=['Pengujian kesiapan memeriksa layanan backend, koneksi basis data, dan ketersediaan kontrak API.','Pengujian login memeriksa autentikasi dan kesesuaian peran pada akun uji.','Pengujian akses dan bagi hasil memeriksa pembatasan hak akses serta informasi pembagian hasil.','Pengujian MoU akademik memeriksa proses dan validasi persetujuan kerja sama pada data uji.','Pengujian armada dan kewajiban memeriksa pengelolaan kendaraan serta kewajiban yang terkait.','Pengujian reservasi dan Midtrans memeriksa validasi reservasi serta alternatif checkout pada lingkungan Sandbox.','Pengujian pelanggan dan pencarian memeriksa registrasi, profil pelanggan, dan pencarian kendaraan.','Pengujian master dan administrasi memeriksa pengelolaan data master serta validasi akses dan masukan.','Pengujian perawatan dan MoU memeriksa pengelolaan perawatan kendaraan dan proses kerja sama.','Pengujian Midtrans dan rental manual memeriksa pembayaran Sandbox dan proses operasional penyewaan.','Pengujian refund tanpa denda manual memeriksa pengembalian deposit pada alur tanpa denda.']
counts=[]
for idx,(table,note) in enumerate(zip(s.tables,notes)):
 title=s.paragraphs[2+idx].text if False else None
 # Source body paragraphs and tables alternate after title and introduction.
 from docx.text.paragraph import Paragraph
 prev=table._tbl.getprevious(); title=Paragraph(prev,s).text
 row=t.add_row(); merged=row.cells[0].merge(row.cells[3]); merged.text=''; para=merged.paragraphs[0]; para.paragraph_format.first_line_indent=Pt(0); para.paragraph_format.space_after=Pt(0); para.paragraph_format.line_spacing=1
 run=para.add_run(title+'. '); run.bold=True; run.font.name='Times New Roman'; run.font.size=Pt(10)
 run=para.add_run(note); run.font.name='Times New Roman'; run.font.size=Pt(10)
 counts.append(len(table.rows)-1)
 for source_row in table.rows[1:]:
  row=t.add_row()
  for j,(cell,sc,w) in enumerate(zip(row.cells,source_row.cells,widths)):
   cell.width=Inches(w); cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1
   p.alignment=WD_ALIGN_PARAGRAPH.CENTER if j==0 else WD_ALIGN_PARAGRAPH.LEFT
   run=p.add_run(sc.text); run.font.name='Times New Roman'; run.font.size=Pt(10)
  trpr=row._tr.get_or_add_trPr(); no=OxmlElement('w:cantSplit'); trpr.append(no)
settings=d.settings.element
upd=settings.find(qn('w:updateFields'))
if upd is None: upd=OxmlElement('w:updateFields'); settings.append(upd)
upd.set(qn('w:val'),'true')
d.save(out)
print('saved',out.resolve(),'groups',counts,'total',sum(counts))
# Verify all source rows copied without changing cell text.
check=Document(out); dest=next(x for x in check.tables if x.cell(0,0).text=='ID' and len(x.rows)>100)
i=1
for st in s.tables:
 i+=1
 for row in st.rows[1:]:
  assert [c.text for c in row.cells]==[c.text for c in dest.rows[i].cells],(i,[c.text for c in row.cells]); i+=1
print('verified',i-1,'table rows')
