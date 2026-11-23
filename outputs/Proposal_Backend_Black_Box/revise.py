from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from copy import deepcopy
from pathlib import Path
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Skenario Black Box.docx')
out=base.with_name('Proposal Backend - Skenario Black Box Revisi.docx')
src=Document(r'C:\Kuliah\SEMESTER 7\Pemrograman Backend\transrent-system\outputs\TransRent_Black_Box_Testing\TransRent_Bruno_Terbaru\TransRent_Skenario_Black_Box_Bruno.docx')
d=Document(base)
t=next(x for x in d.tables if len(x.rows)>100 and x.cell(0,0).text=='ID')
caption=next(p for p in d.paragraphs if p.style.name=='Caption' and 'Skenario Pengujian Black Box' in p.text)
intro=next(p for p in d.paragraphs if p.text.startswith('Pengujian Black Box membandingkan masukan'))
intro.text='Pengujian Black Box membandingkan masukan dan keluaran sistem dengan persyaratan tanpa melihat struktur internal kode. Setiap skenario memuat ID pengujian, skenario, data uji, dan hasil yang diharapkan. Hasil aktual dan status pengujian dicatat pada saat pelaksanaan. Skenario pengujian dikelompokkan berdasarkan fungsi yang diuji dan disajikan pada tabel berikut.'
notes=[
'Pengujian kesiapan dilakukan untuk memastikan layanan backend dapat diakses, basis data siap digunakan, dan kontrak API tersedia. Hasil pemeriksaan ini menjadi dasar sebelum pengujian fungsi lainnya dilakukan.',
'Pengujian login dilakukan menggunakan akun dengan peran yang berbeda. Skenario ini memeriksa respons sistem terhadap data masuk yang diberikan dan kesesuaian peran yang diterima setelah autentikasi.',
'Pengujian akses dan bagi hasil dilakukan untuk memeriksa batas kewenangan setiap peran dalam mengakses fungsi sistem. Skenario ini juga mencakup pemeriksaan informasi bagi hasil sesuai dengan data uji yang tersedia.',
'Pengujian MoU akademik dilakukan untuk memeriksa proses permintaan dan persetujuan kerja sama pada lingkungan pengujian. Skenario mencakup pemeriksaan ketentuan, kelengkapan data, serta respons sistem terhadap persetujuan yang diberikan.',
'Pengujian armada dan kewajiban dilakukan untuk memeriksa pengelolaan data kendaraan dan kewajiban yang berkaitan dengan operasional rental. Skenario mencakup masukan yang valid maupun tidak valid serta hasil yang diharapkan dari setiap proses.',
'Pengujian reservasi dan Midtrans dilakukan untuk memeriksa validasi akses, periode penyewaan, pembuatan reservasi, dan alternatif checkout. Proses pembayaran menggunakan lingkungan Sandbox dengan data uji yang telah disiapkan.',
'Pengujian pelanggan dan pencarian dilakukan untuk memeriksa registrasi, pengelolaan data pelanggan, serta pencarian kendaraan. Skenario mencakup data yang valid dan kondisi yang perlu ditolak oleh sistem.',
'Pengujian master dan administrasi dilakukan untuk memeriksa pengelolaan data yang digunakan dalam operasional sistem. Skenario juga memeriksa validasi masukan dan pembatasan akses sesuai peran pengguna.',
'Pengujian perawatan dan MoU dilakukan untuk memeriksa proses pengelolaan perawatan kendaraan dan kerja sama. Setiap skenario membandingkan respons sistem dengan hasil yang diharapkan berdasarkan peran dan data yang diberikan.',
'Pengujian Midtrans dan rental manual dilakukan untuk memeriksa proses pembayaran Sandbox dan tahapan operasional penyewaan. Skenario disusun berdasarkan urutan proses, mulai dari reservasi hingga proses lanjutan yang berkaitan dengan rental dan denda.',
'Pengujian refund tanpa denda manual dilakukan untuk memeriksa proses pengembalian deposit pada alur penyewaan tanpa denda. Skenario menggunakan reservasi dan pembayaran Sandbox yang disiapkan khusus untuk pengujian.'
]
# Clone table structure and copied rows, maintaining the source values and formatting.
template=deepcopy(t._tbl); original_rows=list(t._tbl.tr_lst); header=deepcopy(original_rows[0]); cursor=caption._p.getprevious(); parent=t._tbl.getparent(); parent.remove(caption._p); parent.remove(t._tbl)
row_i=1
for index,(st,note) in enumerate(zip(src.tables,notes)):
 name=Paragraph(st._tbl.getprevious(),src).text
 hp=OxmlElement('w:p'); cursor.addnext(hp); h=Paragraph(hp,d); h.style=d.styles['Heading 4']; h.add_run('Pengujian '+name); cursor=hp
 pp=OxmlElement('w:p'); cursor.addnext(pp); para=Paragraph(pp,d); para.style=d.styles['Normal']; para.add_run(note); cursor=pp
 cp=deepcopy(caption._p)
 for e in list(cp):
  if e.tag in (qn('w:bookmarkStart'),qn('w:bookmarkEnd')): cp.remove(e)
 fld=cp.find(qn('w:fldSimple')); fld.find('.//'+qn('w:t')).text=str(28+index)
 texts=cp.findall('./'+qn('w:r'))
 # Preserve field and replace caption title after it.
 after=False
 for e in list(cp):
  if e is fld: after=True; continue
  if after and e.tag==qn('w:r'): cp.remove(e)
 rr=OxmlElement('w:r'); txt=OxmlElement('w:t'); txt.set('{http://www.w3.org/XML/1998/namespace}space','preserve'); txt.text=' Skenario Pengujian '+name; rr.append(txt); cp.append(rr)
 cursor.addnext(cp); cursor=cp
 nt=deepcopy(template)
 for row in list(nt.tr_lst): nt.remove(row)
 nt.append(deepcopy(header)); row_i+=1
 for _ in st.rows[1:]: nt.append(deepcopy(original_rows[row_i])); row_i+=1
 cursor.addnext(nt); cursor=nt
assert row_i==len(original_rows)
d.save(out)
check=Document(out); start=next(i for i,p in enumerate(check.paragraphs) if p.text=='Perancangan Skenario Pengujian Black Box')
headings=[p.text for p in check.paragraphs[start:] if p.style.name=='Heading 4']
tables=[x for x in check.tables if x.cell(0,0).text=='ID' and len(x.rows)>1]
assert len(headings)==11 and len(tables)==11
for source,dest in zip(src.tables,tables):
 assert len(source.rows)==len(dest.rows)
 for a,b in zip(source.rows[1:],dest.rows[1:]): assert [c.text for c in a.cells]==[c.text for c in b.cells]
print('Output:',out.resolve(),'headings:',len(headings),'scenarios:',sum(len(x.rows)-1 for x in tables))
