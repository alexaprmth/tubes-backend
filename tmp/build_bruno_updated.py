import json, re, zipfile
from pathlib import Path
from docx import Document
from docx.shared import Cm, Pt
from docx.enum.section import WD_ORIENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

root=Path(__file__).resolve().parents[1]
out=root/'outputs/TransRent_Black_Box_Testing/TransRent_Bruno_Terbaru'
out.mkdir(parents=True,exist_ok=True)
collection=out/'Collection_TransRent'
(collection/'environments').mkdir(parents=True,exist_ok=True)
(collection/'bruno.json').write_text(json.dumps({'version':'1','name':'TransRent Black Box','type':'collection'},indent=2),encoding='utf8')
(collection/'environments'/'Demo.bru').write_text('vars {\n  baseUrl: http://127.0.0.1:4199/api\n  customerToken: \n  staffToken: \n  adminToken: \n  centralToken: \n  agreementId: \n  termsVersion: \n  termsHash: \n  receiptId: \n  vehicleId: \n  obligationId: \n  maintenanceId: \n  reservationId: \n  orderId: \n  redirectUrl: \n  startDate: \n  endDate: \n}\n',encoding='utf8')
cases=[]
def add(group,id,scenario,method,path,role,status,body=None,check='',save='',data=None,expected=None):
 cases.append(dict(group=group,id=id,scenario=scenario,method=method,path=path,role=role,status=status,body=body,check=check,save=save,data=data or f'{method} {path}; '+(role or 'tanpa token'),expected=expected or f'HTTP {status}'+(f'; {check}' if check else '')))
add('01 Kesiapan','BB-001','Memeriksa backend','GET','/health',None,200,check='ok true dan persistenceMode demo-in-memory')
add('01 Kesiapan','BB-002','Memeriksa kesiapan database','GET','/health/deep',None,200,check='ok true pada demo terisolasi')
add('01 Kesiapan','BB-003','Membaca kontrak API','GET','/openapi.json',None,200,check='paths tersedia')
for n,role,email,expectedrole in [(4,'customer','customer@transrent.demo','CUSTOMER'),(5,'staff','staff@balimove.demo','STAFF'),(6,'admin','admin@balimove.demo','RENTAL_ADMIN'),(7,'central','central@transrent.demo','CENTRAL_ADMIN')]:
 add('02 Login',f'BB-{n:03}',f'Login {expectedrole}','POST','/auth/demo-login',None,200,{'email':email,'password':'demo123'},f'role {expectedrole}',f'{role}Token=accessToken')
add('02 Login','BB-008','Menolak kata sandi salah','POST','/auth/demo-login',None,401,{'email':'customer@transrent.demo','password':'salah'})
add('02 Login','BB-009','Profil tanpa autentikasi','GET','/auth/me',None,401)
add('02 Login','BB-010','Profil customer','GET','/auth/me','customer',200,check='role CUSTOMER')
add('03 Akses dan Bagi Hasil','BB-011','Customer tidak mengakses master','GET','/admin/master','customer',403)
add('03 Akses dan Bagi Hasil','BB-012','Staff tidak mengakses armada admin','GET','/admin/fleet','staff',403)
add('03 Akses dan Bagi Hasil','BB-013','Admin pusat tidak mengakses reservasi','GET','/reservations','central',403)
add('03 Akses dan Bagi Hasil','BB-014','Admin rental melihat armada perusahaan','GET','/admin/fleet','admin',200,check='fleet hanya company-balimove')
add('03 Akses dan Bagi Hasil','BB-015','Admin rental melihat jumlah pesanan','GET','/rental/order-count','admin',200,check='count berupa angka')
add('03 Akses dan Bagi Hasil','BB-016','Staff tidak melihat jumlah pesanan','GET','/rental/order-count','staff',403)
add('03 Akses dan Bagi Hasil','BB-017','Admin rental melihat bagi hasil','GET','/rental/revenue-share','admin',200,check='entries berupa array')
add('03 Akses dan Bagi Hasil','BB-018','Customer tidak melihat bagi hasil','GET','/rental/revenue-share','customer',403)
add('03 Akses dan Bagi Hasil','BB-019','Admin pusat melihat total bagi hasil','GET','/admin/revenue-share/summary','central',200,check='summary hanya platformAmount berupa angka')
add('03 Akses dan Bagi Hasil','BB-020','Admin rental tidak melihat total pusat','GET','/admin/revenue-share/summary','admin',403)
add('04 MoU Akademik','BB-021','Membuat permintaan MoU uji','POST','/admin/companies/company-balimove/agreements','central',201,{'notes':'Pengujian akademik terisolasi'},'agreement tersedia','agreementId=agreement.id')
add('04 MoU Akademik','BB-022','Membaca ketentuan MoU','GET','/mou/online-terms','admin',200,check='version dan termsHash tersedia',save='termsVersion=version;termsHash=termsHash')
mou={'termsVersion':'{{termsVersion}}','termsHash':'{{termsHash}}','consents':{'terms':True,'authority':True,'privacy':True,'simulation':True},'includeSimulatedMeterai':True,'expiresAt':'2099-01-01'}
bad={**mou,'consents':{'terms':False,'authority':True,'privacy':True,'simulation':True}}
add('04 MoU Akademik','BB-023','Menolak persetujuan tidak lengkap','POST','/rental/gps-agreements/{{agreementId}}/online-simulation','admin',400,bad)
add('04 MoU Akademik','BB-024','Membuat draf MoU akademik','POST','/rental/gps-agreements/{{agreementId}}/online-simulation','admin',201,mou,'mode ACADEMIC_SIMULATION','receiptId=simulation.receiptId')
add('04 MoU Akademik','BB-025','Menolak persetujuan pusat sebelum pengajuan','POST','/admin/gps-agreements/{{agreementId}}/academic-approve','central',409,{'receiptId':'{{receiptId}}'})
add('04 MoU Akademik','BB-026','Mengajukan draf untuk review','POST','/rental/gps-agreements/{{agreementId}}/academic-submit','admin',200,{'receiptId':'{{receiptId}}'},'review SUBMITTED')
add('04 MoU Akademik','BB-027','Admin rental tidak dapat menyetujui review','POST','/admin/gps-agreements/{{agreementId}}/academic-approve','admin',403,{'receiptId':'{{receiptId}}'})
add('04 MoU Akademik','BB-028','Admin pusat menyetujui review akademik','POST','/admin/gps-agreements/{{agreementId}}/academic-approve','central',200,{'receiptId':'{{receiptId}}'},'review APPROVED')
add('04 MoU Akademik','BB-029','Memastikan MoU resmi tetap menunggu','GET','/rental/gps-agreements','admin',200,check='agreementId PENDING dan gpsTrackingAllowed false')
payload={'name':'Mobil Uji Bruno','plateNumber':'BRUNO 888','type':'CAR','branchId':'branch-kuta','gpsDeviceId':'','transmission':'Automatic','seats':4,'year':2024,'pricePerDay':100000,'deposit':200000,'status':'AVAILABLE'}
add('05 Armada dan Kewajiban','BB-030','Membuat kendaraan uji','POST','/admin/master/vehicles','admin',201,payload,'record tersedia','vehicleId=record.id')
add('05 Armada dan Kewajiban','BB-031','Menolak foto tidak valid','PUT','/admin/vehicles/{{vehicleId}}/photo','admin',400,{'image':'data:image/png;base64,YQ=='})
add('05 Armada dan Kewajiban','BB-032','Menolak akses foto lintas perusahaan','PUT','/admin/vehicles/veh-nmax/photo','admin',403,{'image':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='})
ob={'vehicleId':'{{vehicleId}}','category':'TAX','title':'Pajak uji','dueDate':'2099-01-15','amount':150000,'notes':''}
add('05 Armada dan Kewajiban','BB-033','Menolak tanggal kewajiban tidak valid','POST','/vehicle-obligations','admin',400,{**ob,'dueDate':'2099-02-31'})
add('05 Armada dan Kewajiban','BB-034','Mencatat kewajiban kendaraan','POST','/vehicle-obligations','admin',201,ob,'obligation PENDING','obligationId=obligation.id')
add('05 Armada dan Kewajiban','BB-035','Menyelesaikan kewajiban','PATCH','/vehicle-obligations/{{obligationId}}','admin',200,{'status':'PAID','paidDate':'2026-01-01'},'obligation PAID')
add('05 Armada dan Kewajiban','BB-036','Menolak pembayaran kewajiban ulang','PATCH','/vehicle-obligations/{{obligationId}}','admin',409,{'status':'PAID','paidDate':'2026-01-01'})
add('05 Armada dan Kewajiban','BB-037','Menjadwalkan perawatan','POST','/maintenance','admin',201,{'vehicleId':'{{vehicleId}}','title':'Servis uji','type':'SERVICE','scheduledAt':'2099-06-20T01:00:00.000Z'},'maintenance tersedia','maintenanceId=maintenance.id')
add('05 Armada dan Kewajiban','BB-038','Menolak pengarsipan saat perawatan terjadwal','DELETE','/admin/vehicles/{{vehicleId}}','admin',409)
add('05 Armada dan Kewajiban','BB-039','Membatalkan jadwal perawatan','POST','/maintenance/{{maintenanceId}}/cancel','admin',200,{})
add('05 Armada dan Kewajiban','BB-040','Mengarsipkan kendaraan uji','DELETE','/admin/vehicles/{{vehicleId}}','admin',200,check='record INACTIVE')
add('06 Reservasi dan Midtrans','BB-041','Menolak reservasi oleh staff','POST','/reservations','staff',403,{})
add('06 Reservasi dan Midtrans','BB-042','Menolak periode reservasi lampau','POST','/reservations','customer',400,{'vehicleId':'veh-avanza','startDate':'2020-01-01','endDate':'2020-01-04'})
add('06 Reservasi dan Midtrans','BB-043','Membuat reservasi uji','POST','/reservations','customer',201,{'vehicleId':'veh-avanza','startDate':'{{startDate}}','endDate':'{{endDate}}'},'reservation PENDING_PAYMENT','reservationId=reservation.id',data='Tanggal diisi otomatis saat login customer; vehicle veh-avanza; demo baru.')
add('06 Reservasi dan Midtrans','BB-044','Membuat checkout Midtrans Sandbox','POST','/reservations/{{reservationId}}/checkout','customer',200,{},'checkout redirectUrl tersedia','orderId=order.id;redirectUrl=checkout.redirectUrl',expected='HTTP 200, order dan checkout.redirectUrl tersedia. Hentikan di sini dan bayar di browser Sandbox.')
add('06 Reservasi dan Midtrans','BB-045','Sinkronisasi setelah pembayaran Sandbox','POST','/payment-orders/{{orderId}}/sync','customer',200,{},expected='HTTP 200; periksa order PAID setelah transaksi Sandbox berhasil; status belum dibayar tidak dianggap lulus.')
exec((root/'tmp/bruno_extra_cases.py').read_text(encoding='utf8'))

checks={
'ok true dan persistenceMode demo-in-memory':"expect(res.body.ok).to.equal(true); expect(res.body.persistenceMode).to.equal('demo-in-memory');",
'ok true pada demo terisolasi':"expect(res.body.ok).to.equal(true);",'paths tersedia':"expect(res.body.paths).to.be.an('object');",
'fleet hanya company-balimove':"expect(res.body.fleet.every(x => x.companyId === 'company-balimove')).to.equal(true);",
'count berupa angka':"expect(res.body.count).to.be.a('number');",'entries berupa array':"expect(res.body.entries).to.be.an('array');",
'summary hanya platformAmount berupa angka':"expect(Object.keys(res.body.summary)).to.deep.equal(['platformAmount']); expect(res.body.summary.platformAmount).to.be.a('number');",
'agreement tersedia':"expect(res.body.agreement.id).to.be.a('string');",'version dan termsHash tersedia':"expect(res.body.version).to.be.a('string'); expect(res.body.termsHash).to.be.a('string');",
'mode ACADEMIC_SIMULATION':"expect(res.body.simulation.mode).to.equal('ACADEMIC_SIMULATION');",'review SUBMITTED':"expect(res.body.review.status).to.equal('SUBMITTED');",'review APPROVED':"expect(res.body.review.status).to.equal('APPROVED');",
'agreementId PENDING dan gpsTrackingAllowed false':"const a = res.body.agreements.find(x => x.id === bru.getVar('agreementId')); expect(a.status).to.equal('PENDING'); expect(a.gpsTrackingAllowed).to.equal(false);",
'record tersedia':"expect(res.body.record.id).to.be.a('string');",'obligation PENDING':"expect(res.body.obligation.status).to.equal('PENDING');",'obligation PAID':"expect(res.body.obligation.status).to.equal('PAID');",'maintenance tersedia':"expect(res.body.maintenance.id).to.be.a('string');",'record INACTIVE':"expect(res.body.record.status).to.equal('INACTIVE');",'reservation PENDING_PAYMENT':"expect(res.body.reservation.status).to.equal('PENDING_PAYMENT');",'checkout redirectUrl tersedia':"expect(res.body.checkout.redirectUrl).to.be.a('string');"}
for role in ['CUSTOMER','STAFF','RENTAL_ADMIN','CENTRAL_ADMIN']: checks['role '+role]=f"expect(res.body.user.role).to.equal('{role}');"
checks.update(checks_extra)
for c in cases:
 folder=collection/c['group'];folder.mkdir(exist_ok=True)
 content=f"meta {{\n  name: {c['id']} {c['scenario']}\n  type: http\n  seq: {int(c['id'][3:])}\n}}\n\n{c['method'].lower()} {{\n  url: {{{{baseUrl}}}}{c['path']}\n  body: {'json' if c['body'] is not None else 'none'}\n  auth: none\n}}\n"
 if c['role']: content+=f"\nheaders {{\n  Authorization: Bearer {{{{{c['role']}Token}}}}\n}}\n"
 if c['id'] in ('BB-109','BB-110'): content+='\nheaders {\n  X-GPS-Token: synthetic-gps-test-token-at-least-32-characters\n}\n'
 if c['body'] is not None: content+='\nbody:json {\n'+''.join('  '+l+'\n' for l in json.dumps(c['body'],ensure_ascii=False,indent=2).splitlines())+'}\n'
 script=''
 if c['save']:
  for pair in c['save'].split(';'):
   k,v=pair.split('=');script+=f"  if (res.status === {c['status']}) bru.setVar('{k}', res.body.{v});\n"
 if c['id']=='BB-004': script+="  const d = new Date(); const local = new Date(d.toLocaleString('en-US', {timeZone:'Asia/Makassar'})); const fmt = x => [x.getFullYear(), String(x.getMonth()+1).padStart(2,'0'), String(x.getDate()).padStart(2,'0')].join('-'); bru.setVar('startDate',fmt(local)); local.setDate(local.getDate()+3); bru.setVar('endDate',fmt(local));\n"
 if c['id']=='BB-115': script+="  if (res.status === 200) { const r = res.body.rentals.find(x => x.id === bru.getVar('rentalId')); if (r && r.fine) bru.setVar('fineId', r.fine.id); }\n"
 if script: content+='\nscript:post-response {\n'+script+'}\n'
 js=checks.get(c['check'],'')
 if c['id'] in ('BB-045','BB-102'):js="expect(res.body.order.status).to.equal('PAID');"
 content+=f"\ntests {{\n  test('HTTP {c['status']}', function() {{ expect(res.status).to.equal({c['status']}); }});\n"
 if js:content+=f"  test('Perilaku {c['id']}', function() {{ {js} }});\n"
 content+='}\n'
 (folder/(c['id']+'.bru')).write_text(content,encoding='utf8')

doc=Document(); sec=doc.sections[0];sec.orientation=WD_ORIENT.LANDSCAPE;sec.page_width,sec.page_height=sec.page_height,sec.page_width;sec.left_margin=sec.right_margin=Cm(1.6)
doc.add_heading('Skenario Pengujian Black Box TransRent',0)
doc.add_paragraph('Skenario berikut menggunakan data demo terisolasi. Jalankan sesuai urutan dan ikuti jeda pembayaran Sandbox pada panduan. BB-044 dan BB-045 merupakan alternatif checkout awal; untuk rangkaian lengkap lewati keduanya, jalankan BB-046 sampai BB-100, selesaikan pembayaran di browser, lalu lanjutkan BB-101 sampai BB-119 dan bayar denda sebelum BB-120. Hasil yang diharapkan bukan hasil pelaksanaan.')
for group in dict.fromkeys(x['group'] for x in cases):
 doc.add_heading(group[3:],level=1);table=doc.add_table(rows=1,cols=4);table.style='Table Grid';table.autofit=False
 for cell,w in zip(table.rows[0].cells,[2.1,5.5,9.5,8.5]):cell.width=Cm(w)
 for cell,value in zip(table.rows[0].cells,['ID test','Skenario','Data uji','Hasil yang diharapkan']):cell.text=value
 trPr=table.rows[0]._tr.get_or_add_trPr();trPr.append(OxmlElement('w:tblHeader'))
 for c in [x for x in cases if x['group']==group]:
  cells=table.add_row().cells
  data=c['data']
  if c['body'] is not None:
   body=json.dumps(c['body'],ensure_ascii=False,separators=(',',':'))
   if len(body)>240: body=body[:210]+'... (lihat body request di Bruno)'
   data+='; body: '+body
  for cell,value in zip(cells,[c['id'],c['scenario'],data,c['expected']]):cell.text=value
 for row in table.rows:
  for cell in row.cells:
   for p in cell.paragraphs:
    for run in p.runs:run.font.size=Pt(9)
doc.save(out/'TransRent_Skenario_Black_Box_Bruno.docx')
(out/'cases.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2),encoding='utf8')
