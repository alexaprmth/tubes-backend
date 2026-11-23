from docx import Document
from docx.shared import Inches,Pt
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pathlib import Path
from itertools import groupby
import json
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Bab IV Hasil Black Box.docx'); out=base.with_name('Proposal Backend - Rincian 127 Skenario Black Box.docx'); data=json.loads(Path(r'outputs\TransRent_Black_Box_Testing\TransRent_Bruno_Terbaru\cases.json').read_text(encoding='utf8')); d=Document(base); bib=next(p for p in d.paragraphs if p.text=='DAFTAR PUSTAKA')
def paragraph(text,style='Normal'):
 p=bib.insert_paragraph_before(text); p.style=style; return p
paragraph('Rincian Hasil per Skenario','Heading 3')
paragraph('Rincian berikut mencantumkan setiap skenario pada koleksi Bruno. Status lulus berdasarkan rekap menunjukkan bahwa skenario termasuk dalam kelompok 96 request yang dilaporkan lulus pada catatan verifikasi 23 November 2026; respons aktual masing-masing request tidak tersedia pada catatan tersebut. Tiga skenario kesiapan pertama diperiksa kembali pada backend demo, sedangkan kasus tanpa bukti individual lengkap dinyatakan belum terverifikasi.')
widths=[.52,1.35,1.63,2.0]
def setrow(row,values,head=False):
 for i,(cell,txt,w) in enumerate(zip(row.cells,values,widths)):
  cell.width=Inches(w); cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER; cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; p.alignment=WD_ALIGN_PARAGRAPH.CENTER if head else WD_ALIGN_PARAGRAPH.LEFT; run=p.add_run(txt); run.font.name='Times New Roman'; run.font.size=Pt(9); run.bold=head
for index,(group,iterable) in enumerate(groupby(data,key=lambda x:x['group']),2):
 cases=list(iterable); name=group[3:]
 cap=bib.insert_paragraph_before(); cap.style='Caption'; cap.alignment=WD_ALIGN_PARAGRAPH.CENTER; cap.add_run('Tabel 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Tabel_4. \\* ARABIC '); r=OxmlElement('w:r'); t=OxmlElement('w:t'); t.text=str(index); r.append(t); fld.append(r); cap._p.append(fld); cap.add_run(' Hasil Pengujian '+name)
 table=d.add_table(rows=1,cols=4); table.style='Table Grid'; table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False
 for col,w in zip(table._tbl.tblGrid.gridCol_lst,widths): col.set(qn('w:w'),str(round(w*1440)))
 setrow(table.rows[0],('ID','Skenario','Hasil yang diharapkan','Hasil aktual dan status'),True); trpr=table.rows[0]._tr.get_or_add_trPr(); e=OxmlElement('w:tblHeader'); e.set(qn('w:val'),'true'); trpr.append(e)
 for case in cases:
  n=int(case['id'][3:])
  if n==1: actual='HTTP 200; ok true; persistenceMode demo-in-memory. Lulus (uji ulang).'
  elif n==2: actual='HTTP 200; ok true. Lulus (uji ulang).'
  elif n==3: actual='HTTP 200; objek paths tersedia. Lulus (uji ulang).'
  elif 4<=n<=43 or 46<=n<=98: actual='Lulus menurut rekap 96/96. Respons individual tidak tersedia.'
  elif 103<=n<=119: actual='Belum terverifikasi per kasus. Rekap awal kelompok: 14 lulus, 3 gagal; identitas kasus gagal tidak tersedia.'
  else: actual='Belum terverifikasi per kasus dari bukti yang tersedia.'
  setrow(table.add_row(),(case['id'],case['scenario'],case['expected'],actual))
 bib._p.addprevious(table._tbl)
paragraph('Berdasarkan rincian tersebut, hasil per skenario belum seluruhnya dapat disimpulkan. Pengujian lanjutan perlu menyimpan respons aktual dan bukti untuk setiap request, termasuk pengujian ulang rangkaian setelah perbaikan BB-115 dan proses yang bergantung pada Midtrans Sandbox.')
d.save(out); print('saved',out.resolve(),'scenarios',len(data),'groups',len(list(groupby(data,key=lambda x:x['group']))))
