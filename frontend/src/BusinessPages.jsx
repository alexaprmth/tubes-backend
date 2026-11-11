import {useEffect,useRef,useState} from 'react';
import {api,formatCurrency,formatDateTime} from './api.js';

export function BusinessDialog({title,onClose,busy,children}){
 const ref=useRef(null);
 useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close();},[]);
 return <dialog ref={ref} className="modal-card business-dialog" aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}><div className="drawer-header"><h3>{title}</h3><button type="button" className="close-button" aria-label="Tutup" disabled={busy} onClick={onClose}>×</button></div>{children}</dialog>;
}
const labels={PENDING:'Menunggu pencatatan customer',DECLARED:'Menunggu pemeriksaan admin',PAID:'Lunas',REJECTED:'Ditolak admin',EXPIRED:'Kedaluwarsa',CANCELLED:'Dibatalkan',REFUND_PENDING:'Menunggu refund',REFUNDED:'Refund tercatat'};
const providerLabels={MIDTRANS:'Midtrans Sandbox',INTERNAL_MANUAL:'Pencatatan internal'};

const loadSnapScript = (clientKey, environment = 'sandbox') => new Promise((resolve, reject) => {
 if(window.snap)return resolve(window.snap);
 if(!clientKey)return reject(new Error('Client Key Midtrans belum tersedia di frontend.'));
 const existing=document.querySelector('script[data-transrent-midtrans="true"]');
 if(existing){existing.addEventListener('load',()=>resolve(window.snap));existing.addEventListener('error',()=>reject(new Error('Snap.js Midtrans gagal dimuat.')));return;}
 const script=document.createElement('script');
 script.src=environment==='production'?'https://app.midtrans.com/snap/snap.js':'https://app.sandbox.midtrans.com/snap/snap.js';
 script.dataset.clientKey=clientKey;script.dataset.transrentMidtrans='true';script.async=true;
 script.onload=()=>window.snap?resolve(window.snap):reject(new Error('Snap.js Midtrans tidak menyediakan API checkout.'));
 script.onerror=()=>reject(new Error('Snap.js Midtrans gagal dimuat.'));
 document.head.appendChild(script);
});

export function MidtransPaymentDialog({order,checkout,onClose,onDone}){
 const [current,setCurrent]=useState(order),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const final=['PAID','REJECTED','EXPIRED','CANCELLED'].includes(current.status);
 const sync=async()=>{
  setBusy(true);setError('');
  try{const result=await api(`/payment-orders/${current.id}/sync`,{method:'POST'});setCurrent(result.order);if(result.waiting)setMessage('Belum ada status final dari Midtrans. Coba lagi setelah simulator menyelesaikan transaksi.');else setMessage('Status pembayaran berhasil disinkronkan.');await onDone();}
  catch(err){setError(err.message);}finally{setBusy(false);}
 };
 const openCheckout=async()=>{
  setError('');
  try{
   const clientKey=checkout?.clientKey||import.meta.env.VITE_MIDTRANS_CLIENT_KEY;
   if(checkout?.token&&clientKey){
    const snap=await loadSnapScript(clientKey,checkout.environment);
    snap.pay(checkout.token,{onSuccess:async()=>{setMessage('Pembayaran selesai di Snap. Meminta konfirmasi backend...');await sync();},onPending:async()=>{setMessage('Pembayaran masih pending.');await sync();},onError:()=>setError('Midtrans melaporkan pembayaran gagal.'),onClose:()=>setMessage('Checkout ditutup. Status dapat diperbarui dengan tombol di bawah.')});
   }else if(checkout?.redirectUrl){window.open(checkout.redirectUrl,'transrent-midtrans','noopener,noreferrer');}
   else setError('Token checkout Midtrans tidak tersedia.');
  }catch(err){setError(err.message);}
 };
 useEffect(()=>{if(!final)openCheckout();},[]);
 return <BusinessDialog title={`Checkout Midtrans · ${current.orderNumber}`} onClose={onClose} busy={busy}>
  <div className="notice">Pembayaran berjalan di Midtrans {checkout?.environment==='production'?'Production':'Sandbox'}. Status lunas tetap ditentukan oleh webhook atau sinkronisasi backend.</div>
  <div className="detail-pricing"><p>{current.purpose==='FINE'?'Pelunasan selisih denda':'Biaya sewa dan deposit'}</p><h2>{formatCurrency(current.amount)}</h2><p>Status: <strong>{labels[current.status]||current.status}</strong></p><p>Penyedia: {providerLabels[current.provider]||current.provider||'Midtrans'}</p><p>Batas waktu: {formatDateTime(current.expiresAt)}</p></div>
  {message&&<div className="notice success">{message}</div>}{error&&<div className="notice danger" role="alert">{error}</div>}
  <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy||final} onClick={openCheckout}>Buka checkout lagi</button><button type="button" className="primary-button" disabled={busy} onClick={sync}>{busy?'Menyinkronkan...':'Perbarui status'}</button></div>
  {final&&<p className="helper-text">Transaksi sudah memiliki status akhir. Anda dapat menutup dialog ini.</p>}
 </BusinessDialog>;
}

export function PaymentDialog({order,actor,onClose,onDone}){
 if(order.provider==='MIDTRANS'||order.checkout)return <MidtransPaymentDialog order={order} checkout={order.checkout} onClose={onClose} onDone={onDone} />;
 return <InternalPaymentDialog order={order} actor={actor} onClose={onClose} onDone={onDone} />;
}

function InternalPaymentDialog({order,actor,onClose,onDone}){
 const [reference,setReference]=useState(''),[notes,setNotes]=useState(''),[decision,setDecision]=useState('approve'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const customer=actor.role==='CUSTOMER',canDeclare=customer&&order.status==='PENDING',canReview=!customer&&order.status==='DECLARED',canRefund=!customer&&order.status==='REFUND_PENDING';
 const submit=async e=>{e.preventDefault();setBusy(true);setError('');try{await api(`/payment-orders/${order.id}/${canDeclare?'declare':canRefund?'refund':decision}`,{method:'POST',body:JSON.stringify({reference,notes})});await onDone();onClose();}catch(err){setError(err.message);}finally{setBusy(false);}};
 return <BusinessDialog title={`Tagihan ${order.orderNumber}`} onClose={onClose} busy={busy}>
  <div className="notice">Transaksi internal — belum terhubung bank/Midtrans. Tidak perlu mengirim uang nyata atau mengunggah foto bukti.</div>
  <div className="detail-pricing"><p>{order.purpose==='FINE'?'Pelunasan selisih denda':'Biaya sewa dan deposit'}</p><h2>{formatCurrency(order.amount)}</h2><p>Status: <strong>{labels[order.status]||order.status}</strong></p><p>Batas waktu: {formatDateTime(order.expiresAt)}</p></div>
  {order.customerReference&&<p>Referensi customer: {order.customerReference}</p>}{order.adminNotes&&<p>Catatan admin: {order.adminNotes}</p>}{order.approvedAt&&<p>Dikonfirmasi: {formatDateTime(order.approvedAt)} · Bukti {order.id}</p>}{order.payoutReference&&<p>Referensi refund: {order.payoutReference}</p>}
  {error&&<div className="notice danger" role="alert">{error}</div>}
  {(canDeclare||canReview||canRefund)&&<form className="stack-form" onSubmit={submit}>
   {(canDeclare||canRefund)&&<label className="field"><span>{canRefund?'Referensi pencatatan refund':'Referensi pencatatan pembayaran'}</span><input required maxLength={200} disabled={busy} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Contoh: CATAT-001" /></label>}
   {canReview&&<><label className="field"><span>Hasil pemeriksaan</span><select disabled={busy} value={decision} onChange={e=>setDecision(e.target.value)}><option value="approve">Konfirmasi pembayaran</option><option value="reject">Tolak pembayaran</option></select></label><label className="field"><span>Catatan pemeriksaan admin</span><textarea required maxLength={2000} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)} /></label></>}
   <label><input type="checkbox" required disabled={busy} /> {canDeclare?'Saya meminta pemeriksaan pencatatan pembayaran. Tagihan belum dianggap lunas sampai dikonfirmasi admin.':canRefund?'Saya mengonfirmasi pencatatan pengembalian dana internal.':'Saya telah memeriksa tagihan dan bertanggung jawab atas keputusan ini.'}</label>
   <button className="primary-button" disabled={busy}>{busy?'Memproses...':canDeclare?'Saya sudah melakukan pembayaran':canRefund?'Catat refund':'Simpan pemeriksaan'}</button>
  </form>}
 </BusinessDialog>;
}
export function PaymentsPage({actor,orders,onRefresh,onNotify}){
 const [selected,setSelected]=useState(null);
 const openOrder=async(order)=>{
  try{
   if(actor.role==='CUSTOMER'&&order.provider==='MIDTRANS'&&['PENDING','DECLARED'].includes(order.status)){
    const result=await api(`/payment-orders/${order.id}/checkout`,{method:'POST'});setSelected({...result.order,checkout:result.checkout});
   }else setSelected(order);
  }catch(error){onNotify('danger',error.message);}
 };
 return <div className="page-stack"><div className="section-intro"><h2>Transaksi dan bukti pembayaran</h2><p>Kelola tagihan TransRent, checkout Midtrans Sandbox, status webhook dan pencatatan refund.</p></div>
  {!orders.length&&<div className="notice">Belum ada tagihan. Customer membuat tagihan dari reservasi atau pelunasan denda.</div>}
  {orders.map(o=><article className="panel" key={o.id}><div className="panel-heading"><strong>{o.orderNumber}</strong><span className="soft-chip">{labels[o.status]||o.status}</span></div><p>{o.purpose==='FINE'?'Selisih denda':'Reservasi'} · {formatCurrency(o.amount)} · {providerLabels[o.provider]||o.provider}</p><small>Dibuat {formatDateTime(o.createdAt)} · Batas {formatDateTime(o.expiresAt)}</small><p>{o.customerReference&&`Referensi: ${o.customerReference}`}</p><button className="secondary-button" onClick={()=>openOrder(o)}>{actor.role==='CUSTOMER'&&o.provider==='MIDTRANS'&&['PENDING','DECLARED'].includes(o.status)?'Buka checkout Midtrans':actor.role==='CUSTOMER'&&o.status==='PENDING'?'Buka pembayaran':o.status==='DECLARED'&&actor.role!=='CUSTOMER'?'Periksa pembayaran':'Lihat detail / bukti'}</button></article>)}
  {selected&&<PaymentDialog actor={actor} order={selected} onClose={()=>setSelected(null)} onDone={async()=>{await onRefresh();onNotify('success','Status transaksi tersimpan.');}} />}
 </div>;
}
export function FineCheckout({target,actor,onClose,onRefresh,onNotify}){
 const [order,setOrder]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(order)return <PaymentDialog actor={actor} order={order} onClose={onClose} onDone={async()=>{await onRefresh();onNotify('success',order.provider==='MIDTRANS'?'Status pembayaran tersimpan.':'Pencatatan dikirim untuk pemeriksaan admin.');}} />;
 return <BusinessDialog title="Checkout selisih denda" busy={busy} onClose={onClose}><p>Total denda {formatCurrency(target.settlement?.fineTotal)}. Selisih setelah deposit: <strong>{formatCurrency(target.settlement?.balanceDue)}</strong>.</p>{error&&<div className="notice danger">{error}</div>}<form className="stack-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{const r=await api(`/rentals/${target.id}/fine-checkout`,{method:'POST'});setOrder({...r.order,checkout:r.checkout});await onRefresh();}catch(err){setError(err.message);}finally{setBusy(false);}}}><label><input type="checkbox" required /> Saya menyetujui denda untuk diproses melalui checkout pembayaran.</label><button disabled={busy} className="primary-button">{busy?'Membuat checkout...':'Buat checkout'}</button></form></BusinessDialog>;
}

const empty={name:'',address:'',phone:'',latitude:-8.68,longitude:115.21,deviceCode:'',provider:'Internal',status:'READY',branchId:'',gpsDeviceId:'',plateNumber:'',type:'CAR',transmission:'Automatic',seats:4,year:new Date().getFullYear(),pricePerDay:0,deposit:0,companyId:''};
export function MasterPage({actor,companies,onRefresh,onNotify}){
 const [data,setData]=useState({branches:[],devices:[],vehicles:[]}),[entity,setEntity]=useState('branches'),[editing,setEditing]=useState(null),[form,setForm]=useState(empty),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{try{setData(await api('/admin/master'));setError('');}catch(err){setError(err.message);}};
 useEffect(()=>{load();},[]);
 const open=row=>{setForm({...empty,...row,companyId:row?.companyId||actor.companyId||companies[0]?.id||'',status:row?.status||(entity==='vehicles'?'AVAILABLE':'READY')});setEditing(row||{});setError('');};
 const company=form.companyId||actor.companyId;
 const field=(key,label,type='text')=><label className="field" key={key}><span>{label}</span><input type={type} required={!['phone','provider','transmission'].includes(key)} disabled={busy} min={['pricePerDay','deposit','seats'].includes(key)?0:undefined} step={type==='number'?['latitude','longitude'].includes(key)?'any':'1':undefined} value={form[key]??''} onChange={e=>setForm({...form,[key]:type==='number'?e.target.value===''?'':Number(e.target.value):e.target.value})} /></label>;
 return <div className="page-stack"><h2>Cabang, GPS dan kendaraan</h2><p>Foto kendaraan tetap placeholder. Perubahan armada yang memiliki reservasi/rental terbuka ditolak untuk menjaga kontrak.</p><div className="inline-actions">{[['branches','Cabang'],['devices','Perangkat GPS'],['vehicles','Kendaraan & tarif']].map(([key,label])=><button className="secondary-button" key={key} onClick={()=>{setEntity(key);setEditing(null);}}>{label}</button>)}<button className="primary-button" onClick={()=>open(null)}>Tambah data</button><button className="small-button" onClick={load}>Muat ulang</button></div>
  {error&&!editing&&<div className="notice danger" role="alert">{error}</div>}
  {data[entity].map(row=><article className="data-row" key={row.id}><div><strong>{row.name||row.deviceCode}</strong><p>{row.address||row.plateNumber||row.provider}</p><small>{row.status} {row.pricePerDay!=null&&`· ${formatCurrency(row.pricePerDay)}/hari · deposit ${formatCurrency(row.deposit)}`}</small></div><button className="small-button" onClick={()=>open(row)}>Ubah</button></article>)}
  {editing&&<BusinessDialog title={`${editing.id?'Ubah':'Tambah'} ${entity==='branches'?'cabang':entity==='devices'?'GPS':'kendaraan'}`} busy={busy} onClose={()=>setEditing(null)}>{error&&<div className="notice danger" role="alert">{error}</div>}<form className="stack-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await api(`/admin/master/${entity}${editing.id?'/'+editing.id:''}`,{method:editing.id?'PATCH':'POST',body:JSON.stringify(form)});setEditing(null);await load();await onRefresh();onNotify('success','Data master tersimpan.');}catch(err){setError(err.message);}finally{setBusy(false);}}}>
   {actor.role==='CENTRAL_ADMIN'&&(!editing.id||entity==='devices'&&!editing.companyId)&&<label className="field"><span>Perusahaan</span><select required value={company} onChange={e=>setForm({...form,companyId:e.target.value,branchId:'',gpsDeviceId:''})}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
   {entity==='branches'?<>{field('name','Nama cabang')}{field('address','Alamat')}{field('phone','Telepon')}{field('latitude','Latitude','number')}{field('longitude','Longitude','number')}</>:entity==='devices'?<>{field('deviceCode','Kode GPS')}{field('provider','Provider/jenis perangkat')}<label className="field"><span>Status GPS</span><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{['READY','OFFLINE','FAULTY','INACTIVE'].map(s=><option key={s}>{s}</option>)}</select></label></>:<>
    {field('name','Nama kendaraan')}{field('plateNumber','Nomor plat')}<label className="field"><span>Jenis</span><select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="CAR">Mobil</option><option value="MOTORCYCLE">Motor</option></select></label>
    <label className="field"><span>Cabang</span><select required value={form.branchId} onChange={e=>setForm({...form,branchId:e.target.value})}><option value="">Pilih cabang</option>{data.branches.filter(b=>b.companyId===company).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>
    <label className="field"><span>Perangkat GPS</span><select value={form.gpsDeviceId||''} onChange={e=>setForm({...form,gpsDeviceId:e.target.value})}><option value="">Belum dipasang</option>{data.devices.filter(d=>d.companyId===company).map(d=><option value={d.id} key={d.id}>{d.deviceCode} · {d.status}</option>)}</select></label>
    {field('transmission','Transmisi')}{field('seats','Kursi','number')}{field('year','Tahun','number')}{field('pricePerDay','Tarif per hari (Rp)','number')}{field('deposit','Deposit (Rp)','number')}
    <label className="field"><span>Status</span><select value={['AVAILABLE','INACTIVE'].includes(form.status)?form.status:''} required onChange={e=>setForm({...form,status:e.target.value})}><option value="">Gunakan lifecycle rental/maintenance untuk status saat ini</option><option value="AVAILABLE">Aktif / tersedia bila GPS siap</option><option value="INACTIVE">Nonaktif</option></select></label>
   </>}
   <button disabled={busy} className="primary-button">{busy?'Menyimpan...':'Simpan'}</button>
  </form></BusinessDialog>}
 </div>;
}

export function InvitationsPage({companies,onRefresh,onNotify}){
 const [rows,setRows]=useState([]),[form,setForm]=useState({companyId:companies[0]?.id||'',name:'',email:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=async()=>{try{setRows((await api('/admin/invitations')).invitations);setError('');}catch(err){setError(err.message);}};useEffect(()=>{load();},[]);
 const send=async(row,resend=false)=>{setBusy(true);setError('');try{await api(`/admin/companies/${row.companyId}/admin-invite`,{method:'POST',body:JSON.stringify({name:row.name,email:row.email,resend})});await load();await onRefresh();onNotify('success','Checkpoint undangan diperbarui.');}catch(err){setError(err.message);await load();}finally{setBusy(false);}};
 return <div className="page-stack"><h2>Undangan dan pemulihan setup Admin Rental</h2><p>Pilih perusahaan yang sudah ada untuk melanjutkan setup tanpa membuat perusahaan baru. Penerima menyetel password sendiri melalui tautan email.</p>{error&&<div className="notice danger" role="alert">{error}</div>}<form className="panel stack-form" onSubmit={e=>{e.preventDefault();send({...form,companyId:form.companyId||companies[0]?.id});}}><label className="field"><span>Perusahaan</span><select required value={form.companyId||companies[0]?.id||''} onChange={e=>setForm({...form,companyId:e.target.value})}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="field"><span>Nama PIC</span><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} /></label><label className="field"><span>Email admin</span><input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></label><button className="primary-button" disabled={busy}>Kirim / lanjutkan undangan</button></form>{rows.map(row=><article className="panel" key={row.id}><strong>{row.name} · {row.email}</strong><p>{row.status} · {formatDateTime(row.updatedAt)}</p>{row.lastError&&<p className="red-text">{row.lastError}</p>}{row.status!=='ACCEPTED'&&<button disabled={busy} className="secondary-button" onClick={()=>send(row,true)}>Lanjutkan / kirim ulang tautan</button>}</article>)}</div>;
}
export function InviteAcceptance({callback,onClose}){
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
 return <main className="auth-page"><section className="auth-panel"><div className="auth-card"><h2>Aktifkan akun Admin Rental</h2><p>Gunakan tautan undangan terbaru dan buat password sendiri.</p>{error&&<div className="notice danger" role="alert">{error}</div>}{done?<><div className="notice success">Password tersimpan. Silakan login.</div><button className="primary-button" onClick={onClose}>Ke halaman login</button></>:<form className="stack-form" onSubmit={async e=>{e.preventDefault();if(password!==confirm){setError('Konfirmasi password tidak sama.');return;}setBusy(true);try{await api('/auth/accept-invite',{method:'POST',body:JSON.stringify({...callback,password})});setDone(true);}catch(err){setError(err.message);}finally{setBusy(false);}}}><label className="field"><span>Password baru</span><input type="password" minLength={8} maxLength={128} autoComplete="new-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><label className="field"><span>Ulangi password</span><input type="password" required autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} /></label><button disabled={busy} className="primary-button">{busy?'Menyimpan...':'Simpan password'}</button></form>}</div></section></main>;
}
