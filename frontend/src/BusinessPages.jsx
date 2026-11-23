import {useEffect,useRef,useState} from 'react';
import {api,formatCurrency,formatDateTime} from './api.js';
import {humanStatus} from './statusLabels.js';
import {AdminCategories,AdminSearch} from './AdminFilters.jsx';
import RevenueShare from './RevenueShare.jsx';

export function BusinessDialog({title,onClose,busy,children}){
 const ref=useRef(null);
 useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close();},[]);
 return <dialog ref={ref} className="modal-card business-dialog" aria-label={title} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}><div className="drawer-header"><h3>{title}</h3><button type="button" className="close-button" aria-label="Tutup" disabled={busy} onClick={onClose}>×</button></div>{children}</dialog>;
}
const labels={PENDING:'Menunggu pencatatan pelanggan',DECLARED:'Menunggu pemeriksaan pengelola',PAID:'Lunas',REJECTED:'Ditolak pengelola',EXPIRED:'Kedaluwarsa',CANCELLED:'Dibatalkan',REFUND_PENDING:'Menunggu pengembalian dana',REFUNDED:'Pengembalian dana tercatat'};
const providerLabels={MIDTRANS:'Midtrans (uji coba)',INTERNAL_MANUAL:'Pencatatan internal',Internal:'Pencatatan internal'};

const loadSnapScript = (clientKey, environment = 'sandbox') => new Promise((resolve, reject) => {
 if(window.snap)return resolve(window.snap);
 if(!clientKey)return reject(new Error('Pengaturan layanan pembayaran Midtrans belum tersedia.'));
 const existing=document.querySelector('script[data-transrent-midtrans="true"]');
 if(existing){existing.addEventListener('load',()=>resolve(window.snap));existing.addEventListener('error',()=>reject(new Error('Layanan pembayaran Midtrans gagal dimuat.')));return;}
 const script=document.createElement('script');
 script.src=environment==='production'?'https://app.midtrans.com/snap/snap.js':'https://app.sandbox.midtrans.com/snap/snap.js';
 script.dataset.clientKey=clientKey;script.dataset.transrentMidtrans='true';script.async=true;
 script.onload=()=>window.snap?resolve(window.snap):reject(new Error('Layanan pembayaran Midtrans tidak dapat digunakan.'));
 script.onerror=()=>reject(new Error('Layanan pembayaran Midtrans gagal dimuat.'));
 document.head.appendChild(script);
});

export function MidtransPaymentDialog({order,checkout,onClose,onDone}){
 const [current,setCurrent]=useState(order),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[snapActive,setSnapActive]=useState(false);
 const checkoutOpened=useRef(false);
 const final=['PAID','REJECTED','EXPIRED','CANCELLED'].includes(current.status);
 const sync=async()=>{
  setBusy(true);setError('');
  try{const result=await api(`/payment-orders/${current.id}/sync`,{method:'POST'});setCurrent(result.order);if(result.waiting)setMessage('Belum ada status akhir dari Midtrans. Coba lagi setelah simulasi selesai.');else setMessage('Status pembayaran berhasil diperbarui.');await onDone();}
  catch(err){setError(err.message);}finally{setBusy(false);}
 };
 const openCheckout=async()=>{
  if(checkoutOpened.current)return;
  checkoutOpened.current=true;
  setError('');
  try{
   const clientKey=checkout?.clientKey||import.meta.env.VITE_MIDTRANS_CLIENT_KEY;
   if(checkout?.token&&clientKey){
    const snap=await loadSnapScript(clientKey,checkout.environment);
    setSnapActive(true);
    snap.pay(checkout.token,{onSuccess:async()=>{setSnapActive(false);checkoutOpened.current=false;setMessage('Pembayaran selesai. Meminta pembaruan status...');await sync();},onPending:async()=>{setSnapActive(false);checkoutOpened.current=false;setMessage('Pembayaran masih menunggu konfirmasi.');await sync();},onError:()=>{setSnapActive(false);checkoutOpened.current=false;setError('Pembayaran melalui Midtrans gagal.');},onClose:()=>{setSnapActive(false);checkoutOpened.current=false;setMessage('Jendela pembayaran ditutup. Status dapat diperbarui melalui tombol di bawah.');}});
   }else if(checkout?.redirectUrl){checkoutOpened.current=false;window.open(checkout.redirectUrl,'transrent-midtrans','noopener,noreferrer');}
   else {checkoutOpened.current=false;setError('Token checkout Midtrans tidak tersedia.');}
  }catch(err){checkoutOpened.current=false;setSnapActive(false);setError(err.message);}
 };
 useEffect(()=>{if(!final)openCheckout();},[final]);
 if(snapActive)return null;
 return <BusinessDialog title={`Pembayaran Midtrans · ${current.orderNumber}`} onClose={onClose} busy={busy}>
  <div className="notice">Pembayaran berjalan melalui Midtrans ({checkout?.environment==='production'?'produksi':'uji coba'}). Status lunas ditentukan oleh konfirmasi layanan pembayaran atau pembaruan dari sistem.</div>
  <div className="detail-pricing"><p>{current.purpose==='FINE'?'Pelunasan selisih denda':'Biaya sewa dan deposit'}</p><h2>{formatCurrency(current.amount)}</h2><p>Status: <strong>{labels[current.status]||current.status}</strong></p><p>Layanan pembayaran: {providerLabels[current.provider]||current.provider||'Midtrans'}</p><p>Batas waktu: {formatDateTime(current.expiresAt)}</p></div>
  {message&&<div className="notice success">{message}</div>}{error&&<div className="notice danger" role="alert">{error}</div>}
  <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy||final} onClick={openCheckout}>Buka pembayaran lagi</button><button type="button" className="primary-button" disabled={busy} onClick={sync}>{busy?'Memperbarui...':'Perbarui status'}</button></div>
  {final&&<p className="helper-text">Transaksi sudah memiliki status akhir. Anda dapat menutup jendela ini.</p>}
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
  <div className="notice">Pencatatan internal — belum terhubung ke bank atau Midtrans. Tidak perlu mengirim uang nyata atau mengunggah foto bukti.</div>
  <div className="detail-pricing"><p>{order.purpose==='FINE'?'Pelunasan selisih denda':'Biaya sewa dan deposit'}</p><h2>{formatCurrency(order.amount)}</h2><p>Status: <strong>{labels[order.status]||order.status}</strong></p><p>Batas waktu: {formatDateTime(order.expiresAt)}</p></div>
  {order.customerReference&&<p>Referensi pelanggan: {order.customerReference}</p>}{order.adminNotes&&<p>Catatan pengelola: {order.adminNotes}</p>}{order.approvedAt&&<p>Dikonfirmasi: {formatDateTime(order.approvedAt)} · Bukti {order.id}</p>}{order.payoutReference&&<p>Referensi pengembalian dana: {order.payoutReference}</p>}
  {error&&<div className="notice danger" role="alert">{error}</div>}
  {(canDeclare||canReview||canRefund)&&<form className="stack-form" onSubmit={submit}>
   {(canDeclare||canRefund)&&<label className="field"><span>{canRefund?'Referensi pencatatan pengembalian dana':'Referensi pencatatan pembayaran'}</span><input required maxLength={200} disabled={busy} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Contoh: CATAT-001" /></label>}
   {canReview&&<><label className="field"><span>Hasil pemeriksaan</span><select disabled={busy} value={decision} onChange={e=>setDecision(e.target.value)}><option value="approve">Konfirmasi pembayaran</option><option value="reject">Tolak pembayaran</option></select></label><label className="field"><span>Catatan pemeriksaan pengelola</span><textarea required maxLength={2000} disabled={busy} value={notes} onChange={e=>setNotes(e.target.value)} /></label></>}
   <label><input type="checkbox" required disabled={busy} /> {canDeclare?'Saya meminta pemeriksaan pencatatan pembayaran. Tagihan belum dianggap lunas sampai dikonfirmasi pengelola.':canRefund?'Saya mengonfirmasi pencatatan pengembalian dana internal.':'Saya telah memeriksa tagihan dan bertanggung jawab atas keputusan ini.'}</label>
   <button className="primary-button" disabled={busy}>{busy?'Memproses...':canDeclare?'Saya sudah melakukan pembayaran':canRefund?'Catat pengembalian dana':'Simpan pemeriksaan'}</button>
  </form>}
 </BusinessDialog>;
}
export function PaymentsPage({actor,orders,onRefresh,onNotify}){
 const [selected,setSelected]=useState(null);
 const [category,setCategory]=useState('ALL');
 const [status,setStatus]=useState('ALL');
 const categories=[
  {key:'ALL',label:'Semua transaksi',text:'Seluruh tagihan dan bukti pembayaran',icon:'◈'},
  {key:'RESERVATION',label:'Reservasi',text:'Pembayaran sewa dan deposit',icon:'▤'},
  {key:'FINE',label:'Pelunasan denda',text:'Tagihan denda rental',icon:'◉'}
 ];
 const statusFilters=[
  {key:'ALL',label:'Semua status'},
  {key:'PENDING',label:'Menunggu pembayaran'},
  {key:'DECLARED',label:'Perlu diperiksa'},
  {key:'PAID',label:'Lunas'},
  {key:'REFUND_PENDING',label:'Menunggu pengembalian dana'},
  {key:'REFUNDED',label:'Pengembalian dana tercatat'},
  {key:'REJECTED',label:'Ditolak'},
  {key:'EXPIRED',label:'Kedaluwarsa'},
  {key:'CANCELLED',label:'Dibatalkan'}
 ];
 const categoryOrders=category==='ALL'?orders:orders.filter((order)=>order.purpose===category);
 const visibleOrders=categoryOrders.filter((order)=>status==='ALL'||order.status===status);
 const openOrder=async(order)=>{
  try{
   if(actor.role==='CUSTOMER'&&order.provider==='MIDTRANS'&&['PENDING','DECLARED'].includes(order.status)){
    const result=await api(`/payment-orders/${order.id}/checkout`,{method:'POST'});setSelected({...result.order,checkout:result.checkout});
   }else setSelected(order);
  }catch(error){onNotify('danger',error.message);}
 };
 return <div className="page-stack payments-page"><div className="section-intro"><h2>Transaksi dan bukti pembayaran</h2><p>Kelola tagihan TransRent, pembayaran Midtrans uji coba, status transaksi, dan pencatatan pengembalian dana.</p></div>
  <RevenueShare actor={actor} refreshKey={orders} />
  <div className="category-tabs category-tabs--triple" role="tablist" aria-label="Kategori transaksi">
   {categories.map((item)=><button key={item.key} type="button" role="tab" aria-selected={category===item.key} className={`category-tab ${category===item.key?'active':''}`} onClick={()=>{setCategory(item.key);setStatus('ALL');}}><span className="category-tab-icon">{item.icon}</span><span className="category-tab-copy"><strong>{item.label}</strong><small>{item.text}</small></span><b>{item.key==='ALL'?orders.length:orders.filter((order)=>order.purpose===item.key).length}</b></button>)}
  </div>
  <div className="category-filters" role="tablist" aria-label="Filter status transaksi">
   {statusFilters.map((item)=>{const count=item.key==='ALL'?categoryOrders.length:categoryOrders.filter((order)=>order.status===item.key).length;return <button key={item.key} type="button" role="tab" aria-selected={status===item.key} className={`category-filter ${status===item.key?'active':''}`} onClick={()=>setStatus(item.key)}><span>{item.label}</span><strong>{count}</strong></button>;})}
  </div>
  {!orders.length&&<div className="notice">Belum ada tagihan. Pelanggan membuat tagihan dari reservasi atau pelunasan denda.</div>}
  {orders.length>0&&!visibleOrders.length&&<EmptyPaymentState />}
  {visibleOrders.map(o=><article className="panel transaction-card" key={o.id}><div className="transaction-card-head"><div><strong>{o.orderNumber}</strong><p>{o.purpose==='FINE'?'Pelunasan denda':'Reservasi'} · {formatCurrency(o.amount)} · {providerLabels[o.provider]||o.provider}</p></div><span className="soft-chip">{labels[o.status]||o.status}</span></div><div className="transaction-card-meta"><small>Dibuat {formatDateTime(o.createdAt)}</small><small>Batas {formatDateTime(o.expiresAt)}</small>{o.customerReference&&<small>Referensi: {o.customerReference}</small>}</div><div className="transaction-card-actions"><button className="secondary-button" onClick={()=>openOrder(o)}>{actor.role==='CUSTOMER'&&o.provider==='MIDTRANS'&&['PENDING','DECLARED'].includes(o.status)?'Buka pembayaran Midtrans':actor.role==='CUSTOMER'&&o.status==='PENDING'?'Buka pembayaran':o.status==='DECLARED'&&actor.role!=='CUSTOMER'?'Periksa pembayaran':'Lihat detail / bukti'}</button></div></article>)}
  {selected&&<PaymentDialog actor={actor} order={selected} onClose={()=>setSelected(null)} onDone={async()=>{await onRefresh();onNotify('success','Status transaksi tersimpan.');}} />}
 </div>;
}

function EmptyPaymentState(){
 return <div className="empty-state"><span>◌</span><strong>Belum ada transaksi di kategori ini</strong><p>Pilih kategori atau status lain untuk melihat transaksi yang tersedia.</p></div>;
}
export function FineCheckout({target,actor,onClose,onRefresh,onNotify}){
 const [order,setOrder]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 if(order)return <PaymentDialog actor={actor} order={order} onClose={onClose} onDone={async()=>{await onRefresh();onNotify('success',order.provider==='MIDTRANS'?'Status pembayaran tersimpan.':'Pencatatan dikirim untuk pemeriksaan pengelola.');}} />;
 return <BusinessDialog title="Pembayaran selisih denda" busy={busy} onClose={onClose}><p>Total denda {formatCurrency(target.settlement?.fineTotal)}. Selisih setelah deposit: <strong>{formatCurrency(target.settlement?.balanceDue)}</strong>.</p>{error&&<div className="notice danger">{error}</div>}<form className="stack-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{const r=await api(`/rentals/${target.id}/fine-checkout`,{method:'POST'});setOrder({...r.order,checkout:r.checkout});await onRefresh();}catch(err){setError(err.message);}finally{setBusy(false);}}}><label><input type="checkbox" required /> Saya menyetujui denda untuk diproses melalui pembayaran.</label><button disabled={busy} className="primary-button">{busy?'Menyiapkan pembayaran...':'Lanjutkan pembayaran'}</button></form></BusinessDialog>;
}

const emptyMaster = { name: '', address: '', phone: '', latitude: -8.68, longitude: 115.21, deviceCode: '', provider: '', status: 'READY', companyId: '' };

export function MasterPage({ actor, companies = [], onRefresh, onNotify }) {
  const [data, setData] = useState({ branches: [], devices: [], vehicles: [] });
  const [entity, setEntity] = useState('branches');
  const [query, setQuery] = useState('');
  const [gpsStatus, setGpsStatus] = useState('ALL');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyMaster);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const isBranch = entity === 'branches';
  const isCentral = actor.role === 'CENTRAL_ADMIN';

  const load = async () => {
    setLoading(true);
    try { setData(await api('/admin/master')); setLoadError(''); }
    catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const companyName = (id) => companies.find((company) => company.id === id)?.name || 'Perusahaan belum ditentukan';
  const assignedVehicle = (device) => data.vehicles.find((vehicle) => vehicle.gpsDeviceId === device.id);
  const searchText = query.trim().toLocaleLowerCase('id-ID');
  const searched = data[entity].filter((row) => {
    const vehicle = isBranch ? null : assignedVehicle(row);
    return [row.name, row.address, row.phone, row.deviceCode, row.provider, companyName(row.companyId), vehicle?.name, vehicle?.plateNumber]
      .some((value) => String(value || '').toLocaleLowerCase('id-ID').includes(searchText));
  });
  const rows = isBranch || gpsStatus === 'ALL' ? searched : searched.filter((row) => row.status === gpsStatus);
  const filters = [
    { key: 'ALL', label: 'Semua' }, { key: 'READY', label: 'Siap' },
    { key: 'OFFLINE', label: 'Tidak tersambung' }, { key: 'FAULTY', label: 'Bermasalah' },
    { key: 'INACTIVE', label: 'Tidak aktif' }
  ];
  const changeEntity = (nextEntity) => { setEntity(nextEntity); setQuery(''); setGpsStatus('ALL'); };
  const open = (row) => {
    setForm({ ...emptyMaster, ...row, companyId: row?.companyId || actor.companyId || '', status: row?.status || 'READY' });
    setSaveError('');
    setEditing(row || {});
  };
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const field = (key, label, type = 'text') => <label className="field" key={key}><span>{label}</span><input type={type} required={key !== 'phone' && key !== 'provider'} disabled={busy} step={type === 'number' ? 'any' : undefined} min={key === 'latitude' ? -90 : key === 'longitude' ? -180 : undefined} max={key === 'latitude' ? 90 : key === 'longitude' ? 180 : undefined} value={form[key] ?? ''} onChange={(event) => update(key, type === 'number' ? (event.target.value === '' ? '' : Number(event.target.value)) : event.target.value)} /></label>;
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setSaveError('');
    try {
      await api(`/admin/master/${entity}${editing.id ? '/' + editing.id : ''}`, { method: editing.id ? 'PATCH' : 'POST', body: JSON.stringify(form) });
      setEditing(null);
      await Promise.all([load(), onRefresh()]);
      onNotify('success', `${isBranch ? 'Data cabang' : 'Perangkat GPS'} berhasil disimpan.`);
    } catch (err) { setSaveError(err.message); }
    finally { setBusy(false); }
  };

  return <div className="page-stack master-page">
    <div className="section-intro"><div><span className="section-label">PENGELOLAAN DATA</span><h2>Cabang & perangkat GPS</h2><p>Kelola lokasi cabang dan kesiapan perangkat GPS untuk armada rental.</p></div></div>
    <div className="category-tabs category-tabs--split" role="tablist" aria-label="Kategori data">
      {[{ key: 'branches', label: 'Cabang', text: 'Lokasi dan kontak cabang', icon: '⌖' }, { key: 'devices', label: 'Perangkat GPS', text: 'Kesiapan dan pemasangan GPS', icon: '⌁' }].map((item) => <button key={item.key} type="button" role="tab" aria-selected={entity === item.key} className={`category-tab ${entity === item.key ? 'active' : ''}`} onClick={() => changeEntity(item.key)}><span className="category-tab-icon" aria-hidden="true">{item.icon}</span><span className="category-tab-copy"><strong>{item.label}</strong><small>{item.text}</small></span><b>{data[item.key].length}</b></button>)}
    </div>
    <div className="master-toolbar">
      <div><span className="section-label">{isBranch ? 'DAFTAR CABANG' : 'DAFTAR PERANGKAT'}</span><h3>{isBranch ? 'Cabang rental' : 'Perangkat GPS'}</h3><p>{isBranch ? 'Lihat alamat dan kontak setiap cabang.' : 'Pantau status dan kendaraan yang menggunakan perangkat.'}</p></div>
      <div className="master-toolbar-actions"><button type="button" className="secondary-button" onClick={load} disabled={loading}>↻ {loading ? 'Memuat...' : 'Muat ulang'}</button><button type="button" className="primary-button" onClick={() => open(null)}>+ Tambah {isBranch ? 'cabang' : 'perangkat GPS'}</button></div>
    </div>
    {loadError && <div className="notice danger" role="alert">Data belum dapat dimuat: {loadError} <button type="button" className="small-button" onClick={load}>Coba lagi</button></div>}
    <div className="master-search-row"><label className="master-search"><span aria-hidden="true">⌕</span><span className="sr-only">{isBranch ? 'Cari cabang' : 'Cari perangkat GPS'}</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={isBranch ? 'Cari nama, alamat, atau nomor telepon' : 'Cari kode GPS atau nama kendaraan'} /></label><span className="master-result-count">{rows.length} {isBranch ? 'cabang' : 'perangkat'}</span></div>
    {!isBranch && <div className="category-filters" role="tablist" aria-label="Filter status perangkat GPS">{filters.map((item) => <button key={item.key} type="button" role="tab" aria-selected={gpsStatus === item.key} className={`category-filter ${gpsStatus === item.key ? 'active' : ''}`} onClick={() => setGpsStatus(item.key)}><span>{item.label}</span><strong>{item.key === 'ALL' ? searched.length : searched.filter((row) => row.status === item.key).length}</strong></button>)}</div>}
    {loading && !data[entity].length ? <div className="master-loading" role="status">Memuat data...</div> : !rows.length ? <div className="empty-state"><span>◌</span><strong>{data[entity].length ? 'Tidak ada data yang sesuai' : isBranch ? 'Belum ada cabang' : 'Belum ada perangkat GPS'}</strong><p>{data[entity].length ? 'Coba kata pencarian atau pilihan status lain.' : isBranch ? 'Tambahkan cabang untuk mengelola lokasi armada.' : 'Tambahkan perangkat GPS untuk dipasang pada kendaraan.'}</p></div> : <div className="master-grid">{rows.map((row) => {
      const vehicle = isBranch ? null : assignedVehicle(row);
      const tone = row.status === 'READY' ? 'success' : ['FAULTY', 'OFFLINE'].includes(row.status) ? 'warning' : 'neutral';
      return <article className="master-card" key={row.id}>
        <div className="master-card-head"><span className={`master-card-icon ${isBranch ? '' : 'gps'}`} aria-hidden="true">{isBranch ? '⌖' : '⌁'}</span><div className="master-card-title"><h4>{isBranch ? row.name : row.deviceCode}</h4><p>{isCentral ? companyName(row.companyId) : isBranch ? 'Cabang rental' : (row.provider || 'Perangkat GPS')}</p></div>{!isBranch && <span className={`status-badge ${tone}`}><i />{humanStatus(row.status)}</span>}</div>
        <div className="master-card-details">{isBranch ? <><div><span>Alamat</span><strong>{row.address || 'Belum tersedia'}</strong></div><div><span>Nomor telepon</span><strong>{row.phone || 'Belum tersedia'}</strong></div><div><span>Armada di cabang</span><strong>{data.vehicles.filter((item) => item.branchId === row.id && item.status !== 'INACTIVE').length} kendaraan aktif</strong></div></> : <><div><span>Perangkat</span><strong>{row.provider || 'Merek belum diisi'}</strong></div><div><span>Terpasang pada</span><strong>{vehicle ? `${vehicle.name}${vehicle.plateNumber ? ` · ${vehicle.plateNumber}` : ''}` : 'Belum dipasang'}</strong></div></>}</div>
        <div className="master-card-footer"><button type="button" className="small-button" onClick={() => open(row)} aria-label={`Ubah ${isBranch ? 'cabang' : 'perangkat GPS'} ${isBranch ? row.name : row.deviceCode}`}>Ubah</button></div>
      </article>;
    })}</div>}
    {editing && <BusinessDialog title={`${editing.id ? 'Ubah' : 'Tambah'} ${isBranch ? 'cabang' : 'perangkat GPS'}`} busy={busy} onClose={() => setEditing(null)}>
      {saveError && <div className="notice danger" role="alert">{saveError}</div>}
      <form className="stack-form master-form" onSubmit={submit}>
        {isCentral && (!editing.id || (!isBranch && !editing.companyId)) && <label className="field"><span>Perusahaan rental</span><select required disabled={busy} value={form.companyId} onChange={(event) => update('companyId', event.target.value)}><option value="">Pilih perusahaan</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>}
        {isBranch ? <>{field('name', 'Nama cabang')}{field('address', 'Alamat')}{field('phone', 'Nomor telepon')}<div className="form-grid two">{field('latitude', 'Latitude lokasi', 'number')}{field('longitude', 'Longitude lokasi', 'number')}</div><p className="helper-text">Titik lokasi digunakan untuk membantu pelanggan menemukan cabang terdekat.</p></> : <>{field('deviceCode', 'Kode perangkat GPS')}{field('provider', 'Merek atau jenis perangkat')}<label className="field"><span>Status perangkat GPS</span><select disabled={busy} value={form.status} onChange={(event) => update('status', event.target.value)}>{['READY','OFFLINE','FAULTY','INACTIVE'].map((status) => <option key={status} value={status}>{humanStatus(status)}</option>)}</select></label></>}
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => setEditing(null)}>Batal</button><button className="primary-button" disabled={busy}>{busy ? 'Menyimpan...' : `Simpan ${isBranch ? 'cabang' : 'perangkat GPS'}`}</button></div>
      </form>
    </BusinessDialog>}
  </div>;
}

export function InvitationsPage({companies,onRefresh,onNotify}) {
 const [rows,setRows]=useState([]),[form,setForm]=useState({companyId:'',name:'',email:''}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [section,setSection]=useState('LIST'),[category,setCategory]=useState('ALL'),[query,setQuery]=useState('');
 const load=async()=>{try{setRows((await api('/admin/invitations')).invitations);setError('');}catch(err){setError(err.message);}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const send=async(row,resend=false)=>{setBusy(true);setError('');try{await api(`/admin/companies/${row.companyId}/admin-invite`,{method:'POST',body:JSON.stringify({name:row.name,email:row.email,resend})});await load();await onRefresh();onNotify('success','Status undangan diperbarui.');if(!resend){setForm({companyId:'',name:'',email:''});setSection('LIST');}}catch(err){await load();setError(err.message);}finally{setBusy(false);}};
 const companyName=id=>companies.find(company=>company.id===id)?.name||'Perusahaan tidak ditemukan';
 const labels={PREPARING:'Disiapkan',SENT:'Terkirim',FAILED:'Gagal dikirim',ACCEPTED:'Diterima'};
 const search=query.trim().toLocaleLowerCase('id-ID');
 const searched=rows.filter(row=>[row.name,row.email,companyName(row.companyId)].some(value=>String(value||'').toLocaleLowerCase('id-ID').includes(search)));
 const options=[{key:'ALL',label:'Semua'},{key:'PREPARING',label:'Disiapkan'},{key:'SENT',label:'Terkirim'},{key:'FAILED',label:'Gagal dikirim'},{key:'ACCEPTED',label:'Diterima'}].map(item=>({...item,count:item.key==='ALL'?searched.length:searched.filter(row=>row.status===item.key).length}));
 const visible=category==='ALL'?searched:searched.filter(row=>row.status===category);
 const failedMessage=row=>/email.*invalid|invalid.*email/i.test(row.lastError||'')?'Alamat email tidak valid. Periksa alamat sebelum mencoba lagi.':'Undangan belum berhasil dikirim. Periksa alamat email dan coba lagi.';
 return <div className="page-stack">
  <div className="section-split"><div><span className="section-label">AKUN PENGELOLA</span><h2>Undangan pengelola rental</h2><p className="panel-copy">Pantau undangan atau kirim tautan untuk mengatur akun pengelola.</p></div>{section==='LIST'&&<button type="button" className="primary-button" onClick={()=>setSection('NEW')}>+ Undang pengelola</button>}</div>
  {error&&<div className="notice danger" role="alert">{error}</div>}
  {section==='NEW'?<section className="panel invite-form-panel"><div className="panel-heading"><div><span className="section-label">UNDANGAN BARU</span><h3>Undang pengelola rental</h3></div><button type="button" className="small-button" onClick={()=>setSection('LIST')}>Kembali ke daftar</button></div><p className="panel-copy">Pilih perusahaan yang sudah ada. Penerima akan membuat kata sandi melalui tautan email.</p><form className="stack-form" onSubmit={event=>{event.preventDefault();send(form);}}><label className="field"><span>Perusahaan</span><select required value={form.companyId} onChange={event=>setForm({...form,companyId:event.target.value})}><option value="">Pilih perusahaan</option>{companies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}</select></label><div className="form-grid two"><label className="field"><span>Nama penanggung jawab</span><input required value={form.name} onChange={event=>setForm({...form,name:event.target.value})} /></label><label className="field"><span>Email pengelola</span><input required type="email" value={form.email} onChange={event=>setForm({...form,email:event.target.value})} /></label></div><div className="inline-actions"><button className="primary-button" disabled={busy}>{busy?'Mengirim...':'Kirim undangan'}</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>setSection('LIST')}>Batal</button></div></form></section>:
  <><AdminSearch label="Cari undangan" placeholder="Cari nama, email, atau perusahaan" value={query} onChange={setQuery} count={visible.length} noun="undangan" /><AdminCategories label="Filter status undangan" options={options} selected={category} onChange={setCategory} /><div className="list-stack">{visible.map(row=><article className="panel invite-row" key={row.id}><div className="invite-row-main"><span className="document-icon">◎</span><div><h3>{row.name}</h3><p>{row.email}</p><small>{companyName(row.companyId)} · Diperbarui {formatDateTime(row.updatedAt)}</small>{row.status==='FAILED'&&<p className="invite-error">{failedMessage(row)}</p>}</div></div><div className="invite-row-actions"><span className={`invite-status invite-status--${row.status.toLowerCase()}`}>{labels[row.status]||humanStatus(row.status)}</span>{row.status!=='ACCEPTED'&&<button type="button" disabled={busy} className="small-button" onClick={()=>send(row,true)}>Kirim ulang tautan</button>}</div></article>)}{!loading&&!error&&visible.length===0&&<div className="panel empty-state"><h3>{rows.length?'Undangan tidak ditemukan':'Belum ada undangan'}</h3><p>{rows.length?'Coba ubah pencarian atau pilih status lain.':'Undang pengelola untuk memberi akses ke perusahaan rental.'}</p></div>}{loading&&<div className="panel">Memuat undangan...</div>}</div></>}
 </div>;
}


export function InviteAcceptance({callback,onClose}){
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
 const isRecovery=callback.type==='recovery';
 return <main className="auth-page"><section className="auth-panel"><div className="auth-card"><h2>{isRecovery?'Atur ulang kata sandi':'Aktifkan akun pengelola rental'}</h2><p>{isRecovery?'Buat kata sandi baru untuk mengamankan akunmu.':'Gunakan tautan undangan terbaru dan buat kata sandi sendiri.'}</p>{error&&<div className="notice danger" role="alert">{error}</div>}{done?<><div className="notice success">{isRecovery?'Kata sandi berhasil diatur ulang.':'Kata sandi tersimpan.'} Silakan masuk kembali.</div><button className="primary-button" onClick={onClose}>Ke halaman masuk</button></>:<form className="stack-form" onSubmit={async e=>{e.preventDefault();if(password!==confirm){setError('Konfirmasi kata sandi tidak sama.');return;}setBusy(true);try{await api('/auth/accept-invite',{method:'POST',body:JSON.stringify({...callback,password})});setDone(true);}catch(err){setError(err.message);}finally{setBusy(false);}}}><label className="field"><span>Kata sandi baru</span><input type="password" minLength={8} maxLength={128} autoComplete="new-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><label className="field"><span>Ulangi kata sandi</span><input type="password" required autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} /></label><button disabled={busy} className="primary-button">{busy?'Menyimpan...':isRecovery?'Simpan kata sandi baru':'Simpan kata sandi'}</button></form>}</div></section></main>;
}
