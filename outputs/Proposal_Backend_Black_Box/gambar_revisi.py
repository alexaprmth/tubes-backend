from docx import Document
from docx.shared import Inches,Pt
from docx.enum.table import WD_TABLE_ALIGNMENT,WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from PIL import Image
from pathlib import Path
base=Path(r'outputs\Proposal_Backend_Black_Box\Proposal Backend - Bab IV Hasil.docx'); out=base.with_name('Proposal Backend - Bab IV Gambar Revisi.docx'); imgs=base.parent/'screenshots_full'
files=['00-masuk.png','00-daftar.png','00-pemulihan.png','01-pencarian.png','02-hasil.png','03-konfirmasi.png','04-reservasi.png','05-detail.png','06-rental.png','07-pelacakan.png','08-transaksi.png','09-pembayaran.png','10-profil.png']
d=Document(base); chapter=next(p for p in d.paragraphs if p.style.name=='Heading 1' and p.text=='\nHASIL'); collecting=False; found=[]
for el in list(d.element.body):
 if el is chapter._p: collecting=True
 if collecting and el.tag==qn('w:p'):
  if el.xpath('.//w:drawing'): found.append(el)
assert len(found)==13,len(found)
for original,name in zip(found,files):
 table=d.add_table(rows=1,cols=1); table.style='Table Grid'; table.alignment=WD_TABLE_ALIGNMENT.CENTER; table.autofit=False; table.columns[0].width=Inches(5.5)
 cell=table.cell(0,0); cell.width=Inches(5.5); cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
 p=cell.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.paragraph_format.first_line_indent=Pt(0); p.paragraph_format.space_before=Pt(0); p.paragraph_format.space_after=Pt(0); p.paragraph_format.line_spacing=1
 w,h=Image.open(imgs/name).size; width=min(5.25,5.5*w/h); p.add_run().add_picture(str(imgs/name),width=Inches(width))
 trpr=table.rows[0]._tr.get_or_add_trPr(); ns=OxmlElement('w:cantSplit'); trpr.append(ns)
 original.addprevious(table._tbl); original.getparent().remove(original)
for p in d.paragraphs:
 if 'Pada saat tangkapan layar diambil, latar peta masih dalam proses pemuatan.' in p.text:
  p.text=p.text.replace(' Pada saat tangkapan layar diambil, latar peta masih dalam proses pemuatan.','')
d.save(out)
check=Document(out); hit=False; ts=[]
for el in check.element.body:
 if el is next(p for p in check.paragraphs if p.style.name=='Heading 1' and p.text=='\nHASIL')._p: hit=True
 if hit and el.tag==qn('w:tbl'): ts.append(el)
print('saved',out.resolve(),'chapter tables:',len(ts),'each 1x1:',all(len(x.tr_lst)==1 and len(x.tr_lst[0].tc_lst)==1 for x in ts),'images:',sum(len(x.xpath('.//w:drawing')) for x in ts))
