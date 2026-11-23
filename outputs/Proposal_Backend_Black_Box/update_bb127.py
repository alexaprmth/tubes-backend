from pathlib import Path
from docx import Document
from docx.shared import Inches,Pt
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
root=Path(r'outputs\Proposal_Backend_Black_Box'); d=Document(root/'Proposal Backend - Hasil Bruno 127 Skenario.docx'); out=root/'Proposal Backend - Hasil BB127 Diperbaiki.docx'
expected='HTTP 200; refund APPROVED dengan jumlah positif dan rental RETURN_PENDING_REVIEW sampai pencatatan payout; tidak membuktikan transfer deposit.'
actual='HTTP 200; rental RETURN_PENDING_REVIEW; refund APPROVED; refund Rp250.000. Seluruh 2 pemeriksaan Bruno lulus. LULUS.'
def put(cell,text):
 cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; r=p.add_run(text); r.font.name='Times New Roman'; r.font.size=Pt(9)
updated=0
for t in d.tables:
 for row in t.rows:
  if len(row.cells)!=4 or row.cells[0].text.strip()!='BB-127': continue
  if row.cells[2].text.startswith('POST '): put(row.cells[3],expected)
  else: put(row.cells[2],expected); put(row.cells[3],actual)
  updated+=1
assert updated==2,updated
replace={
'Sebanyak 127 skenario dijalankan':'Sebanyak 127 skenario dijalankan menggunakan Bruno CLI 4.3.0 pada backend demo dalam memori. Hasil gabungan menunjukkan 127 skenario lulus berdasarkan pemeriksaan pada koleksi; BB-127 diuji ulang setelah ekspektasinya disesuaikan dengan aturan refund positif. Checkout alternatif BB-044 dan BB-045 dijalankan pada instance demo terpisah.',
'Dari 127 skenario yang dijalankan':'Pada pelaksanaan awal, BB-127 memperoleh HTTP 200 tetapi gagal karena skenario mengharapkan rental COMPLETED. Setelah ekspektasi disesuaikan dengan aturan refund positif, pengujian ulang menunjukkan refund APPROVED dan rental RETURN_PENDING_REVIEW; pemeriksaan BB-127 lulus.',
'BB-122 sampai BB-126 memenuhi':'BB-122 sampai BB-126 lulus pada pengujian awal. BB-127 lulus pada pengujian ulang setelah ekspektasinya disesuaikan: refund berstatus APPROVED dengan nominal positif dan rental tetap RETURN_PENDING_REVIEW sampai pencatatan payout. Persetujuan refund demo tidak membuktikan transfer dana ke rekening.',
'Berdasarkan rincian tersebut, 126 skenario':'Berdasarkan hasil gabungan pelaksanaan awal dan pengujian ulang BB-127, 127 skenario memenuhi pemeriksaan yang tertulis pada koleksi Bruno. Hasil ini berlaku pada lingkungan demo dan terbatas pada pemeriksaan yang dicantumkan dalam masing-masing request.'}
for p in d.paragraphs:
 for prefix,text in replace.items():
  if p.text.startswith(prefix): p.text=text; break
summary=next(t for t in d.tables if len(t.columns)==4 and len(t.rows)>1 and 'ID / kelompok' in t.cell(0,1).text)
put(summary.rows[4].cells[3],'6/6 lulus berdasarkan hasil awal dan pengujian ulang BB-127 dengan ekspektasi yang diperbaiki.')
put(summary.rows[5].cells[3],'127/127 lulus berdasarkan pemeriksaan Bruno; BB-127 diuji ulang setelah koreksi ekspektasi.')
anchor=next(p for p in d.paragraphs if p.style.name=='Heading 3' and p.text=='Rincian Hasil per Skenario')
p=anchor.insert_paragraph_before('Hasil pengujian ulang BB-124 sampai BB-127 dan pembayaran Sandbox yang digunakan dalam alur tersebut ditunjukkan pada gambar berikut.'); p.style='Normal'
for n,file,title in [(44,'bukti-bruno-retest-127.png','Hasil pengujian ulang BB-124 sampai BB-127'),(45,'bukti-retest-127-sandbox.png','Pembayaran Sandbox untuk pengujian ulang refund')]:
 t=d.add_table(rows=1,cols=1); t.style='Table Grid'; t.alignment=WD_TABLE_ALIGNMENT.CENTER; t.autofit=False; cell=t.cell(0,0); cell.width=Inches(5.5); p=cell.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_after=Pt(0); p.add_run().add_picture(str(root/file),width=Inches(5.25)); anchor._p.addprevious(t._tbl)
 p=anchor.insert_paragraph_before(); p.style='Caption'; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.add_run('Gambar 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); r=OxmlElement('w:r'); txt=OxmlElement('w:t'); txt.text=str(n); r.append(txt); fld.append(r); p._p.append(fld); p.add_run(' '+title)
d.save(out); print('saved',out.resolve(),'BB-127 rows',updated)
