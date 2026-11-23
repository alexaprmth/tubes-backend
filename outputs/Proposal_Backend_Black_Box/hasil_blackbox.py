from docx import Document
from docx.shared import Inches,Pt
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Bab IV Form dan Popup.docx'); out=base.with_name('Proposal Backend - Bab IV Hasil Black Box.docx'); d=Document(base)
bib=next(p for p in d.paragraphs if p.text=='DAFTAR PUSTAKA')
def add(text,style='Normal'):
 p=bib.insert_paragraph_before(text); p.style=style; return p
add('Hasil Pengujian Black Box Testing','Heading 2')
add('Pengujian Black Box Testing dilakukan untuk memeriksa respons fungsional API TransRent dengan membandingkan hasil yang diperoleh dan hasil yang diharapkan pada skenario pengujian. Pengujian menggunakan Bruno 4.3.0 dan backend demo dengan data yang disimpan dalam memori. Data demo terpisah dari database Supabase dan akan hilang ketika server demo dihentikan.')
add('Berdasarkan catatan verifikasi tanggal 23 November 2026, terdapat 127 skenario pada koleksi Bruno. Tidak semua skenario telah diverifikasi secara menyeluruh. Tabel 4. 1 menyajikan hasil yang tercatat berdasarkan kelompok pelaksanaan, sedangkan skenario yang belum memiliki bukti pelaksanaan lengkap tidak dinyatakan lulus.')
p=bib.insert_paragraph_before(); p.style='Caption'; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.add_run('Tabel 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Tabel_4. \\* ARABIC '); r=OxmlElement('w:r'); t=OxmlElement('w:t'); t.text='1'; r.append(t); fld.append(r); p._p.append(fld); p.add_run(' Hasil Pengujian Black Box Testing')
rows=[('1','BB-001–BB-043 dan BB-046–BB-098','Kesiapan, login, hak akses, MoU, armada, reservasi, pelanggan, administrasi, dan perawatan','96 dari 96 request dinyatakan lulus pada pelaksanaan berurutan menggunakan Bruno dan backend demo.'),('2','Checkout reservasi Midtrans Sandbox','Pembayaran reservasi dengan simulator QRIS','Diuji terpisah. Simulator menunjukkan PAID; setelah sinkronisasi, order berstatus PAID dan reservasi berstatus CONFIRMED.'),('3','BB-103–BB-119','Rangkaian rental, denda, dan sengketa','Pelaksanaan awal: 14 lulus dan 3 gagal. ID denda tidak terbaca dengan benar; BB-115 diperbaiki, tetapi rangkaian setelah perbaikan belum diuji ulang di Bruno.'),('4','Pengujian API sengketa secara terpisah','Pengajuan sengketa, pembatasan akses pelanggan, dan penyesuaian','Tiga tindakan dilaporkan berhasil pada data demo, masing-masing dengan respons HTTP 201, 403, dan 200. Hasil ini tidak menggantikan pengujian ulang rangkaian Bruno.'),('5','BB-044–BB-045; BB-120–BB-127','Alternatif checkout awal, pembayaran denda, dan alur refund','Belum diverifikasi secara menyeluruh; belum dapat dinyatakan lulus.'),('6','Layanan eksternal dan integrasi nyata','Supabase, penyimpanan eksternal, undangan email nyata, dan transfer refund','Tidak dibuktikan oleh pengujian demo ini.')]
table=d.add_table(rows=1,cols=4); table.style='Table Grid'; table.autofit=False; table.alignment=WD_TABLE_ALIGNMENT.CENTER; widths=[0.38,1.25,1.42,2.45]
for col,w in zip(table._tbl.tblGrid.gridCol_lst,widths): col.set(qn('w:w'),str(round(w*1440)))
def formatrow(row,values,bold=False):
 for idx,(cell,txt,w) in enumerate(zip(row.cells,values,widths)):
  cell.width=Inches(w); cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER; cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; p.alignment=WD_ALIGN_PARAGRAPH.CENTER if bold or idx==0 else WD_ALIGN_PARAGRAPH.LEFT; run=p.add_run(txt); run.font.name='Times New Roman'; run.font.size=Pt(10); run.bold=bold
formatrow(table.rows[0],('No.','ID / kelompok','Fungsi yang diuji','Hasil pengujian yang tercatat'),True)
trpr=table.rows[0]._tr.get_or_add_trPr(); repeat=OxmlElement('w:tblHeader'); repeat.set(qn('w:val'),'true'); trpr.append(repeat)
for values in rows: formatrow(table.add_row(),values)
bib._p.addprevious(table._tbl)
add('Hasil tersebut menunjukkan bahwa 96 request pada kelompok awal telah memenuhi pemeriksaan yang dijalankan pada backend demo. Pada rangkaian lanjutan, tiga kegagalan awal berkaitan dengan pengambilan ID denda. Perbaikan pada BB-115 belum dapat disimpulkan berhasil untuk keseluruhan rangkaian karena pelaksanaan Bruno setelah perbaikan belum dilakukan ulang.')
add('Pengujian checkout reservasi melalui Midtrans Sandbox menunjukkan perubahan status pembayaran dan reservasi pada lingkungan uji. Hasil tersebut tidak membuktikan transaksi produksi maupun transfer pengembalian dana. Skenario yang belum diverifikasi dan integrasi eksternal perlu diuji kembali, lalu hasil aktual serta status setiap kasus dicatat sebelum kesimpulan pengujian secara keseluruhan dibuat.')
add('Sumber hasil: catatan status verifikasi dalam Panduan Bruno TransRent, 23 November 2026.')
settings=d.settings.element; el=settings.find(qn('w:updateFields'))
if el is None: el=OxmlElement('w:updateFields'); settings.append(el)
el.set(qn('w:val'),'true'); d.save(out)
check=Document(out); print('saved',out.resolve(),'heading',sum(p.text=='Hasil Pengujian Black Box Testing' and p.style.name=='Heading 2' for p in check.paragraphs),'results rows',len(rows))
