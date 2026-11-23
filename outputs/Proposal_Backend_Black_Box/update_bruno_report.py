from docx import Document
from docx.shared import Inches,Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from pathlib import Path
import json,re
folder=Path(r'outputs\Proposal_Backend_Black_Box'); base=folder/'Proposal Backend - Hasil Black Box per Kategori.docx'; out=folder/'Proposal Backend - Hasil Bruno 127 Skenario.docx'; data=json.loads((folder/'hasil_bruno_127_terlindung.json').read_text(encoding='utf8'))['cases']; results={x['id']:x for x in data}; d=Document(base)
updated=0
start=next(p._p for p in d.paragraphs if p.text=="Hasil Pengujian Black Box Testing" and p.style.name=="Heading 2")
body=list(d.element.body); allowed=set(body[body.index(start):])
for table in d.tables:
 if table._tbl not in allowed: continue
 for row in table.rows:
  cells=row.cells
  if len(cells)!=4: continue
  id=cells[0].text.strip()
  if id not in results: continue
  x=results[id]; passed=sum(t['status']=='pass' for t in x['tests']); total=len(x['tests']); facts='; '.join(x['facts'][:3]); text='HTTP '+str(x['http'])+(('; '+facts) if facts else '')+'. '+str(passed)+'/'+str(total)+' pemeriksaan Bruno lulus. '+('LULUS' if x['passed'] else 'GAGAL')
  if id=='BB-127': text='HTTP 200; rental RETURN_PENDING_REVIEW; refund APPROVED. Pemeriksaan status COMPLETED gagal. GAGAL.'
  cell=cells[3]; cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; r=p.add_run(text); r.font.name='Times New Roman'; r.font.size=Pt(9); updated+=1
assert updated==127,updated
replace={
'Berdasarkan catatan verifikasi tanggal 23 November 2026':'Sebanyak 127 skenario dijalankan menggunakan Bruno CLI 4.3.0 pada backend demo dalam memori. Berdasarkan pemeriksaan yang terdapat pada koleksi, 126 skenario lulus dan satu skenario gagal. Checkout alternatif BB-044 dan BB-045 dijalankan pada instance demo bersih yang terpisah dari rangkaian utama.',
'Hasil tersebut menunjukkan bahwa 96 request pada kelompok awal':'Dari 127 skenario yang dijalankan, 126 memenuhi pemeriksaan Bruno dan satu tidak memenuhi hasil yang diharapkan. BB-127 memperoleh HTTP 200, tetapi status rental yang dikembalikan adalah RETURN_PENDING_REVIEW, sedangkan skenario mengharapkan COMPLETED.',
'Pengujian checkout reservasi melalui Midtrans Sandbox':'Pembayaran reservasi, denda, dan reservasi untuk alur refund disimulasikan menggunakan Midtrans Sandbox. Hasil simulator menunjukkan PAID dan sinkronisasi terkait diperiksa pada API. Persetujuan refund pada demo tidak membuktikan transfer dana ke rekening.',
'Sumber hasil: catatan status verifikasi':'Sumber hasil: laporan Bruno CLI 4.3.0 dan screenshot simulator Midtrans Sandbox, pengujian 23 November 2026.',
'Rincian berikut mencantumkan setiap skenario':'Rincian berikut mencantumkan hasil aktual setiap skenario berdasarkan laporan Bruno. Kolom hasil memuat status HTTP, beberapa nilai respons yang relevan bila tersedia, serta jumlah pemeriksaan pada koleksi yang lulus. Hasil dibatasi oleh pemeriksaan yang ditulis pada masing-masing request.',
'Ketiga pemeriksaan kesiapan diuji ulang':'Ketiga pemeriksaan kesiapan menghasilkan HTTP 200 dan seluruh pemeriksaan Bruno pada kategori ini lulus.',
'Skenario dalam kategori login termasuk':'Seluruh tujuh skenario login memenuhi pemeriksaan Bruno pada lingkungan demo.',
'Skenario dalam kategori ini termasuk dalam kelompok 96 request yang dilaporkan lulus pada rekap Bruno. Rincian':'Seluruh sepuluh skenario akses dan bagi hasil memenuhi pemeriksaan Bruno pada lingkungan demo.',
'Skenario MoU akademik termasuk':'Seluruh sembilan skenario MoU akademik memenuhi pemeriksaan Bruno pada lingkungan demo.',
'Skenario pada kategori ini termasuk':'Seluruh sebelas skenario armada dan kewajiban memenuhi pemeriksaan Bruno pada lingkungan demo.',
'BB-041 sampai BB-043 termasuk':'Kelima skenario reservasi dan Midtrans memenuhi pemeriksaan Bruno. BB-044 dan BB-045 dijalankan pada instance demo bersih sebagai alur checkout alternatif.',
'Skenario dalam kategori ini termasuk dalam kelompok 96 request yang dilaporkan lulus pada rekap Bruno. Catatan':'Seluruh empat belas skenario pelanggan dan pencarian memenuhi pemeriksaan Bruno pada lingkungan demo.',
'Skenario dalam kategori master dan administrasi termasuk':'Seluruh 21 skenario master dan administrasi memenuhi pemeriksaan Bruno pada lingkungan demo.',
'Skenario dalam kategori ini termasuk dalam kelompok 96 request yang dilaporkan lulus pada rekap Bruno. Pengujian':'Seluruh 18 skenario perawatan dan MoU memenuhi pemeriksaan Bruno pada lingkungan demo. Hasil ini tidak membuktikan penggunaan layanan eksternal secara nyata.',
'Pada pelaksanaan awal BB-103 sampai BB-119':'Seluruh 23 skenario Midtrans dan rental pada kategori ini memenuhi pemeriksaan Bruno setelah pembayaran Sandbox disimulasikan. Rangkaian BB-103 sampai BB-119 juga lulus pada pengujian ulang setelah perbaikan pembacaan ID denda.',
'BB-122 sampai BB-127 belum':'BB-122 sampai BB-126 memenuhi pemeriksaan Bruno. BB-127 mengembalikan HTTP 200 dan refund APPROVED, tetapi status rental RETURN_PENDING_REVIEW sehingga tidak sesuai dengan ekspektasi COMPLETED. Persetujuan refund demo tidak membuktikan transfer dana ke rekening.',
'Berdasarkan rincian tersebut, hasil per skenario':'Berdasarkan rincian tersebut, 126 skenario memenuhi pemeriksaan yang tertulis pada koleksi Bruno dan satu skenario gagal. BB-127 perlu ditinjau bersama aturan bisnis pencatatan pengembalian deposit sebelum ekspektasi atau implementasinya diubah.'}
for p in d.paragraphs:
 for prefix,value in replace.items():
  if p.text.startswith(prefix): p.text=value; break
# Replace old summary table rows with an accurate concise breakdown.
summary=next(t for t in d.tables if len(t.columns)==4 and len(t.rows)>1 and 'ID / kelompok' in t.cell(0,1).text)
summaryrows=[('1','BB-001–BB-043, BB-046–BB-098','Kelompok utama','96/96 lulus; 143/143 pemeriksaan Bruno lulus.'),('2','BB-044–BB-045','Checkout alternatif','2/2 lulus pada instance demo terpisah setelah pembayaran Sandbox.'),('3','BB-099–BB-121','Reservasi, rental, denda','23/23 lulus; pembayaran reservasi dan denda disimulasikan melalui Sandbox.'),('4','BB-122–BB-127','Refund tanpa denda','5 lulus; BB-127 gagal karena status rental aktual berbeda dari ekspektasi.'),('5','Cakupan hasil','Seluruh skenario koleksi','126 lulus dan 1 gagal dari 127 skenario berdasarkan pemeriksaan pada request.'),('6','Batasan lingkungan','Layanan eksternal dan transfer','Demo dalam memori dan Midtrans Sandbox; tidak membuktikan transfer refund nyata.')]
for row,vals in zip(summary.rows[1:],summaryrows):
 for i,(cell,txt) in enumerate(zip(row.cells,vals)):
  cell.text=''; p=cell.paragraphs[0]; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1; r=p.add_run(txt); r.font.name='Times New Roman'; r.font.size=Pt(10)
# Insert screenshots as evidence before the detailed per-case results.
anchor=next(p for p in d.paragraphs if p.style.name=='Heading 3' and p.text=='Rincian Hasil per Skenario')
images=[('bukti-bruno-96.png','Ringkasan pengujian 96 request Bruno'),('bukti-sandbox-reservasi.png','Pembayaran reservasi melalui simulator Sandbox'),('bukti-sandbox-denda.png','Pembayaran denda melalui simulator Sandbox'),('bukti-sandbox-refund.png','Pembayaran reservasi untuk pengujian refund'),('bukti-sandbox-alternatif.png','Pembayaran checkout alternatif Sandbox')]
for n,(file,title) in enumerate(images,39):
 if not (folder/file).exists(): continue
 p=anchor.insert_paragraph_before('Bukti '+title.lower()+' ditunjukkan pada gambar berikut.'); p.style='Normal'
 t=d.add_table(rows=1,cols=1); t.style='Table Grid'; t.autofit=False; t.alignment=WD_TABLE_ALIGNMENT.CENTER; cell=t.cell(0,0); cell.width=Inches(5.5); pp=cell.paragraphs[0]; pp.alignment=WD_ALIGN_PARAGRAPH.CENTER; pp.paragraph_format.first_line_indent=Pt(0); pp.paragraph_format.space_after=Pt(0); pp.add_run().add_picture(str(folder/file),width=Inches(5.25)); anchor._p.addprevious(t._tbl)
 p=anchor.insert_paragraph_before(); p.style='Caption'; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.add_run('Gambar 4. '); fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),' SEQ Gambar_4. \\* ARABIC '); rr=OxmlElement('w:r'); tt=OxmlElement('w:t'); tt.text=str(n); rr.append(tt); fld.append(rr); p._p.append(fld); p.add_run(' '+title)
d.save(out); print('saved',out.resolve(),'updated',updated,'evidence',sum((folder/f).exists() for f,_ in images))
