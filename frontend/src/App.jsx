import { PaymentsPage,PaymentDialog,FineCheckout,MasterPage,InvitationsPage,InviteAcceptance } from './BusinessPages.jsx';
import OnlineMouModal from './OnlineMouModal.jsx';
import FleetForm from './FleetForm.jsx';
import VehicleObligations from './VehicleObligations.jsx';
import OperationsSchedule, { readableDay, ScheduleCalendar } from './OperationsSchedule.jsx';
import { scheduleDay } from './scheduleDates.js';
import { buildCalendarEntries, calendarActualSummary, calendarDayLabels, calendarReservationStatus, matchesCalendarActivity, prepareCalendarRecords } from './reservationCalendar.js';
import { humanStatus } from './statusLabels.js';
import { AdminCategories, AdminSearch } from './AdminFilters.jsx';
import { InitialInspectionReference, InspectionComparisonButton, InspectionComparisonDialog } from './InspectionRecords.jsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import {
  addDaysString,
  api,
  downloadFile,
  fileToDataUrl,
  formatCurrency,
  formatDate,
  formatDateTime,
  getSession,
  onVehicleImageError,
  setSession,
  todayString,
  vehicleImageSrc
} from './api.js';

const DEFAULT_LOCATION = { latitude: -8.68, longitude: 115.21 };

const roleLabels = {
  CUSTOMER: 'Pelanggan',
  STAFF: 'Petugas Rental',
  RENTAL_ADMIN: 'Pengelola Rental',
  CENTRAL_ADMIN: 'Admin Pusat'
};

const agreementStatusLabels = {
  DRAFT: 'Konsep',
  PENDING: 'Menunggu pemeriksaan',
  ACTIVE: 'Aktif',
  EXPIRED: 'Kadaluarsa',
  REVOKED: 'Dicabut'
};

const navByRole = {
  CUSTOMER: [
    ['SEARCH', 'Cari kendaraan', '⌕'],
    ['RESERVATIONS', 'Reservasi saya', '▤'],
    ['RENTALS', 'Rental & denda', '◉'],
    ['PAYMENTS', 'Transaksi', '▤']
  ],
  STAFF: [
    ['HANDOVER', 'Jadwal serah terima', '↗'],
    ['RETURNS', 'Jadwal pengembalian', '↙'],
    ['TRACKING', 'Pelacakan kendaraan', '⌁']
  ],
  RENTAL_ADMIN: [
    ['OVERVIEW', 'Ringkasan', '◈'],
    ['PAYMENTS', 'Transaksi', '▤'],
    ['MASTER', 'Cabang & GPS', '▣'],
    ['RESERVATIONS', 'Reservasi masuk', '▤'],
    ['RENTALS', 'Rental berjalan', '◉'],
    ['FLEET', 'Armada & GPS', '▣'],
    ['MAINTENANCE', 'Perawatan', '✦'],
    ['OBLIGATIONS', 'Pajak & dokumen', '▤'],
    ['AGREEMENTS', 'MoU layanan', '⌁']
  ],
  CENTRAL_ADMIN: [
    ['OVERVIEW', 'Ringkasan', '◈'],
    ['INVITATIONS', 'Undangan pengelola rental', '◎'],
    ['CUSTOMERS', 'Verifikasi pelanggan', '◎'],
    ['COMPANIES', 'Perusahaan rental', '▦'],
    ['AGREEMENTS', 'Manajemen MoU GPS', '⌁']
  ]
};

const pageMeta = {
  PAYMENTS:['Transaksi','Layanan pembayaran, status transaksi, dan pencatatan pengembalian dana.'],
  MASTER:['Cabang & GPS','Kelola lokasi cabang dan kesiapan perangkat GPS.'],
  INVITATIONS:['Undangan pengelola rental','Lanjutkan pengaturan akun dan kirim ulang undangan.'],
  SEARCH: ['Cari kendaraan', 'Temukan kendaraan yang tersedia dari perusahaan rental terdekat.'],
  RESERVATIONS: ['Reservasi', 'Pantau pembayaran dan status reservasi TransRent.'],
  RENTALS: ['Rental & penyelesaian', 'Pantau rental, sengketa, pelunasan denda, dan pengembalian deposit.'],
  PROFILE: ['Profil akun', 'Kelola informasi pelanggan dan status verifikasi.'],
  HANDOVER: ['Jadwal serah terima', 'Lihat jadwal dan hasil pemeriksaan sebelum kendaraan diserahkan.'],
  RETURNS: ['Jadwal pengembalian', 'Lihat jadwal dan bandingkan kondisi kendaraan saat dikembalikan.'],
  TRACKING: ['Pelacakan kendaraan', 'Pantau posisi kendaraan dari GPS simulasi.'],
  OVERVIEW: ['Ringkasan', 'Ringkasan kegiatan TransRent.'],
  FLEET: ['Armada & GPS', 'Kelola status kendaraan dan kesiapan perangkat GPS.'],
  MAINTENANCE: ['Perawatan', 'Pantau kendaraan yang perlu dirawat.'],
  OBLIGATIONS: ['Pajak & dokumen', 'Pantau jatuh tempo dan catatan pembayaran kendaraan.'],
  CUSTOMERS: ['Verifikasi pelanggan', 'Periksa dokumen KTP dan SIM pelanggan.'],
  COMPANIES: ['Perusahaan rental', 'Daftar perusahaan dan cabang yang terdaftar.'],
  AGREEMENTS: ['Manajemen MoU GPS', 'Kelola MoU GPS perusahaan rental dan izin pelacakan.']
};

const humanTransmission = (value) => ({ Automatic: 'Otomatis', Manual: 'Manual' }[value] || value || '-');
const humanAgreementStatus = (value) => agreementStatusLabels[value] || humanStatus(value);
const hasInteractiveTarget = (event) => Boolean(event.target.closest('button, a, input, select, textarea'));
const openDetailWithKeyboard = (event, callback) => {
  if (hasInteractiveTarget(event)) return;
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  callback();
};

function App() {
  const [session, setSessionState] = useState(getSession);
  const [invite,setInvite] = useState(()=>{const h=new URLSearchParams(window.location.hash.slice(1)),q=new URLSearchParams(window.location.search);const type=h.get('type')||q.get('type');if(!['invite','recovery'].includes(type))return null;const callback={type,accessToken:h.get('access_token'),refreshToken:h.get('refresh_token'),tokenHash:q.get('token_hash')};window.history.replaceState({},'',window.location.pathname);return callback;});
  useEffect(()=>{const sync=()=>setSessionState(getSession());window.addEventListener('transrent:expired',sync);window.addEventListener('transrent:session',sync);return()=>{window.removeEventListener('transrent:expired',sync);window.removeEventListener('transrent:session',sync);};},[]);


  const logout = () => {
    setSession(null);
    setSessionState(null);
  };

  if (invite) return <InviteAcceptance callback={invite} onClose={()=>{setInvite(null);setSession(null);setSessionState(null);}} />;
  if (!session?.user) return <AuthPage onLoggedIn={setSessionState} />;
  return <Workspace session={session} onLogout={logout} onSessionUpdated={setSessionState} />;
}

function AuthPage({ onLoggedIn }) {
  const [localDemo,setLocalDemo]=useState(false);useEffect(()=>{api('/health').then(h=>setLocalDemo(h.authMode==='demo-in-memory')).catch(()=>{});},[]);
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '', name: '', phone: '', address: '', ktpNumber: '', simNumber: '' });
  const [ktpFile, setKtpFile] = useState(null);
  const [simFile, setSimFile] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const fillDemo = (email) => {
    setMode('login');
    setField('email', email);
    setField('password', 'demo123');
    setError('');
    setMessage('Akun demo sudah dipilih. Klik Masuk untuk melanjutkan.');
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'register') {
        const payload = {
          ...form,
          ktpDocument: ktpFile ? await fileToDataUrl(ktpFile) : null,
          simDocument: simFile ? await fileToDataUrl(simFile) : null
        };
        const registration = await api('/auth/register', { method: 'POST', body: JSON.stringify(payload) });
        setMode('login');
        setMessage(registration.message || 'Akun berhasil dibuat. Tunggu verifikasi Admin Pusat sebelum membayar reservasi.');
      } else if (mode === 'forgot') {
        const result = await api('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: form.email }) });
        setMode('login');
         setMessage(result.message || 'Jika email terdaftar, tautan pemulihan kata sandi akan dikirim.');
      } else {
        const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: form.email, password: form.password }) });
        setSession(result);
        onLoggedIn(result);
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-hero">
        <div className="brand-mark large"><span>TR</span></div>
         <p className="eyebrow light">RENTAL KENDARAAN</p>
        <h1>Satu ruang kerja untuk rental yang lebih teratur.</h1>
        <p className="hero-copy">TransRent menghubungkan pelanggan, petugas rental, dan perusahaan rental dari pencarian kendaraan sampai pelacakan kendaraan aktif.</p>
        <div className="hero-points">
          <span><b>01</b> Pencarian perusahaan rental terdekat</span>
          <span><b>02</b> Pemeriksaan kondisi kendaraan</span>
          <span><b>03</b> Pelacakan kendaraan langsung</span>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-card-heading">
            <p className="eyebrow">TRANSRENT</p>
            <h2>{mode === 'login' ? 'Selamat datang kembali' : mode === 'register' ? 'Buat akun pelanggan' : 'Lupa kata sandi'}</h2>
            <p>{mode === 'login' ? 'Masuk ke ruang kerja sesuai peranmu.' : mode === 'register' ? 'Dokumen akan diperiksa oleh Admin Pusat.' : 'Masukkan email akun untuk menerima tautan pemulihan.'}</p>
          </div>
          <div className="auth-tabs">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')} type="button">Masuk</button>
            <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')} type="button">Daftar</button>
          </div>
          {message && <div className="notice success">{message}</div>}
          {error && <div className="notice danger">{error}</div>}
          <form onSubmit={submit} className="stack-form">
            {mode === 'register' && (
              <>
                <Field label="Nama lengkap" value={form.name} onChange={(value) => setField('name', value)} required />
                <div className="form-grid two"><Field label="Nomor telepon" value={form.phone} onChange={(value) => setField('phone', value)} required /><Field label="Alamat" value={form.address} onChange={(value) => setField('address', value)} required /></div>
                <div className="form-grid two"><Field label="Nomor KTP" value={form.ktpNumber} onChange={(value) => setField('ktpNumber', value)} required /><Field label="Nomor SIM" value={form.simNumber} onChange={(value) => setField('simNumber', value)} required /></div>
                <div className="form-grid two"><FileField label="Unggah KTP" onChange={setKtpFile} /><FileField label="Unggah SIM" onChange={setSimFile} /></div>
              </>
            )}
            <Field label="Email" type="email" value={form.email} onChange={(value) => setField('email', value)} required />
            {mode !== 'forgot' && <Field label="Kata sandi" type="password" value={form.password} onChange={(value) => setField('password', value)} required />}
            <button className="primary-button wide" disabled={busy}>{busy ? 'Memproses...' : mode === 'login' ? 'Masuk ke TransRent' : mode === 'register' ? 'Buat akun' : 'Kirim tautan pemulihan'}</button>
          </form>
          {mode === 'login' && <button type="button" className="text-button auth-recovery-link" onClick={() => { setMode('forgot'); setError(''); setMessage(''); }}>Lupa kata sandi?</button>}
          {mode === 'forgot' && <button type="button" className="text-button auth-recovery-link" onClick={() => { setMode('login'); setError(''); setMessage(''); }}>Kembali ke halaman masuk</button>}
          {mode === 'login' && localDemo && (
            <div className="demo-access">
              <div className="section-label">AKUN DEMO LOKAL</div>
              <div className="demo-buttons">
                <button type="button" onClick={() => fillDemo('customer@transrent.demo')}>Pelanggan</button>
                <button type="button" onClick={() => fillDemo('staff@balimove.demo')}>Petugas Rental</button>
                <button type="button" onClick={() => fillDemo('admin@balimove.demo')}>Pengelola Rental</button>
                <button type="button" onClick={() => fillDemo('central@transrent.demo')}>Admin Pusat</button>
              </div>
               <p>Semua kata sandi demo: <code>demo123</code></p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function Workspace({ session, onLogout, onSessionUpdated }) {
  const actor = session.user;
  const initialPage = navByRole[actor.role]?.[0]?.[0] || 'SEARCH';
  const [page, setPage] = useState(initialPage);
  const [data, setData] = useState({ reservations: [], rentals: [], rentalsReady: false, tracking: [], summary: null, customers: [], companies: [], fleet: [], maintenance: [], agreements: [], orders: [], loadErrors: [] });
  const [busy, setBusy] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(() => new Date());
  const [toast, setToast] = useState(null);
  const trackingVisible = actor.role === 'CUSTOMER' ? page === 'RENTALS' : page === 'TRACKING';

  const notify = useCallback((type, text) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  }, []);

  const syncSessionUser = useCallback((nextUser) => {
    const currentSession = getSession();
    if (!nextUser || currentSession?.user?.id !== session.user.id || nextUser.id !== session.user.id || JSON.stringify(nextUser) === JSON.stringify(currentSession.user)) return;
    const nextSession = { ...currentSession, user: nextUser };
    setSession(nextSession);
    onSessionUpdated(nextSession);
  }, [onSessionUpdated, session]);

  const loadData = useCallback(async () => {
    if (getSession()?.user?.id !== actor.id) return;
    setBusy(true);
    const isCentral=actor.role==='CENTRAL_ADMIN',isRentalAdmin=actor.role==='RENTAL_ADMIN';
    const requests=[['me','/auth/me','user'],...(!isCentral?[['reservations','/reservations','reservations'],['rentals','/rentals','rentals']]:[]),...(trackingVisible?[['tracking','/tracking/vehicles','vehicles']]:[]),['companies',isCentral?'/admin/companies':'/companies','companies'],
      ...(isRentalAdmin?[['summary','/admin/summary','summary'],['orders','/payment-orders','orders']]:actor.role==='CUSTOMER'?[['orders','/payment-orders','orders']]:[]),
      ...(isCentral?[['customers','/admin/customers','customers'],['centralRevenue','/admin/revenue-share/summary','summary']]:[]),...(isRentalAdmin?[['revenueEntries','/rental/revenue-share','entries'],['orderCount','/rental/order-count','count']]:[]),...(isRentalAdmin?[['fleet','/admin/fleet','fleet'],['maintenance','/maintenance','maintenance']]:[]),
      ...(isCentral||isRentalAdmin?[['agreements',isCentral?'/admin/gps-agreements':'/rental/gps-agreements','agreements']]:[])];
    const results=await Promise.allSettled(requests.map(([,url])=>api(url)));
    if (getSession()?.user?.id !== actor.id) return;
    const next={},errors=[];
    results.forEach((result,i)=>{const [key,,field]=requests[i];if(key==='rentals')next.rentalsReady=result.status==='fulfilled';if(result.status==='fulfilled'){if(key==='me')syncSessionUser(result.value.user);else next[key]=result.value[field];}else errors.push(`${key}: ${result.reason.message}`);});
    setData(current=>({...current,...next,loadErrors:errors,agreementError:errors.find(e=>e.startsWith('agreements:'))||null}));
    if (results.some((result) => result.status === 'fulfilled')) setLastRefresh(new Date());
    setBusy(false);
  }, [actor.role, syncSessionUser, trackingVisible]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (actor.role === 'CUSTOMER' && page === 'SEARCH') return undefined;
    const refreshTimer = window.setInterval(() => {
      loadData();
    }, 10_000);
    return () => window.clearInterval(refreshTimer);
  }, [actor.role, page, loadData]);

  const runAction = async (action, successMessage) => {
    try {
      await action();
      notify('success', successMessage);
      await loadData();
      return true;
    } catch (error) {
      notify('danger', error.message);
      return false;
    }
  };

  const meta = pageMeta[page] || pageMeta.OVERVIEW;
  const navItems = navByRole[actor.role] || navByRole.CUSTOMER;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
           <div className="brand-row"><div className="brand-mark"><span>TR</span></div><div><strong>TransRent</strong><small>Layanan Rental Kendaraan</small></div></div>
        </div>
        <nav className="sidebar-nav">
          <div className="section-label">MENU UTAMA</div>
          {navItems.map(([key, label, icon]) => <button key={key} title={label} aria-label={label} className={`nav-button ${page === key ? 'active' : ''}`} onClick={() => setPage(key)}><span className="nav-icon">{icon}</span><span>{label}</span></button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="user-mini">
            <button type="button" className="user-profile-link" onClick={() => setPage('PROFILE')} aria-label="Buka profil akun">
              <div className="avatar">{actor.name?.slice(0, 1).toUpperCase()}</div>
              <div className="user-mini-copy"><strong>{actor.name}</strong><small>{roleLabels[actor.role]}</small></div>
            </button>
            <button type="button" className="user-logout" title="Keluar" aria-label="Keluar" onClick={onLogout}>↪</button>
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar"><div><p className="eyebrow">Ruang kerja {roleLabels[actor.role]}</p><h1>{meta[0]}</h1><p className="page-subtitle">{meta[1]}</p></div><div className="topbar-actions"><span className="last-sync">Sync {lastRefresh.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span><button className="icon-button" onClick={loadData} disabled={busy} title="Muat ulang data" aria-label="Muat ulang data">↻</button></div></header>
        {toast && <div className={`toast ${toast.type}`}>{toast.type === 'success' ? '✓' : '!'} {toast.text}</div>}
        <div className="content-area">
          {data.loadErrors?.length>0&&<div className="notice danger" role="alert"><strong>Sebagian data gagal dimuat; data sebelumnya tetap ditampilkan.</strong><ul>{data.loadErrors.map(e=><li key={e}>{e}</li>)}</ul><button className="small-button" onClick={loadData}>Coba lagi</button></div>}
          {actor.role === 'CUSTOMER' && <CustomerPages page={page} actor={actor} data={data} onRefresh={loadData} onNotify={notify} onCreated={() => { loadData(); setPage('RESERVATIONS'); }} />}
          {actor.role !== 'CUSTOMER' && <OperationsPages page={page} actor={actor} data={data} onRefresh={loadData} onNotify={notify} runAction={runAction} onNavigate={setPage} />}
        </div>
      </main>
    </div>
  );
}

function CustomerPages({ page, actor, data, onRefresh, onNotify, onCreated }) {
  if(page==='PAYMENTS')return <PaymentsPage actor={actor} orders={data.orders||[]} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'SEARCH') return <SearchPage onCreated={onCreated} onNotify={onNotify} />;
  if (page === 'RESERVATIONS') return <CustomerReservations reservations={data.reservations} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'RENTALS') return <CustomerRentalPage actor={actor} rentals={data.rentals} tracking={data.tracking} onRefresh={onRefresh} onNotify={onNotify} />;
  return <ProfilePage actor={actor} />;
}

function OperationsPages({ page, actor, data, onRefresh, onNotify, runAction, onNavigate }) {
  if (actor.role === 'CENTRAL_ADMIN' && !['OVERVIEW','PROFILE','INVITATIONS','CUSTOMERS','COMPANIES','AGREEMENTS'].includes(page)) return <CentralOverview data={data} onNavigate={onNavigate} />;
  if(page==='PAYMENTS')return <PaymentsPage actor={actor} orders={data.orders||[]} onRefresh={onRefresh} onNotify={onNotify} />;
  if(page==='MASTER')return <MasterPage actor={actor} companies={data.companies} onRefresh={onRefresh} onNotify={onNotify} />;
  if(page==='INVITATIONS')return <InvitationsPage companies={data.companies} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'OVERVIEW') return actor.role === 'CENTRAL_ADMIN' ? <CentralOverview data={data} onNavigate={onNavigate} /> : <OverviewPage actor={actor} summary={data.summary} reservations={data.reservations} rentals={data.rentals} revenueEntries={data.revenueEntries} orderCount={data.orderCount} loadErrors={data.loadErrors} />;
  if (page === 'PROFILE') return <ProfilePage actor={actor} />;
  if (page === 'HANDOVER') return <OperationsSchedulePage key="handover" type="HANDOVER" reservations={data.reservations} rentals={data.rentals} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'RETURNS') return <OperationsSchedulePage key="returns" type="RETURN" reservations={data.reservations} rentals={data.rentals} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'TRACKING') return <TrackingPage actor={actor} tracking={data.tracking} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'RESERVATIONS') return <AdminReservations reservations={data.reservations} rentals={data.rentals} actualAvailable={data.rentalsReady} onRefresh={onRefresh} onNotify={onNotify} actor={actor} />;
  if (page === 'RENTALS') return <AdminRentals rentals={data.rentals} onRefresh={onRefresh} onNotify={onNotify} actor={actor} />;
  if (page === 'FLEET') return <FleetPage fleet={data.fleet} actor={actor} companies={data.companies} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'MAINTENANCE') return <MaintenancePage maintenance={data.maintenance} fleet={data.fleet} runAction={runAction} actor={actor} />;
  if (page === 'OBLIGATIONS') return <VehicleObligations fleet={data.fleet} onNotify={onNotify} />;
  if (page === 'CUSTOMERS') return <CentralCustomers customers={data.customers} runAction={runAction} />;
  if (page === 'COMPANIES') return <CompaniesPage companies={data.companies} onRefresh={onRefresh} onNotify={onNotify} runAction={runAction} />;
  if (page === 'AGREEMENTS' && actor.role === 'RENTAL_ADMIN') return <OwnerMouPage actor={actor} agreements={data.agreements} loadError={data.agreementError} onRefresh={onRefresh} onNotify={onNotify} />;
  if (page === 'AGREEMENTS') return <GpsAgreementsPage agreements={data.agreements} companies={data.companies} onRefresh={onRefresh} onNotify={onNotify} runAction={runAction} />;
  return <OverviewPage actor={actor} summary={data.summary} reservations={data.reservations} rentals={data.rentals} revenueEntries={data.revenueEntries} orderCount={data.orderCount} loadErrors={data.loadErrors} />;
}

function SearchPage({ onCreated, onNotify }) {
  const [filters, setFilters] = useState({ latitude: DEFAULT_LOCATION.latitude, longitude: DEFAULT_LOCATION.longitude, startDate: todayString(), endDate: addDaysString(2), type: 'ALL' });
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);

  const update = (key, value) => setFilters((current) => ({ ...current, [key]: value }));
  const useBrowserLocation = () => {
     if (!navigator.geolocation) return onNotify('danger', 'Peramban tidak menyediakan layanan lokasi.');
    navigator.geolocation.getCurrentPosition((position) => {
      update('latitude', position.coords.latitude);
      update('longitude', position.coords.longitude);
       onNotify('success', 'Lokasi saya berhasil digunakan.');
     }, () => onNotify('danger', 'Lokasi saya tidak dapat diakses.'));
  };
  const search = async (event) => {
    event?.preventDefault();
    setBusy(true);
    try {
      const query = new URLSearchParams(filters).toString();
      const response = await api(`/branches/search?${query}`);
      setResults(response.results || []);
      setSearched(true);
      setSelected(null);
    } catch (error) {
      onNotify('danger', error.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="page-stack">
      <section className="search-hero"><div><span className="mini-kicker">PENCARIAN BERBASIS LOKASI</span><h2>Temukan kendaraan yang <em>sesuai</em> untukmu.</h2><p>TransRent memeriksa lokasi, periode rental, ketersediaan, dan GPS sebelum menampilkan pilihan kendaraan.</p></div><button className="secondary-button" onClick={useBrowserLocation}>⌖ Gunakan lokasi saya</button></section>
      <form className="filter-card" onSubmit={search}><div className="filter-title"><div><span className="section-label">PENCARIAN</span><strong>Atur kebutuhan perjalanan</strong></div><span className="location-pill">● {Number(filters.latitude).toFixed(3)}, {Number(filters.longitude).toFixed(3)}</span></div><div className="form-grid search-grid"><label className="field"><span>Mulai rental</span><input type="date" value={filters.startDate} onChange={(event) => update('startDate', event.target.value)} /></label><label className="field"><span>Selesai rental</span><input type="date" value={filters.endDate} onChange={(event) => update('endDate', event.target.value)} /></label><label className="field"><span>Tipe kendaraan</span><select value={filters.type} onChange={(event) => update('type', event.target.value)}><option value="ALL">Semua tipe</option><option value="CAR">Mobil</option><option value="MOTORCYCLE">Motor</option></select></label><button className="primary-button search-button" disabled={busy}>{busy ? 'Mencari...' : 'Cari kendaraan →'}</button></div></form>
      <div className="results-layout"><div className="map-wrap"><MapPanel results={results} /><div className="map-caption"><span className="map-legend blue" /> Cabang yang sesuai <span className="map-legend muted" /> Radius antar maksimal 15 km</div></div><div className="results-panel"><div className="results-heading"><div><span className="section-label">REKOMENDASI</span><h3>{searched ? `${results.length} kendaraan ditemukan` : 'Belum ada pencarian'}</h3></div>{searched && <span className="sort-chip">Terdekat dulu</span>}</div>{searched && results.length === 0 && <EmptyState title="Belum ada kendaraan yang cocok" text="Coba ubah tipe atau periode rental." />}{!searched && <EmptyState title="Mulai dari lokasi dan periode" text="Hasil cabang serta kendaraan akan muncul di sini." />}{results.map((vehicle) => <VehicleCard key={vehicle.id} vehicle={vehicle} selected={selected?.id === vehicle.id} onSelect={() => setSelected(vehicle)} />)}</div></div>
      {selected && <ReservationPanel vehicle={selected} filters={filters} onCreated={onCreated} onNotify={onNotify} onClose={() => setSelected(null)} />}
    </div>
  );
}

function ReservationPanel({ vehicle, filters, onCreated, onNotify, onClose }) {
  const [pickupMode, setPickupMode] = useState('PICKUP');
  const [delivery, setDelivery] = useState({ address: '', latitude: filters.latitude, longitude: filters.longitude, recipientPhone: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const days = Math.max(1, Math.ceil((new Date(filters.endDate) - new Date(filters.startDate)) / 86_400_000));
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api('/reservations', { method: 'POST', body: JSON.stringify({ vehicleId: vehicle.id, startDate: filters.startDate, endDate: filters.endDate, pickupMode, deliveryAddress: delivery.address, deliveryLatitude: delivery.latitude, deliveryLongitude: delivery.longitude, recipientPhone: delivery.recipientPhone, deliveryNotes: delivery.notes }) });
      onNotify('success', 'Reservasi dibuat. Silakan lanjutkan pembayaran.');
      onCreated();
    } catch (error) { onNotify('danger', error.message); } finally { setBusy(false); }
  };
  return <div className="drawer-backdrop"><aside className="reservation-drawer"><div className="drawer-header"><div><span className="section-label">PEMBAYARAN</span><h3>Konfirmasi reservasi</h3></div><button className="close-button" onClick={onClose}>×</button></div><div className="checkout-vehicle"><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div><strong>{vehicle.name}</strong><span>{vehicle.company.name} · {vehicle.branch.name}</span><small>{formatCurrency(vehicle.pricePerDay)}/hari · {days} hari</small></div></div><form className="stack-form" onSubmit={submit}><div className="choice-grid"><button type="button" className={pickupMode === 'PICKUP' ? 'choice active' : 'choice'} onClick={() => setPickupMode('PICKUP')}><strong>Ambil di cabang</strong><small>{vehicle.branch.address}</small></button><button type="button" disabled={!vehicle.deliveryAllowed} className={pickupMode === 'DELIVERY' ? 'choice active' : 'choice'} onClick={() => setPickupMode('DELIVERY')}><strong>Diantar ke saya</strong><small>{vehicle.deliveryAllowed ? `Maks. ${vehicle.deliveryRadiusKm} km · tanpa biaya` : 'Di luar radius antar'}</small></button></div>{pickupMode === 'DELIVERY' && <div className="delivery-box"><Field label="Alamat lengkap" value={delivery.address} onChange={(value) => setDelivery((current) => ({ ...current, address: value }))} required /><div className="form-grid two"><Field label="Nomor penerima" value={delivery.recipientPhone} onChange={(value) => setDelivery((current) => ({ ...current, recipientPhone: value }))} required /><Field label="Catatan" value={delivery.notes} onChange={(value) => setDelivery((current) => ({ ...current, notes: value }))} /></div><p className="helper-text">Lokasi antar mengikuti lokasi pencarian: {Number(filters.latitude).toFixed(4)}, {Number(filters.longitude).toFixed(4)}.</p></div>}<div className="checkout-summary"><span>Biaya sewa <b>{formatCurrency(vehicle.pricePerDay * days)}</b></span><span>Deposit <b>{formatCurrency(vehicle.deposit)}</b></span><span className="total-line">Total reservasi <strong>{formatCurrency(vehicle.pricePerDay * days + vehicle.deposit)}</strong></span></div><button className="primary-button wide" disabled={busy}>{busy ? 'Menyimpan...' : 'Buat reservasi →'}</button></form></aside></div>;
}

function VehicleCard({ vehicle, selected, onSelect }) {
  return <article className={`vehicle-card ${selected ? 'selected' : ''}`} onClick={onSelect}><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div className="vehicle-card-body"><div className="vehicle-card-top"><div><span className="vehicle-type">{vehicle.type === 'CAR' ? 'MOBIL' : 'MOTOR'}</span><h4>{vehicle.name}</h4></div><span className="distance-badge">{vehicle.distanceKm} km</span></div><p className="muted-line">{vehicle.company.name} · {vehicle.branch.name}</p><div className="vehicle-specs"><span>◌ {humanTransmission(vehicle.transmission)}</span><span>♧ {vehicle.seats} kursi</span><span className={vehicle.gpsStatus === 'READY' ? 'gps-ready' : 'gps-warning'}>⌁ {humanStatus(vehicle.gpsStatus)}</span></div><div className="vehicle-card-bottom"><div><strong>{formatCurrency(vehicle.pricePerDay)}</strong><small>/ hari</small></div><button className="small-button">Pilih →</button></div></div></article>;
}

function CustomerReservations({ reservations, onRefresh, onNotify }) {
  const [order,setOrder]=useState(null);
  const [selected, setSelected] = useState(null);
  const [finance, setFinance] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const filters = [
    { key: 'ALL', label: 'Semua', statuses: null },
    { key: 'COMPLETED', label: 'Selesai', statuses: ['COMPLETED'] },
    { key: 'RENTED', label: 'Sedang disewa', statuses: ['RENTED', 'ACTIVE', 'RETURN_PENDING_REVIEW'] },
    { key: 'CANCELLED', label: 'Dibatalkan', statuses: ['CANCELLED', 'EXPIRED'] },
    { key: 'PENDING_PAYMENT', label: 'Menunggu pembayaran', statuses: ['PENDING_PAYMENT'] },
    { key: 'CONFIRMED', label: 'Dikonfirmasi', statuses: ['CONFIRMED'] }
  ];
  const visibleReservations = useMemo(() => {
    const selectedFilter = filters.find((item) => item.key === filter);
    return selectedFilter?.statuses ? reservations.filter((reservation) => selectedFilter.statuses.includes(reservation.status)) : reservations;
  }, [filter, reservations]);
  const pay = async (id) => {
    try {
      const result=await api(`/reservations/${id}/checkout`, { method: 'POST' });setOrder({...result.order,checkout:result.checkout});
      onNotify('success', result.checkout ? 'Pembayaran Midtrans dibuka.' : 'Tagihan dibuat.');
      onRefresh();
      return true;
    } catch (error) {
      onNotify('danger', error.message);
      return false;
    }
  };
  return <div className="page-stack"><SectionIntro eyebrow="RESERVASI SAYA" title="Semua reservasi dalam satu tempat" text="Gunakan filter untuk memisahkan reservasi berdasarkan status, lalu buka detail perjalananmu." /><div className="category-filters" role="tablist" aria-label="Filter reservasi">{filters.map((item) => { const count = item.statuses ? reservations.filter((reservation) => item.statuses.includes(reservation.status)).length : reservations.length; return <button key={item.key} type="button" role="tab" aria-selected={filter === item.key} className={`category-filter ${filter === item.key ? 'active' : ''}`} onClick={() => setFilter(item.key)}><span>{item.label}</span><strong>{count}</strong></button>; })}</div><div className="list-stack">{reservations.length === 0 ? <EmptyState title="Belum ada reservasi" text="Cari kendaraan untuk membuat reservasi pertamamu." /> : visibleReservations.length === 0 ? <EmptyState title="Belum ada reservasi di filter ini" text="Pilih filter lain untuk melihat status reservasi yang berbeda." /> : visibleReservations.map((reservation) => <ReservationRow key={reservation.id} reservation={reservation} onDetail={setSelected} action={<>{reservation.status === 'PENDING_PAYMENT' && <button type="button" className="small-button primary" onClick={() => pay(reservation.id)}>Lanjutkan pembayaran</button>}{['PENDING_PAYMENT','CONFIRMED'].includes(reservation.status) && <button type="button" className="small-button danger" onClick={() => setFinance({ kind: 'CANCEL', target: reservation })}>Batalkan reservasi</button>}</>} />)}</div>{order&&<PaymentDialog actor={{role:"CUSTOMER"}} order={order} onClose={()=>setOrder(null)} onDone={onRefresh} />}{finance && <FinanceModal {...finance} onClose={() => setFinance(null)} onRefresh={onRefresh} onNotify={onNotify} />}{selected && <ReservationDetailDrawer reservation={selected} onClose={() => setSelected(null)} onPay={async () => { if (await pay(selected.id)) setSelected(null); }} />}</div>;
}

const reservationStatusFilters = [
  { key: 'ALL', label: 'Semua status' },
  { key: 'CONFIRMED', label: 'Dikonfirmasi' },
  { key: 'PAYMENT', label: 'Menunggu pembayaran' },
  { key: 'RENTED', label: 'Sedang disewa' },
  { key: 'RETURN_PENDING', label: 'Menunggu penyelesaian' },
  { key: 'COMPLETED', label: 'Selesai' },
  { key: 'CANCELLED', label: 'Dibatalkan / kedaluwarsa' },
  { key: 'UNKNOWN', label: 'Kondisi belum tersedia' }
];
const reservationActivityFilters = [
  { key: 'ALL', label: 'Semua kegiatan' },
  { key: 'HANDOVER', label: 'Serah terima' },
  { key: 'RENTAL', label: 'Masa sewa' },
  { key: 'RETURN', label: 'Pengembalian' }
];

function AdminReservations({ reservations, rentals, actualAvailable, onRefresh, onNotify, actor }) {
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [finance, setFinance] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [activityFilter, setActivityFilter] = useState('ALL');
  const [month, setMonth] = useState(todayString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(true);
  const today = todayString();
  const records = useMemo(() => prepareCalendarRecords(reservations, rentals, today, actualAvailable), [reservations, rentals, today, actualAvailable]);
  const statusItems = useMemo(() => statusFilter === 'ALL' ? records : records.filter((record) => calendarReservationStatus(record).key === statusFilter), [records, statusFilter]);
  const activityItems = records.filter((record) => matchesCalendarActivity(record, selectedDate, activityFilter));
  const visible = statusItems.filter((record) => matchesCalendarActivity(record, selectedDate, activityFilter));
  const entries = useMemo(() => buildCalendarEntries(statusItems, month, activityFilter), [statusItems, month, activityFilter]);

  return <div className="page-stack">
    <SectionIntro eyebrow="RESERVASI MASUK" title="Kelola reservasi pelanggan" text="Pilih tanggal dan jenis kegiatan untuk melihat jadwal serta kondisi kendaraan yang tercatat." />
    {!actualAvailable && <div className="notice reservation-calendar-alert" role="status">Kondisi sebenarnya belum tersedia. Jadwal reservasi tetap dapat dilihat.</div>}
    <div className="reservation-filter-block"><span className="section-label">JENIS KEGIATAN</span><div className="category-filters" role="tablist" aria-label="Jenis kegiatan reservasi">{reservationActivityFilters.map((item) => <button type="button" role="tab" aria-selected={activityFilter === item.key} key={item.key} className={`category-filter ${activityFilter === item.key ? 'active' : ''}`} onClick={() => setActivityFilter(item.key)}><span>{item.label}</span><strong>{statusItems.filter((record) => matchesCalendarActivity(record, selectedDate, item.key)).length}</strong></button>)}</div></div>
    <div className="reservation-filter-block"><span className="section-label">STATUS RESERVASI</span><div className="schedule-toolbar">
      <div className="category-filters" role="tablist" aria-label="Filter status reservasi">{reservationStatusFilters.filter((item) => item.key !== 'UNKNOWN' || statusFilter === 'UNKNOWN' || activityItems.some((record) => calendarReservationStatus(record).key === 'UNKNOWN')).map((item) => <button type="button" role="tab" aria-selected={statusFilter === item.key} key={item.key} className={`category-filter ${statusFilter === item.key ? 'active' : ''}`} onClick={() => setStatusFilter(item.key)}><span>{item.label}</span><strong>{item.key === 'ALL' ? activityItems.length : activityItems.filter((record) => calendarReservationStatus(record).key === item.key).length}</strong></button>)}</div>
      <button type="button" className="secondary-button schedule-calendar-toggle" aria-expanded={calendarOpen} aria-controls="reservation-calendar" onClick={() => setCalendarOpen(!calendarOpen)}>{calendarOpen ? 'Tutup kalender' : 'Lihat kalender'}</button>
    </div></div>
    <div className={`schedule-content reservation-calendar-layout ${calendarOpen ? 'has-calendar' : ''}`}>
      <div className="schedule-results">
        <div className="schedule-results-heading"><div><span className="section-label">DAFTAR RESERVASI</span><h3>{selectedDate ? `Kegiatan ${readableDay(selectedDate)}` : 'Semua tanggal'}</h3><p>Jadwal dan catatan sebenarnya mengikuti waktu Bali (WITA). Status menunjukkan kondisi terbaru.</p></div><div className="schedule-results-meta"><span className="soft-chip" aria-live="polite">{visible.length} reservasi</span>{selectedDate && <button type="button" className="text-button" onClick={() => setSelectedDate('')}>Semua tanggal</button>}</div></div>
        <div className="list-stack">{!reservations.length ? <EmptyState title="Belum ada reservasi" text="Reservasi pelanggan akan muncul di sini." /> : !visible.length ? <EmptyState title="Belum ada reservasi di pilihan ini" text="Pilih kegiatan, status, atau tanggal lain untuk melihat reservasi." /> : visible.map((record) => {
          const reservation = record.reservation;
          return <ReservationRow key={reservation.id} reservation={reservation} onDetail={setDetail} calendarInfo={{ labels: calendarDayLabels(record, selectedDate, activityFilter), summary: calendarActualSummary(record, readableDay), status: calendarReservationStatus(record) }} action={<>{reservation.status === 'CONFIRMED' && <button type="button" className="small-button primary" onClick={() => setSelected(reservation)}>Mulai serah terima</button>}{['PENDING_PAYMENT','CONFIRMED'].includes(reservation.status) && <button type="button" className="small-button danger" onClick={() => setFinance({ kind: 'CANCEL', target: reservation })}>Batalkan reservasi</button>}</>} />;
        })}</div>
      </div>
      {calendarOpen && <div id="reservation-calendar"><ScheduleCalendar month={month} setMonth={setMonth} selected={selectedDate} entries={entries} onSelect={(day) => setSelectedDate(day === selectedDate ? '' : day)} entryLabel="reservasi" calendarLabel="Kalender kegiatan reservasi" hint="Angka menunjukkan jumlah reservasi sesuai kegiatan dan status yang dipilih." /></div>}
    </div>
    {finance && <FinanceModal {...finance} onClose={() => setFinance(null)} onRefresh={onRefresh} onNotify={onNotify} />}
    {detail && <ReservationDetailDrawer reservation={detail} showCustomer onClose={() => setDetail(null)} />}
    {selected && <InspectionModal mode="BEFORE" target={{ reservation: selected }} onClose={() => setSelected(null)} onDone={() => { setSelected(null); onNotify('success', 'Serah terima dan pemeriksaan awal berhasil disimpan.'); onRefresh(); }} actor={actor} />}
  </div>;
}

function OperationsSchedulePage({ type, reservations, rentals, onRefresh, onNotify }) {
  const [selected, setSelected] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [section, setSection] = useState('SCHEDULE');
  const isHandover = type === 'HANDOVER';

  const completed = (result) => {
    const savedRental = result?.rental;
    const rental = savedRental?.id ? { ...selected, ...savedRental, vehicle: savedRental.vehicle || selected?.vehicle, customer: savedRental.customer || selected?.customer } : null;
    setSelected(null);
    setSection('HISTORY');
    onNotify('success', `${isHandover ? 'Pemeriksaan awal' : 'Pemeriksaan akhir'} tersimpan di riwayat.`);
    onRefresh();
    if (rental) setViewing(rental);
  };

  return <div className="page-stack">
    <SectionIntro eyebrow="PETUGAS RENTAL" title={isHandover ? 'Serah terima kendaraan' : 'Pengembalian kendaraan'} text={isHandover ? 'Lihat jadwal, catat kondisi awal, dan buka kembali hasil pemeriksaan.' : 'Lihat jadwal, periksa kondisi awal, lalu catat kondisi saat kendaraan kembali.'} />
    <OperationsSchedule type={type} reservations={reservations} rentals={rentals} section={section} onSectionChange={setSection} onStart={setSelected} onView={setViewing} />
    {selected && <InspectionModal mode={isHandover ? 'BEFORE' : 'AFTER'} target={isHandover ? { reservation: selected } : { rental: selected }} onClose={() => setSelected(null)} onDone={completed} />}
    {viewing && <InspectionComparisonDialog rental={viewing} onClose={() => setViewing(null)} />}
  </div>;
}

function CustomerRentalPage({ actor, rentals, tracking, onRefresh, onNotify }) {
  const [category, setCategory] = useState('SETTLEMENT');
  const categories = [
    { key: 'SETTLEMENT', label: 'Rental & penyelesaian', text: 'Denda, sengketa, dan pengembalian dana', count: rentals.length },
    { key: 'TRACKING', label: 'Pelacakan kendaraan', text: 'Lokasi kendaraan yang sedang disewa', count: tracking.length }
  ];

  return <div className="page-stack rental-workspace">
    <div className="category-tabs category-tabs--split" role="tablist" aria-label="Kategori rental">
      {categories.map((item) => <button key={item.key} type="button" role="tab" aria-selected={category === item.key} className={`category-tab ${category === item.key ? 'active' : ''}`} onClick={() => setCategory(item.key)}>
        <span className="category-tab-icon">{item.key === 'TRACKING' ? '⌁' : '◉'}</span>
        <span className="category-tab-copy"><strong>{item.label}</strong><small>{item.text}</small></span>
        <b>{item.count}</b>
      </button>)}
    </div>
    <div className="rental-workspace-content">
      {category === 'SETTLEMENT' ? <RentalFinancePage actor={actor} rentals={rentals} onRefresh={onRefresh} onNotify={onNotify} /> : <TrackingPage tracking={tracking} onRefresh={onRefresh} onNotify={onNotify} />}
    </div>
  </div>;
}

function AdminRentals(props) { return <RentalFinancePage {...props} />; }

function RentalFinancePage({ actor, rentals, onRefresh, onNotify }) {
  const [finance, setFinance] = useState(null);
  const [detail, setDetail] = useState(null);
  const [category, setCategory] = useState('ALL');
  const isCustomer = actor.role === 'CUSTOMER';
  const isAdmin = ['RENTAL_ADMIN','CENTRAL_ADMIN'].includes(actor.role);
  const rentalCategory = (rental) => {
    if (rental.status === 'COMPLETED') return 'COMPLETED';
    if (['ACTIVE', 'RENTED'].includes(rental.status)) return 'ACTIVE';
    return 'SETTLEMENT';
  };
  const filters = [
    { key: 'ALL', label: 'Semua rental' },
    { key: 'ACTIVE', label: 'Sedang berjalan' },
    { key: 'SETTLEMENT', label: 'Perlu penyelesaian' },
    { key: 'COMPLETED', label: 'Selesai' }
  ];
  const visibleRentals = rentals.filter((rental) => category === 'ALL' || rentalCategory(rental) === category);
  return <div className="page-stack rental-settlement-page"><SectionIntro eyebrow="PENYELESAIAN RENTAL" title={isCustomer ? 'Rental, denda dan pengembalian dana saya' : 'Pemeriksaan pengembalian dan penyelesaian sengketa'} text="Kelompokkan rental berdasarkan statusnya untuk melihat denda, sengketa, pelunasan, dan pengembalian dana dengan lebih terarah." />
    <div className="category-filters" role="tablist" aria-label="Filter status rental">
      {filters.map((item) => <button key={item.key} type="button" role="tab" aria-selected={category === item.key} className={`category-filter ${category === item.key ? 'active' : ''}`} onClick={() => setCategory(item.key)}><span>{item.label}</span><strong>{item.key === 'ALL' ? rentals.length : rentals.filter((rental) => rentalCategory(rental) === item.key).length}</strong></button>)}
    </div>
    {!rentals.length && <EmptyState title="Belum ada rental" text="Rental muncul setelah serah terima." />}
    {rentals.length > 0 && visibleRentals.length === 0 && <EmptyState title="Belum ada rental di kategori ini" text="Pilih kategori lain untuk melihat rental yang tersedia." />}
    {visibleRentals.map((rental) => <article className="panel rental-card" key={rental.id}>
      <div className="panel-heading"><div><h3>{rental.vehicle?.name || rental.id}</h3><p>{rental.customer?.name} · {formatDate(rental.startDate)}—{formatDate(rental.endDate)}</p></div><StatusBadge value={rental.status} /></div>
      <div className="rental-inspection-actions"><button className="small-button" onClick={() => setDetail(rental)}>Lihat detail rental</button><InspectionComparisonButton rental={rental} /></div>
      {rental.settlement && <div className="detail-pricing"><DetailPrice label="Deposit" value={rental.reservation?.depositAmount || 0} /><DetailPrice label="Total denda saat ini" value={rental.settlement.fineTotal} /><DetailPrice label="Deposit terpakai" value={rental.settlement.depositApplied} /><DetailPrice label="Selisih belum dibayar" value={rental.settlement.balanceDue} /><DetailPrice label="Sisa deposit untuk pengembalian dana" value={rental.settlement.refundAmount} /></div>}
      {(rental.fines || []).map((fine) => <div className="detail-section" key={fine.id}><strong>Denda {formatCurrency(fine.amount)} · {humanStatus(fine.status)}</strong><ul>{(fine.damageItems || []).map((item, i) => <li key={i}>{typeof item === 'string' ? item : `${item.label || item.name || item.description || item.type || 'Kerusakan'}: ${formatCurrency(item.amount)}`}</li>)}</ul>
        {isCustomer && rental.status === 'RETURN_PENDING_REVIEW' && !rental.finePayment && ['ISSUED','ADJUSTED'].includes(fine.status) && <button className="small-button" onClick={() => setFinance({ kind: 'DISPUTE', target: fine })}>Ajukan sengketa</button>}
        {(rental.disputes || []).filter((d) => d.fineId === fine.id).map((d) => <div className="notice" key={d.id}><strong>Sengketa: {humanStatus(d.status)}</strong><p>Alasan pelanggan: {d.reason}</p>{d.resolvedAt && <><p>Keputusan pengelola: {d.resolutionNotes}</p><p>{d.originalAmount != null && d.finalAmount != null ? `${formatCurrency(d.originalAmount)} → ${formatCurrency(d.finalAmount)}` : 'Nominal historis tidak tercatat'} · {formatDateTime(d.resolvedAt)}</p></>}{isAdmin && d.status === 'OPEN' && <button className="small-button primary" onClick={() => setFinance({ kind: 'RESOLVE', target: { ...d, fineAmount: fine.amount } })}>Putuskan sengketa</button>}</div>)}
      </div>)}
      {rental.finePayment && <div className="notice success">Pelunasan tercatat {formatCurrency(rental.finePayment.amount)} · {formatDateTime(rental.finePayment.paidAt)} · Bukti {rental.finePayment.id}</div>}
      {rental.settlement?.disputed && <p className="red-text">Sengketa terbuka: pembayaran selisih dan penutupan rental ditunda.</p>}
       {isCustomer && rental.settlement?.balanceDue > 0 && !rental.settlement.disputed && <button className="primary-button" onClick={() => setFinance({ kind: 'PAY_FINE', target: rental })}>Bayar selisih denda</button>}
      {isAdmin && rental.refund?.status === 'PENDING_CONFIRMATION' && <button className="primary-button" disabled={rental.settlement?.disputed || rental.settlement?.balanceDue > 0} onClick={() => setFinance({ kind: 'REFUND', target: rental })}>Periksa & setujui penyelesaian</button>}
      {isAdmin&&rental.refund?.provider==='INTERNAL_MANUAL'&&rental.refund?.status==='APPROVED'&&rental.refund.amount>0&&<button className="primary-button" onClick={()=>setFinance({kind:'REFUND_PAID',target:rental})}>Catat pengembalian dana deposit</button>}{rental.refund && <p>Pengembalian dana: {formatCurrency(rental.refund.amount)} · {rental.refund.provider==='INTERNAL_MANUAL'&&rental.refund.status==='APPROVED'?'Disetujui — menunggu pencatatan pengembalian':humanStatus(rental.refund.status)}</p>}
      {rental.vehicle?.repairRequired && <p className="red-text">Kendaraan perlu diperbaiki sebelum tersedia kembali.</p>}
    </article>)}
    {finance && <FinanceModal {...finance} onClose={() => setFinance(null)} onRefresh={onRefresh} onNotify={onNotify} />}
    {detail && <RentalDetailDrawer rental={detail} onClose={() => setDetail(null)} />}
  </div>;
}

function FinanceModal(props) { return props.kind==='PAY_FINE' ? <FineCheckout {...props} actor={{role:'CUSTOMER'}} /> : <FinanceActionModal {...props} />; }
function FinanceActionModal({ kind, target, onClose, onRefresh, onNotify }) {
  const dialogRef = useRef(null);
  const busyRef = useRef(false);
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    const controls = () => [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')];
    (controls()[0] || dialog).focus();
    const keydown = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); if (!busyRef.current) onClose(); }
      if (event.key !== 'Tab') return;
      const items = controls();
      const first = items[0]; const last = items[items.length - 1];
      if (!first) { event.preventDefault(); dialog.focus(); }
      else if (!dialog.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);

  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState('REJECTED');
  const [amount, setAmount] = useState(String(target.fineAmount || 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  busyRef.current = busy;
  const title = { REFUND_PAID:'Catat pembayaran pengembalian deposit', CANCEL: 'Batalkan reservasi', DISPUTE: 'Ajukan sengketa denda', RESOLVE: 'Putuskan sengketa', PAY_FINE: 'Pelunasan selisih denda', REFUND: 'Konfirmasi pengembalian dana dan penutupan' }[kind];
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    const endpoint = { REFUND_PAID:`/rentals/${target.id}/refund/paid`, CANCEL: `/reservations/${target.id}/cancel`, DISPUTE: `/fines/${target.id}/disputes`, RESOLVE: `/disputes/${target.id}/resolve`, PAY_FINE: `/rentals/${target.id}/fine-payments/simulate`, REFUND: `/rentals/${target.id}/refund/confirm` }[kind];
    const body = kind === 'RESOLVE' ? { decision, notes: reason, ...(decision === 'ADJUSTED' ? { amount: Number(amount) } : {}) } : kind==='REFUND_PAID' ? {reference:reason} : { reason };
    try {
      await api(endpoint, { method: 'POST', body: JSON.stringify(body) });
      onNotify('success', `${title} berhasil disimpan.`); await onRefresh(); onClose();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <div className="modal-backdrop"><section ref={dialogRef} tabIndex={-1} className="modal-card" role="dialog" aria-modal="true" aria-labelledby="finance-title" aria-busy={busy}><div className="drawer-header"><h3 id="finance-title">{title}</h3><button type="button" aria-label="Tutup" className="close-button" disabled={busy} onClick={onClose}>×</button></div>
    {error && <div className="notice danger" role="alert">{error}</div>}
    <form className="stack-form" onSubmit={submit}>
       {kind === 'CANCEL' && <p>Hanya dapat dilakukan sebelum serah terima. Pembayaran internal yang sudah lunas membuat permintaan pengembalian dana penuh; pengelola mencatat pengembaliannya di menu Transaksi. Jika belum dibayar, tidak ada pengembalian dana.</p>}
       {kind === 'RESOLVE' && <><p>Alasan pelanggan: {target.reason}. Denda awal {formatCurrency(target.fineAmount)}. Keputusan final dicatat bersama akun pengelola dan waktu keputusan.</p><label className="field"><span>Keputusan</span><select value={decision} disabled={busy} onChange={(e) => setDecision(e.target.value)}><option value="REJECTED">Tolak sengketa — pertahankan denda</option><option value="ACCEPTED">Terima sengketa — hapus denda</option><option value="ADJUSTED">Sesuaikan nominal denda</option></select></label>{decision === 'ADJUSTED' && <label className="field"><span>Denda akhir (Rp)</span><input type="number" min="0" max={target.fineAmount} step="1" value={amount} required disabled={busy} onChange={(e) => setAmount(e.target.value)} /></label>}<small>Penghapusan denda tidak menghapus kebutuhan perbaikan kendaraan.</small></>}
       {['CANCEL','DISPUTE','RESOLVE','REFUND_PAID'].includes(kind) && <label className="field"><span>{kind==='REFUND_PAID'?'Referensi pembayaran pengembalian dana':kind === 'RESOLVE' ? 'Alasan keputusan pengelola' : 'Alasan'}</span><textarea required maxLength={2000} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} /></label>}
       {kind === 'PAY_FINE' && <><p>Total denda {formatCurrency(target.settlement?.fineTotal)}, setelah deposit: bayar {formatCurrency(target.settlement?.balanceDue)} melalui simulasi pembayaran. Tidak ada uang nyata yang ditransfer.</p><label><input type="checkbox" required disabled={busy} /> Saya menyetujui denda final. Setelah dilunasi, denda ini tidak dapat disengketakan kembali.</label></>}
       {kind === 'REFUND' && <p>Pengembalian deposit {formatCurrency(target.settlement?.refundAmount)} akan disetujui untuk dicatat. Jika nominalnya lebih dari nol, rental menunggu pencatatan pembayaran pengembalian dana sebelum ditutup. Kendaraan rusak tetap berstatus perawatan sampai perbaikan selesai.</p>}
      <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Kembali</button><button className="primary-button" disabled={busy}>{busy ? 'Memproses...' : title}</button></div>
    </form>
  </section></div>;
}

function TrackingPage({ tracking, onRefresh, onNotify }) {
  const markers = tracking.filter((item) => item.latestLocation).map((item) => ({ latitude: item.latestLocation.latitude, longitude: item.latestLocation.longitude, label: item.vehicle.name, detail: `${item.customer?.name || ''} · ${formatDateTime(item.latestLocation.recordedAt)}` }));
  return <div className="page-stack tracking-page"><div className="section-split"><SectionIntro eyebrow="PELACAKAN LANGSUNG" title="Pelacakan kendaraan" text="Lokasi terakhir berasal dari GPS simulasi dan tersimpan sebagai riwayat." /><button className="secondary-button" onClick={onRefresh}>↻ Muat ulang lokasi</button></div><div className="tracking-layout"><div className="map-wrap tall"><MapPanel locations={markers} /><div className="map-floating"><span className="pulse-dot" /> Diperbarui otomatis setiap 10 detik</div></div><div className="tracking-list"><div className="section-label">RENTAL AKTIF</div>{tracking.length === 0 ? <EmptyState title="Belum ada kendaraan aktif" text="Lokasi akan muncul setelah serah terima." /> : tracking.map((item) => <div className="tracking-item" key={item.rentalId}><span className="live-indicator" /><div><strong>{item.vehicle.name}</strong><span>{item.customer?.name}</span><small>{item.latestLocation ? `${item.latestLocation.latitude.toFixed(4)}, ${item.latestLocation.longitude.toFixed(4)}` : 'Menunggu lokasi GPS'}</small></div><span className="tracking-time">{item.latestLocation ? formatDateTime(item.latestLocation.recordedAt) : '-'}</span></div>)}</div></div></div>;
}

function CentralOverview({ data, onNavigate }) {
  const { companies, customers, agreements, loadErrors = [] } = data;
  const value = (source, count) => loadErrors.some(error => error.startsWith(`${source}:`)) ? '—' : count;
  const waitingCustomers = customers.filter(customer => customer.verificationStatus === 'PENDING').length;
  const waitingAgreements = agreements.filter(agreement => agreement.workflowStage === 'WAITING_REVIEW' || agreement.onlineSimulation?.academicReview?.status === 'SUBMITTED').length;
  const cards = [
    ['Perusahaan rental', value('companies', companies.length), '◫'],
    ['Pelanggan menunggu verifikasi', value('customers', waitingCustomers), '◎'],
    ['Pelanggan terverifikasi', value('customers', customers.filter(customer => customer.verificationStatus === 'VERIFIED').length), '✓'],
    ['MoU aktif', value('agreements', agreements.filter(agreement => agreement.status === 'ACTIVE').length), '⌁']
  ];
  return <div className="page-stack">
    <section className="welcome-card"><div><span className="mini-kicker">PENGELOLAAN SISTEM</span><h2>Ringkasan Admin Pusat</h2><p>Kelola verifikasi pelanggan, perusahaan rental, dan kerja sama MoU.</p></div><div className="welcome-orb">TR</div></section>
    <div className="metric-grid">{cards.map(([label, count, icon]) => <div className="metric-card" key={label}><span className="metric-icon">{icon}</span><small>{label}</small><strong>{count}</strong><span className="metric-note">data terbaru</span></div>)}</div>
    <div className="panel"><div className="panel-heading"><div><span className="section-label">BAGI HASIL</span><h3>Pendapatan TransRent tercatat</h3></div></div><div className="revenue-summary"><div><span>Bagian TransRent · sepanjang waktu</span><strong>{loadErrors.some(error => error.startsWith('centralRevenue:')) || !data.centralRevenue ? '—' : formatCurrency(data.centralRevenue.platformAmount)}</strong></div></div><p className="panel-copy">Total bagian TransRent dari sewa dan denda yang sudah tercatat, termasuk penyesuaian pembatalan. Deposit tidak dipotong. Angka ini bukan bukti transfer; MoU lama tidak dihitung otomatis.</p>{loadErrors.some(error => error.startsWith('centralRevenue:')) && <p role="alert">Ringkasan belum dapat dimuat. Coba muat ulang.</p>}</div>
    <div className="panel"><div className="panel-heading"><div><span className="section-label">TINDAK LANJUT</span><h3>Yang perlu diperiksa</h3></div></div>
      <div className="document-row"><span className="document-icon">◎</span><div><strong>Verifikasi pelanggan</strong><small>{value('customers', waitingCustomers)} pelanggan menunggu verifikasi</small></div><button type="button" className="small-button" onClick={() => onNavigate('CUSTOMERS')}>Lihat pelanggan</button></div>
      <div className="document-row"><span className="document-icon">⌁</span><div><strong>Dokumen MoU</strong><small>{value('agreements', waitingAgreements)} MoU menunggu pemeriksaan</small></div><button type="button" className="small-button" onClick={() => onNavigate('AGREEMENTS')}>Lihat MoU</button></div>
    </div>
  </div>;
}

function OverviewPage({ actor, summary, reservations, revenueEntries, orderCount, loadErrors = [] }) {
  const revenueError = loadErrors.some(error => error.startsWith('revenueEntries:'));
  const rentalShare = revenueEntries?.reduce((sum, entry) => sum + entry.rentalAmount, 0);
  const cards = [['availableVehicles', 'Kendaraan tersedia', '▣'], ['pendingReservations', 'Reservasi menunggu', '▤'], ['activeRentals', 'Rental aktif', '◉'], ['maintenanceVehicles', 'Perlu perhatian', '✦']];
  return <div className="page-stack">
    <section className="welcome-card"><div><span className="mini-kicker">RINGKASAN OPERASIONAL</span><h2>Selamat datang, {actor.name?.split(' ')[0]}.</h2><p>Pantau kegiatan rental dan reservasi terbaru.</p></div><div className="welcome-orb">TR</div></section>
    <div className="metric-grid">{cards.map(([key, label, icon]) => <div className="metric-card" key={key}><span className="metric-icon">{icon}</span><small>{label}</small><strong>{summary?.[key] ?? 0}</strong><span className="metric-note">data terbaru</span></div>)}</div>
    {actor.role === 'RENTAL_ADMIN' && <div className="panel"><div className="panel-heading"><div><span className="section-label">PESANAN DAN PENDAPATAN</span><h3>Ringkasan usaha</h3></div></div><div className="revenue-summary"><div><span>Semua pesanan · sepanjang waktu</span><strong>{loadErrors.some(error => error.startsWith('orderCount:')) || orderCount == null ? '—' : orderCount}</strong></div><div><span>Bagian rental tercatat · sepanjang waktu</span><strong>{revenueError || rentalShare == null ? '—' : formatCurrency(rentalShare)}</strong></div></div><p className="panel-copy">Jumlah pesanan mencakup seluruh status, termasuk yang dibatalkan. Bagian rental berasal dari sewa dan denda yang tercatat pada MoU bagi hasil, setelah penyesuaian pembatalan. Deposit tidak dipotong; MoU lama tidak dihitung otomatis. Belum ada transfer otomatis.</p>{revenueError && <p role="alert">Pendapatan belum dapat dimuat. Coba muat ulang.</p>}</div>}
    <div className="panel"><div className="panel-heading"><div><span className="section-label">RESERVASI TERBARU</span><h3>Aktivitas terbaru</h3></div><span className="soft-chip">{reservations.length} total</span></div>{reservations.slice(0, 4).map((reservation) => <ReservationMini key={reservation.id} reservation={reservation} />)}{reservations.length === 0 && <EmptyState title="Belum ada aktivitas" text="Data akan muncul saat pelanggan mulai memesan." />}</div>
  </div>;
}

function ProfilePage({ actor }) {
  const isVerified = actor.verificationStatus === 'VERIFIED';
  const documentStatus = isVerified ? 'VERIFIED' : actor.verificationStatus;
  const documentLabel = (document) => document || (isVerified ? 'Diverifikasi oleh Admin Pusat' : 'Belum diunggah');
  const isCustomer = actor.role === 'CUSTOMER';
  return <div className="page-stack"><SectionIntro eyebrow="AKUN" title={isCustomer ? 'Profil pelanggan' : 'Profil akun'} text={isCustomer ? 'Data identitas digunakan untuk proses verifikasi dan reservasi.' : 'Informasi akun dan akses ruang kerja TransRent.'} /><div className="profile-layout"><div className="profile-card"><div className="profile-avatar">{actor.name?.slice(0, 1).toUpperCase()}</div><h3>{actor.name}</h3><span>{actor.email}</span><StatusBadge value={actor.verificationStatus} /><div className="profile-divider" /><div className="profile-detail"><small>Peran</small><strong>{roleLabels[actor.role]}</strong></div><div className="profile-detail"><small>Nomor telepon</small><strong>{actor.phone || '-'}</strong></div><div className="profile-detail"><small>Alamat</small><strong>{actor.address || '-'}</strong></div></div>{isCustomer ? <div className="panel"><div className="panel-heading"><div><span className="section-label">VERIFIKASI</span><h3>Status dokumen</h3></div><StatusBadge value={actor.verificationStatus} /></div><p className="panel-copy">Foto KTP/SIM masih berupa contoh dan belum diperiksa keasliannya. Persetujuan admin saat ini hanya mengaktifkan akun secara administratif.</p><div className="document-row"><span className="document-icon">▤</span><div><strong>KTP</strong><small>{documentLabel(actor.ktpDocument)}</small></div><StatusBadge value={documentStatus} /></div><div className="document-row"><span className="document-icon">▤</span><div><strong>SIM</strong><small>{documentLabel(actor.simDocument)}</small></div><StatusBadge value={documentStatus} /></div></div> : <div className="panel"><div className="panel-heading"><div><span className="section-label">AKSES RUANG KERJA</span><h3>Status akses akun</h3></div><StatusBadge value="VERIFIED" label="Aktif" /></div><p className="panel-copy">Akun ini terhubung ke ruang kerja {roleLabels[actor.role]}. Hak akses ditentukan oleh peran dan, jika berlaku, perusahaan rental yang terhubung.</p><div className="document-row"><span className="document-icon">◎</span><div><strong>Peran akun</strong><small>{roleLabels[actor.role]}</small></div><StatusBadge value="VERIFIED" label="Aktif" /></div></div>}</div></div>;
}

function CentralCustomers({ customers, runAction }) {
  const [detail, setDetail] = useState(null);
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase('id-ID');
  const searched = customers.filter(customer => [customer.name, customer.email, customer.phone].some(value => String(value || '').toLocaleLowerCase('id-ID').includes(search)));
  const options = [{key:'ALL',label:'Semua'}, {key:'PENDING',label:'Menunggu verifikasi'}, {key:'VERIFIED',label:'Terverifikasi'}, {key:'REJECTED',label:'Ditolak'}].map(item => ({...item, count:item.key === 'ALL' ? searched.length : searched.filter(customer => customer.verificationStatus === item.key).length}));
  const visible = category === 'ALL' ? searched : searched.filter(customer => customer.verificationStatus === category);
  return <div className="page-stack">
    <SectionIntro eyebrow="VERIFIKASI PUSAT" title="Periksa pelanggan" text="Kelola persetujuan akun pelanggan. Foto KTP/SIM masih berupa contoh dan belum diperiksa keasliannya." />
    <AdminSearch label="Cari pelanggan" placeholder="Cari nama, email, atau nomor telepon" value={query} onChange={setQuery} count={visible.length} noun="pelanggan" />
    <AdminCategories label="Filter status verifikasi pelanggan" options={options} selected={category} onChange={setCategory} />
    <div className="list-stack">{visible.map(customer => <div className="data-row detail-row" key={customer.id} onClick={event => {if (!hasInteractiveTarget(event)) setDetail(customer);}} onKeyDown={event => openDetailWithKeyboard(event, () => setDetail(customer))} role="button" tabIndex="0"><div className="row-main"><div className="avatar">{customer.name?.slice(0, 1)}</div><div><strong>{customer.name}</strong><span>{customer.email} · {customer.phone || '-'}</span><small>KTP: {customer.ktpNumber || '-'} · SIM: {customer.simNumber || '-'}</small></div></div><div className="row-side"><StatusBadge value={customer.verificationStatus} /><button type="button" className="small-button detail-button" onClick={() => setDetail(customer)}>Lihat detail</button>{customer.verificationStatus !== 'VERIFIED' && <button type="button" className="small-button primary" onClick={() => runAction(() => api(`/admin/customers/${customer.id}/verification`, {method:'PATCH',body:JSON.stringify({status:'VERIFIED'})}), `${customer.name} berhasil diverifikasi.`)}>Verifikasi</button>}</div></div>)}
      {visible.length === 0 && <EmptyState title={customers.length ? 'Pelanggan tidak ditemukan' : 'Belum ada pelanggan'} text={customers.length ? 'Coba ubah pencarian atau pilih status lain.' : 'Pelanggan baru akan muncul di sini.'} />}
    </div>{detail && <CustomerDetailDrawer customer={detail} onClose={() => setDetail(null)} />}
  </div>;
}


function CompaniesPage({ companies, onRefresh, onNotify, runAction }) {
  const [detail, setDetail] = useState(null);
  const [category, setCategory] = useState('ALL');
  const [query, setQuery] = useState('');
  const search = query.trim().toLocaleLowerCase('id-ID');
  const searched = companies.filter(company => [company.name, company.legalName].some(value => String(value || '').toLocaleLowerCase('id-ID').includes(search)));
  const options = [{key:'ALL',label:'Semua'}, {key:'ACTIVE',label:'Aktif'}, {key:'PENDING',label:'Menunggu persetujuan'}, {key:'SUSPENDED',label:'Ditangguhkan'}].map(item => ({...item, count:item.key === 'ALL' ? searched.length : searched.filter(company => company.status === item.key).length}));
  const visible = category === 'ALL' ? searched : searched.filter(company => company.status === category);
  const updateStatus = (company, status) => runAction(() => api(`/admin/companies/${company.id}`, {method:'PATCH',body:JSON.stringify({status})}), `${company.name} diperbarui menjadi ${status === 'ACTIVE' ? 'Aktif' : status === 'SUSPENDED' ? 'Ditangguhkan' : 'Menunggu persetujuan'}.`);
  return <div className="page-stack">
    <div className="section-split"><SectionIntro eyebrow="DAFTAR PERUSAHAAN" title="Perusahaan rental" text="Kelola perusahaan rental, status operasional, dan hubungan dengan pengelola rental." /><button type="button" className="primary-button" onClick={() => setDetail({create:true})}>+ Tambah perusahaan</button></div>
    <AdminSearch label="Cari perusahaan" placeholder="Cari nama perusahaan" value={query} onChange={setQuery} count={visible.length} noun="perusahaan" />
    <AdminCategories label="Filter status perusahaan" options={options} selected={category} onChange={setCategory} />
    <div className="company-grid">{visible.map(company => <article className="company-card detail-card" key={company.id} onClick={() => setDetail(company)} onKeyDown={event => openDetailWithKeyboard(event, () => setDetail(company))} role="button" tabIndex="0"><div className="company-symbol">{company.name.slice(0, 1)}</div><div><span className={`status-dot ${company.status === 'ACTIVE' ? 'active' : ''}`} /> {company.status === 'ACTIVE' ? 'Aktif' : company.status === 'PENDING' ? 'Menunggu persetujuan' : company.status === 'SUSPENDED' ? 'Ditangguhkan' : humanStatus(company.status)}</div><h3>{company.name}</h3><p>{company.description || 'Belum ada deskripsi perusahaan.'}</p><div className="company-meta"><span>{company.branches.length} cabang</span><span>Radius antar {company.deliveryRadiusKm} km</span></div><div className="branch-list"><span className={company.gpsAgreementStatus === 'ACTIVE' && company.gpsTrackingAllowed ? 'green-text' : 'red-text'}>⌁ MoU GPS {company.gpsAgreementStatus === 'ACTIVE' && company.gpsTrackingAllowed ? 'aktif' : company.gpsAgreementStatus ? humanAgreementStatus(company.gpsAgreementStatus) : 'belum ada'}</span>{company.branches.slice(0, 2).map(branch => <span key={branch.id}>⌖ {branch.name}</span>)}{company.branches.length > 2 && <span>+ {company.branches.length - 2} cabang lainnya di detail</span>}</div><div className="company-card-actions"><button type="button" className="small-button detail-card-action" onClick={event => {event.stopPropagation();setDetail(company);}}>Lihat detail</button><select aria-label={`Status ${company.name}`} value={company.status} onClick={event => event.stopPropagation()} onChange={event => {event.stopPropagation();updateStatus(company,event.target.value);}}><option value="PENDING">Menunggu persetujuan</option><option value="ACTIVE">Aktif</option><option value="SUSPENDED">Ditangguhkan</option></select></div></article>)}</div>
    {visible.length === 0 && <EmptyState title={companies.length ? 'Perusahaan tidak ditemukan' : 'Belum ada perusahaan rental'} text={companies.length ? 'Coba ubah pencarian atau pilih status lain.' : 'Tambahkan perusahaan rental pertama dari tombol di atas.'} />}
    {detail?.create && <CompanyOnboardingModal onClose={() => setDetail(null)} onRefresh={onRefresh} onNotify={onNotify} />}{detail && !detail.create && <CompanyDetailDrawer company={detail} onClose={() => setDetail(null)} />}
  </div>;
}


const mouCategory = (agreement) => agreement.status === 'ACTIVE' ? 'ACTIVE' : (['DRAFT','PENDING'].includes(agreement.status) && ['WAITING_OWNER','WAITING_REVIEW','REVISION_REQUIRED'].includes(agreement.workflowStage) ? 'REQUEST' : 'HISTORY');
const mouShareSummary = (agreement) => !agreement.revenueShareProposed
  ? 'Ketentuan bagi hasil belum tercatat pada MoU ini.'
  : `${agreement.documentMetadata?.shareTermsReviewed ? 'Tercatat pada MoU' : 'Diusulkan, menunggu pemeriksaan PDF final'}: rental 90% dan TransRent 10% dari sewa dan denda. Deposit jaminan tidak dipotong.`;
const mouStageLabel = (agreement) => {
  if (agreement.status === 'EXPIRED' && agreement.workflowStage === 'ACTIVE') return 'Masa berlaku berakhir';
  return ({ ACTIVE: 'Aktif', EXPIRED: 'Kedaluwarsa', REVOKED: 'Dicabut', ARCHIVED: 'Diarsipkan' })[agreement.workflowStage] || humanStatus(agreement.workflowStage);
};
const mouReason = (reason) => {
  if (!reason) return '';
  const match = /^Superseded by approved renewal\s+(.+)$/i.exec(reason);
  return match ? `Digantikan oleh perpanjangan ${match[1]}` : reason;
};

function AcademicMouStatus({ agreement, onSubmit, onApprove, busy }) {
  const draft = agreement?.onlineSimulation;
  if (!draft) return null;
  const state = draft.academicReview?.status;
  const label = state === 'APPROVED' ? 'Disetujui untuk simulasi' : state === 'SUBMITTED' ? 'Menunggu persetujuan simulasi' : 'Draf simulasi belum dikirim';
  return <div className="notice academic-mou-status" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
    <strong>Simulasi akademik · {label}</strong>
    <p>Hanya untuk pengujian. Persetujuan simulasi tidak mengaktifkan MoU resmi, izin GPS, atau bagi hasil.</p>
    {onSubmit && !state && <button type="button" className="secondary-button" disabled={busy} onClick={() => onSubmit(agreement)}>{busy ? 'Mengirim...' : 'Kirim simulasi ke Admin Pusat'}</button>}
    {onApprove && state === 'SUBMITTED' && <button type="button" className="primary-button" disabled={busy} onClick={() => onApprove(agreement)}>{busy ? 'Menyimpan...' : 'Setujui simulasi akademik'}</button>}
  </div>;
}

function OwnerMouPage({ actor, agreements, loadError, onRefresh, onNotify }) {
  const [online, setOnline] = useState(null);
  const [section, setSection] = useState('ACTIVE');
  const [step, setStep] = useState('ONLINE');
  const pending = agreements.filter((a) => mouCategory(a) === 'REQUEST');
  const active = agreements.filter((a) => mouCategory(a) === 'ACTIVE');
  const history = agreements.filter((a) => mouCategory(a) === 'HISTORY');
  const [selected, setSelected] = useState('');
  const selectedAgreement = pending.find((a) => a.id === selected);
  useEffect(() => { if (!pending.some((a) => a.id === selected)) setSelected(pending[0]?.id || ''); }, [agreements, selected]);
  const [file, setFile] = useState(null);
  const [stampType, setStampType] = useState('PHYSICAL');
  const [signedAt, setSignedAt] = useState(todayString());
  const [expiresAt, setExpiresAt] = useState(addDaysString(365));
  const [signed, setSigned] = useState(false);
  const [shareConfirmed, setShareConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [academicBusy, setAcademicBusy] = useState(false);
  const download = (path, name) => downloadFile(path, name).catch((error) => onNotify('danger', error.message));
  const sendAcademic = async (agreement) => {
    setAcademicBusy(true);
    try {
      await api(`/rental/gps-agreements/${agreement.id}/academic-submit`, { method:'POST', body:JSON.stringify({ receiptId:agreement.onlineSimulation.receiptId }) });
      await onRefresh(); onNotify('success','Simulasi dikirim untuk diperiksa Admin Pusat.');
    } catch (error) { onNotify('danger', error.message); }
    finally { setAcademicBusy(false); }
  };
  const submit = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      if (!file || file.size > 8 * 1024 * 1024) throw new Error('Pilih PDF final maksimal 8 MB.');
      await api(`/rental/gps-agreements/${selected}/document`, { method: 'POST', body: JSON.stringify({ documentDataUrl: await fileToDataUrl(file), stampType, signedAt, expiresAt, bothPartiesSigned: signed, shareTermsConfirmed: shareConfirmed }) });
      setFile(null); setSigned(false); setShareConfirmed(false); onNotify('success', 'MoU diunggah dan menunggu pemeriksaan Admin Pusat.'); await onRefresh();
    } catch (error) { onNotify('danger', error.message); }
    finally { setBusy(false); }
  };
  const cards = (items) => <div className="list-stack">{items.map((a) => <article className="panel" key={a.id}>
    <div className="panel-heading"><div><span className="section-label">MOU GPS</span><h3>{a.agreementNumber || 'Nomor belum tersedia'}</h3></div><StatusBadge value={a.status} label={humanAgreementStatus(a.status)} /></div>
    <div className="detail-grid"><DetailItem label="Tahap" value={mouStageLabel(a)} /><DetailItem label="Berlaku sampai" value={formatDate(a.expiresAt)} /><DetailItem label="Ditandatangani" value={formatDate(a.signedAt)} /><DetailItem label="Pelacakan GPS" value={a.gpsTrackingAllowed && a.status === 'ACTIVE' ? 'Diizinkan' : 'Tidak diizinkan'} /><div className="detail-item detail-item-wide"><span>Ketentuan bagi hasil</span><strong>{mouShareSummary(a)}</strong></div></div>
    {a.notes && <p className="panel-copy">Catatan Admin Pusat: {a.notes}</p>}{a.revisionReason && <p className="panel-copy">{mouReason(a.revisionReason)}</p>}
    <div className="inline-actions">{a.onlineSimulation && <button type="button" className="small-button" onClick={() => download(`/gps-agreements/${a.id}/online-simulation/document`, 'mou-online-draf.pdf')}>Unduh draf online</button>}{(a.documentVersions || []).map((v) => <button type="button" key={v.version} className="small-button" onClick={() => download(`/gps-agreements/${a.id}/document?version=${v.version}`, `mou-versi-${v.version + 1}.pdf`)}>Versi lama {v.version + 1}</button>)}{a.documentPath && <button type="button" className="small-button" onClick={() => download(`/gps-agreements/${a.id}/document`, 'mou-final.pdf')}>Unduh PDF final</button>}</div>
  </article>)}</div>;
  return <div className="page-stack">
    <SectionIntro eyebrow="MOU LAYANAN" title="MoU layanan GPS" text="Lihat MoU yang berlaku, tanggapi permintaan, dan periksa riwayat kerja sama." />{selectedAgreement?.revenueShareProposed && <div className="notice">Ketentuan bagi hasil untuk MoU baru: rental 90% dan TransRent 10% dari sewa dan denda. Deposit jaminan tidak dipotong. Pastikan ketentuan tersebut tercantum pada PDF final yang ditandatangani.</div>}
    {loadError && <div className="notice danger" role="alert">Daftar MoU gagal dimuat: {loadError}. <button type="button" className="small-button" onClick={onRefresh}>Muat ulang</button></div>}
    <div className="category-tabs category-tabs--triple" role="tablist" aria-label="Kategori MoU layanan">{[{key:'ACTIVE',label:'MoU aktif',text:'Kerja sama yang berlaku',items:active,icon:'✓'},{key:'REQUEST',label:'Permintaan',text:'MoU yang sedang diproses',items:pending,icon:'▤'},{key:'HISTORY',label:'Riwayat',text:'MoU berakhir atau dicabut',items:history,icon:'◷'}].map((item)=><button type="button" role="tab" aria-selected={section===item.key} className={`category-tab ${section===item.key?'active':''}`} key={item.key} onClick={()=>setSection(item.key)}><span className="category-tab-icon">{item.icon}</span><span className="category-tab-copy"><strong>{item.label}</strong><small>{item.text}</small></span><b>{item.items.length}</b></button>)}</div>
    {section === 'ACTIVE' && (active.length ? cards(active) : !loadError && <EmptyState title="Belum ada MoU yang aktif" text="MoU yang disetujui Admin Pusat akan tampil di sini." />)}
    {section === 'HISTORY' && (history.length ? cards(history) : !loadError && <EmptyState title="Belum ada riwayat MoU" text="MoU yang berakhir atau dicabut akan tampil di sini." />)}
    {section === 'REQUEST' && <div className="page-stack" style={{maxWidth:'none'}}>
      {!loadError && !pending.length && <div className="notice">Belum ada permintaan yang perlu diproses. Admin Pusat dapat mengirim permintaan MoU baru.</div>}
      {pending.length > 0 && <label className="field"><span>MoU untuk diproses</span><select value={selected} onChange={(event) => { setSelected(event.target.value); setFile(null); setSigned(false); setShareConfirmed(false); }}><option value="">Pilih permintaan</option>{pending.map((a) => <option key={a.id} value={a.id}>{a.agreementNumber} · {mouStageLabel(a)}</option>)}</select></label>}
      {selectedAgreement && <div className="notice"><strong>Tahap: {mouStageLabel(selectedAgreement)}</strong>{selectedAgreement.revisionReason && <p>Alasan perbaikan: {mouReason(selectedAgreement.revisionReason)}</p>}</div>}
      <div className="category-filters" role="tablist" aria-label="Langkah permintaan MoU">{[{key:'ONLINE',label:'Persetujuan online'},{key:'TEMPLATES',label:'Templat dokumen'},{key:'UPLOAD',label:'Unggah MoU final'}].map((item)=><button type="button" role="tab" aria-selected={step===item.key} className={`category-filter ${step===item.key?'active':''}`} key={item.key} onClick={()=>{setStep(item.key);setFile(null);}}>{item.label}</button>)}</div>
      {step === 'ONLINE' && <div className="panel"><div className="panel-heading"><div><span className="section-label">DRAF MOU</span><h3>Persetujuan online</h3></div></div><p className="panel-copy">Baca dan centang ketentuan untuk membuat draf. Draf ini tersimpan terpisah dari dokumen final yang ditandatangani.</p><button type="button" className="primary-button" disabled={!selectedAgreement || !!selectedAgreement.onlineSimulation || selectedAgreement.workflowStage === 'WAITING_REVIEW'} onClick={() => setOnline(selectedAgreement)}>Buka persetujuan online</button>{selectedAgreement?.onlineSimulation && <><p className="helper-text">Draf sudah dibuat dan dapat diunduh pada daftar MoU.</p><AcademicMouStatus agreement={selectedAgreement} onSubmit={sendAcademic} busy={academicBusy} /></>}</div>}
      {step === 'TEMPLATES' && <div className="two-column">{['fisik','digital'].map((type) => <article className="panel" key={type}><h3>Templat {type === 'fisik' ? 'meterai tempel' : 'e-Meterai'}</h3><p className="panel-copy">{type === 'fisik' ? 'Cetak, tanda tangani, tempel meterai asli, lalu pindai seluruh halaman.' : 'Gunakan tanda tangan elektronik dan e-Meterai melalui penyedia resmi.'}</p><div className="inline-actions">{['docx','pdf'].map((ext) => <button type="button" className="secondary-button" key={ext} onClick={() => download(`/mou/templates/mou-transrent-${type}.${ext}`, `mou-transrent-${type}.${ext}`)}>Unduh {ext.toUpperCase()}</button>)}</div></article>)}</div>}
      {step === 'UPLOAD' && <div className="panel maintenance-form-panel"><h3>Unggah MoU final</h3><p className="panel-copy">Unggah PDF yang sudah ditandatangani kedua pihak untuk diperiksa Admin Pusat.</p><form className="stack-form" onSubmit={submit}>
        <label className="field"><span>Jenis meterai</span><select value={stampType} onChange={(event) => setStampType(event.target.value)}><option value="PHYSICAL">Meterai tempel Rp10.000</option><option value="E_METERAI">e-Meterai Rp10.000</option></select></label>
        <div className="form-grid two"><Field label="Tanggal ditandatangani" type="date" value={signedAt} onChange={setSignedAt} required /><Field label="Berlaku sampai" type="date" value={expiresAt} onChange={setExpiresAt} required /></div>
        <label className="field"><span>PDF final, maksimal 8 MB</span><input type="file" accept="application/pdf,.pdf" required onChange={(event) => setFile(event.target.files?.[0] || null)} /></label>
        <label><input type="checkbox" checked={signed} required onChange={(event) => setSigned(event.target.checked)} /> Dokumen lengkap, ditandatangani kedua pihak, dan dibubuhi meterai asli.</label><label><input type="checkbox" checked={shareConfirmed} required onChange={(event) => setShareConfirmed(event.target.checked)} /> PDF final mencantumkan bagi hasil rental 90% dan TransRent 10% dari sewa dan denda; deposit jaminan tidak dipotong.</label><button className="primary-button" disabled={busy || !selectedAgreement || selectedAgreement.workflowStage === 'WAITING_REVIEW'}>{busy ? 'Mengunggah...' : 'Kirim untuk pemeriksaan'}</button>
        {selectedAgreement?.workflowStage === 'WAITING_REVIEW' && <p className="helper-text">Dokumen sedang diperiksa Admin Pusat.</p>}
      </form></div>}
      {pending.length > 0 && cards(pending)}
    </div>}
    {online && <OnlineMouModal agreement={online} actor={actor} onClose={() => setOnline(null)} onCompleted={async (downloadError) => { setOnline(null); onNotify(downloadError ? 'danger' : 'success', downloadError ? `Draf MoU tersimpan; unduh ulang dari daftar MoU. ${downloadError}` : 'Draf MoU dibuat dan diunduh. MoU resmi tetap menunggu dokumen final.'); await onRefresh(); }} />}
  </div>;
}

function GpsAgreementsPage({ agreements, companies, onRefresh, onNotify, runAction }) {
  const [detail, setDetail] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [category, setCategory] = useState('ALL');
  const [review,setReview]=useState(null);const [reviewReason,setReviewReason]=useState('');
  const [academicBusy,setAcademicBusy]=useState(false);
  const approveAcademic=async agreement=>{setAcademicBusy(true);try{await api(`/admin/gps-agreements/${agreement.id}/academic-approve`,{method:'POST',body:JSON.stringify({receiptId:agreement.onlineSimulation.receiptId})});await onRefresh();onNotify('success','Simulasi akademik disetujui. Status MoU resmi tidak berubah.');}catch(error){onNotify('danger',error.message);}finally{setAcademicBusy(false);}};
  const statusOptions = ['ACTIVE','EXPIRED','REVOKED'];
  const activeCount = agreements.filter((agreement) => mouCategory(agreement) === 'ACTIVE').length;
  const pendingCount = agreements.filter((agreement) => mouCategory(agreement) === 'REQUEST').length;
  const attentionCount = agreements.filter((agreement) => mouCategory(agreement) === 'HISTORY').length;
  const categories = [{key:'ALL',label:'Semua'},{key:'ACTIVE',label:'Aktif'},{key:'REQUEST',label:'Dalam proses'},{key:'HISTORY',label:'Riwayat'}];
  const visibleAgreements = category === 'ALL' ? agreements : agreements.filter((item) => mouCategory(item) === category);

  const updateStatus = (agreement, status, gpsTrackingAllowed = status === 'ACTIVE') => {
       if (status === 'ACTIVE' && !window.confirm(agreement.revenueShareProposed ? 'Saya telah memeriksa PDF final dan memastikan isinya mencantumkan bagi hasil 90% untuk rental dan 10% untuk TransRent dari sewa dan denda, tanpa memotong deposit. Saya juga telah memeriksa tanda tangan, meterai, dan masa berlaku. Aktifkan MoU ini?' : 'Saya sudah memeriksa PDF final, kewenangan dan tanda tangan kedua pihak, meterai asli, serta masa berlaku. Aktifkan MoU ini?')) return;
       const reason=['REVOKED','EXPIRED'].includes(status)?window.prompt('Alasan pencabutan atau perubahan masa berlaku:'):null; if(['REVOKED','EXPIRED'].includes(status)&&!reason?.trim())return;
    setDetail(null);
    runAction(
      () => api(`/admin/gps-agreements/${agreement.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason, gpsTrackingAllowed, reviewed: status === 'ACTIVE', shareTermsReviewed: status === 'ACTIVE' && agreement.revenueShareProposed, reviewedSha256: agreement.documentMetadata?.sha256 })
      }),
       `${agreement.companyName || 'MoU'} diperbarui menjadi ${humanAgreementStatus(status)}.`
    );
  };

   return <div className="page-stack"><div className="section-split"><SectionIntro eyebrow="MANAJEMEN MOU GPS" title="Manajemen MoU GPS" text="Kirim permintaan MoU kepada pemilik rental, lalu periksa dokumen final dan izin GPS." /><button type="button" className="primary-button" onClick={() => setShowCreate(true)} disabled={companies.length === 0}>+ Kirim permintaan MoU</button></div><div className="metric-grid agreement-metrics"><article className="metric-card"><span className="metric-icon">⌁</span><small>Total MoU</small><strong>{agreements.length}</strong><span className="metric-note">seluruh perusahaan</span></article><article className="metric-card"><span className="metric-icon">✓</span><small>MoU aktif</small><strong>{activeCount}</strong><span className="metric-note">status aktif</span></article><article className="metric-card"><span className="metric-icon">◌</span><small>Perlu pemeriksaan</small><strong>{pendingCount}</strong><span className="metric-note">konsep atau menunggu</span></article><article className="metric-card"><span className="metric-icon">!</span><small>Perlu perhatian</small><strong>{attentionCount}</strong><span className="metric-note">berakhir, dicabut, atau diarsipkan</span></article></div><div className="category-filters" role="tablist" aria-label="Kategori MoU GPS">{categories.map(item=><button type="button" role="tab" aria-selected={category===item.key} className={`category-filter ${category===item.key?'active':''}`} key={item.key} onClick={()=>setCategory(item.key)}><span>{item.label}</span><strong>{item.key==='ALL'?agreements.length:agreements.filter(a=>mouCategory(a)===item.key).length}</strong></button>)}</div><div className="agreement-grid">{visibleAgreements.map((agreement) => <article className="agreement-card detail-card" key={agreement.id} onClick={() => setDetail(agreement)} onKeyDown={(event) => openDetailWithKeyboard(event, () => setDetail(agreement))} role="button" tabIndex="0"><div className="agreement-card-top"><div><span className="section-label">MOU GPS</span><h3>{agreement.companyName || 'Perusahaan belum tersedia'}</h3></div><StatusBadge value={agreement.status} label={humanAgreementStatus(agreement.status)} /></div><div className="notice"><strong>Tahap: {mouStageLabel(agreement)}</strong>{agreement.revisionReason&&<p>{mouReason(agreement.revisionReason)}</p>}{agreement.workflowStage==='WAITING_REVIEW'&&<button type="button" className="small-button" onClick={event=>{event.stopPropagation();setReview(agreement);setReviewReason('');}}>Minta perbaikan</button>}</div><AcademicMouStatus agreement={agreement} onApprove={approveAcademic} busy={academicBusy} /><div className="agreement-number">{agreement.agreementNumber || 'Nomor MoU belum tersedia'}</div><div className="agreement-meta"><div><span>Ditandatangani</span><strong>{formatDate(agreement.signedAt)}</strong></div><div><span>Berlaku sampai</span><strong>{formatDate(agreement.expiresAt)}</strong></div><span className={`agreement-gps ${agreement.gpsTrackingAllowed ? '' : 'off'}`}>⌁ Pelacakan GPS {agreement.gpsTrackingAllowed ? 'diizinkan' : 'belum diizinkan'}</span></div><div className="agreement-card-footer">{agreement.onlineSimulation && <button type="button" className="small-button" onClick={(event) => { event.stopPropagation(); downloadFile(`/gps-agreements/${agreement.id}/online-simulation/document`, "mou-online-draf.pdf").catch((error) => onNotify("danger", error.message)); }}>Unduh draf online</button>}{agreement.documentPath && <button type="button" className="small-button" onClick={(event) => { event.stopPropagation(); downloadFile(`/gps-agreements/${agreement.id}/document`, "mou-final.pdf").catch((error) => onNotify("danger", error.message)); }}>Unduh PDF final</button>}<button type="button" className="small-button detail-card-action" onClick={(event) => { event.stopPropagation(); setDetail(agreement); }}>Lihat detail</button><select aria-label={`Status MoU ${agreement.companyName || ''}`} value={agreement.status} onClick={(event) => event.stopPropagation()} onChange={(event) => { event.stopPropagation(); updateStatus(agreement, event.target.value); }}>{[...new Set([agreement.status,...statusOptions.filter(status=>agreement.workflowStage==='WAITING_REVIEW'?true:agreement.status==='ACTIVE'?status!=='ACTIVE':false)])].map((status) => <option key={status} value={status}>{agreementStatusLabels[status]}</option>)}</select></div></article>)}{visibleAgreements.length === 0 && <EmptyState title="Belum ada MoU di kategori ini" text="Pilih kategori lain atau kirim permintaan MoU baru." />}</div>{detail && <GpsAgreementDetailDrawer agreement={detail} onClose={() => setDetail(null)} onStatusChange={updateStatus} />}{review&&<div className="modal-backdrop"><section className="modal-card" role="dialog" aria-modal="true" aria-label="Alasan perbaikan MoU"><h3>Minta perbaikan MoU</h3><form className="stack-form" onSubmit={async e=>{e.preventDefault();try{await api(`/admin/gps-agreements/${review.id}`,{method:'PATCH',body:JSON.stringify({decision:'REVISION_REQUIRED',reason:reviewReason})});setReview(null);await onRefresh();}catch(err){onNotify('danger',err.message);}}}><label className="field"><span>Alasan perbaikan</span><textarea required maxLength={2000} value={reviewReason} onChange={e=>setReviewReason(e.target.value)} /></label><button className="primary-button">Kirim permintaan perbaikan</button><button type="button" className="secondary-button" onClick={()=>setReview(null)}>Batal</button></form></section></div>}{showCreate && <GpsAgreementCreateModal companies={companies} onClose={() => setShowCreate(false)} onRefresh={onRefresh} onNotify={onNotify} />}</div>;
}

function CompanyOnboardingModal({ onClose, onRefresh, onNotify }) {
  const [checkpoint]=useState(()=>{try{return JSON.parse(localStorage.getItem('transrent.onboarding')||'null')||{creationKey:crypto.randomUUID()};}catch{return {creationKey:crypto.randomUUID()};}});
  const [form, setForm] = useState(checkpoint.form||{ name: '', legalName: '', email: '', phone: '', description: '', adminName: '', adminEmail: '', notes: '' });
  const [companyId, setCompanyId] = useState(checkpoint.companyId||null);
  const [agreementCreated, setAgreementCreated] = useState(checkpoint.agreementCreated||false);
  const [invitationSent, setInvitationSent] = useState(checkpoint.invitationSent||false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(()=>{localStorage.setItem('transrent.onboarding',JSON.stringify({...checkpoint,companyId,form,agreementCreated,invitationSent}));},[checkpoint,companyId,form,agreementCreated,invitationSent]);
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      let company = companyId ? { id: companyId } : null;
      if (!company) {
        const response = await api('/admin/companies', { method: 'POST', body: JSON.stringify({ creationKey:checkpoint.creationKey,name: form.name, legalName: form.legalName, email: form.email, phone: form.phone, description: form.description }) });
        company = response.company;
        setCompanyId(company.id);
      }
      let agreement = null;
      if (!agreementCreated) {
        const agreementResponse = await api(`/admin/companies/${company.id}/agreements`, { method: 'POST', body: JSON.stringify({ notes: form.notes }) });
        agreement = agreementResponse.agreement;
        setAgreementCreated(true);
      }
      let invitation = null;
      if (form.adminEmail && !invitationSent) {
        const response = await api(`/admin/companies/${company.id}/admin-invite`, { method: 'POST', body: JSON.stringify({ name: form.adminName, email: form.adminEmail }) });
        invitation = response.invitation;
        setInvitationSent(true);
      }
      await onRefresh();
      const inviteMessage = invitation?.temporaryPassword ? ` Password demo sementara: ${invitation.temporaryPassword}` : '';
       onNotify('success', `Perusahaan ${form.name || 'rental'} berhasil dibuat. MoU ${agreement?.agreementNumber || 'otomatis'} dikirim sebagai permintaan yang menunggu pemeriksaan.${form.adminEmail ? ` Undangan dikirim ke ${form.adminEmail}.` : ''}${inviteMessage}`);
      localStorage.removeItem('transrent.onboarding');onClose();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  };

  return <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="modal-card wide-modal"><div className="drawer-header"><div><span className="section-label">PERUSAHAAN RENTAL BARU</span><h3>Tambah perusahaan rental</h3><p>Perusahaan dibuat dengan status menunggu persetujuan Admin Pusat.</p></div><button type="button" className="close-button" onClick={onClose}>×</button></div>{error && <div className="notice danger">{error}</div>}<form className="stack-form" onSubmit={submit}><div className="onboarding-section"><div className="onboarding-heading"><span className="section-label">01 · PROFIL PERUSAHAAN</span><small>Data dasar perusahaan rental</small></div><div className="form-grid two"><Field label="Nama perusahaan" value={form.name} onChange={(value) => update('name', value)} required /><Field label="Nama legal" value={form.legalName} onChange={(value) => update('legalName', value)} /></div><div className="form-grid two"><Field label="Email perusahaan" type="email" value={form.email} onChange={(value) => update('email', value)} /><Field label="Nomor telepon" value={form.phone} onChange={(value) => update('phone', value)} /></div><Field label="Deskripsi" value={form.description} onChange={(value) => update('description', value)} /></div><div className="onboarding-section"><div className="onboarding-heading"><span className="section-label">02 · PENGELOLA RENTAL</span><small>Opsional, bisa diundang setelah perusahaan dibuat</small></div><div className="form-grid two"><Field label="Nama penanggung jawab" value={form.adminName} onChange={(value) => update('adminName', value)} /><Field label="Email undangan" type="email" value={form.adminEmail} onChange={(value) => update('adminEmail', value)} /></div><p className="helper-text">Admin Pusat tidak membuat kata sandi. Sistem mengirim undangan dan pengelola rental membuat kata sandinya sendiri.</p></div><div className="onboarding-section"><div className="onboarding-heading"><span className="section-label">03 · PERMINTAAN MOU</span><small>Nomor dibuat otomatis oleh sistem</small></div><div className="agreement-auto-number"><span>Nomor MoU</span><strong>Otomatis saat disimpan</strong></div><p className="helper-text">Permintaan akan muncul di menu MoU layanan milik pengelola rental. Pemilik melengkapi persetujuan atau mengunggah PDF final; Admin Pusat memeriksanya setelah itu.</p><Field label="Catatan permintaan MoU" value={form.notes} onChange={(value) => update('notes', value)} /></div><div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Batal</button><button className="primary-button" disabled={busy}>{busy ? 'Menyimpan...' : companyId ? 'Lanjutkan pengaturan' : 'Buat perusahaan'}</button></div></form></section></div>;
}

function GpsAgreementCreateModal({ companies, onClose, onRefresh, onNotify }) {
  const [companyId, setCompanyId] = useState(companies[0]?.id || '');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await api(`/admin/companies/${companyId}/agreements`, { method: 'POST', body: JSON.stringify({ notes }) });
      await onRefresh();
       onNotify('success', `Permintaan MoU ${response.agreement?.agreementNumber || ''} dikirim ke menu MoU layanan perusahaan rental.`);
      onClose();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <div className="modal-backdrop" onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}><section className="modal-card wide-modal" role="dialog" aria-modal="true" aria-labelledby="mou-request-title">
     <div className="drawer-header"><div><span className="section-label">PERMINTAAN MOU</span><h3 id="mou-request-title">Kirim permintaan MoU</h3><p>Pemilik rental melengkapi MoU melalui menu MoU layanan. Admin Pusat memeriksa dokumen final yang diterima.</p></div><button type="button" className="close-button" aria-label="Tutup" disabled={busy} onClick={onClose}>x</button></div>
    {error && <div className="notice danger" role="alert">{error}</div>}
    <form className="stack-form" onSubmit={submit}>
      <label className="field"><span>Perusahaan tujuan</span><select required value={companyId} disabled={busy} onChange={(event) => setCompanyId(event.target.value)}>{companies.map((company) => <option key={company.id} value={company.id}>{company.name} - {humanStatus(company.status)}</option>)}</select></label>
      <div className="agreement-auto-number"><span>Nomor permintaan MoU</span><strong>Dibuat otomatis saat dikirim</strong></div>
      <label className="field"><span>Catatan untuk pemilik rental</span><textarea value={notes} maxLength={2000} disabled={busy} onChange={(event) => setNotes(event.target.value)} placeholder="Contoh: Mohon lengkapi persetujuan MoU layanan TransRent." /></label>
       <p className="helper-text">Permintaan masuk dengan status menunggu pemeriksaan. Tanggal tanda tangan, masa berlaku, dan PDF final dilengkapi oleh pemilik rental. Pengiriman berlangsung melalui aplikasi.</p>
      <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Batal</button><button className="primary-button" disabled={busy || !companyId}>{busy ? 'Mengirim...' : 'Kirim permintaan'}</button></div>
    </form>
  </section></div>;
}

function FleetPage({ fleet, actor, companies, onRefresh, onNotify }) {
  const [detailId, setDetailId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('ACTIVE');
  const [master, setMaster] = useState({ branches: [], devices: [], vehicles: [] });
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const loadMaster = useCallback(async () => {
    try { setMaster(await api('/admin/master')); setLoadError(''); }
    catch (error) { setLoadError(error.message); }
  }, []);
  useEffect(() => { loadMaster(); }, [loadMaster]);
  const detail = fleet.find((vehicle) => vehicle.id === detailId);
  const filters = [
    { key: 'ACTIVE', label: 'Armada aktif', match: (v) => v.status !== 'INACTIVE' },
    { key: 'AVAILABLE', label: 'Tersedia', match: (v) => v.status === 'AVAILABLE' },
    { key: 'BUSY', label: 'Sedang digunakan / dirawat', match: (v) => !['AVAILABLE','INACTIVE'].includes(v.status) },
    { key: 'INACTIVE', label: 'Tidak aktif', match: (v) => v.status === 'INACTIVE' }
  ];
  const visible = fleet.filter(filters.find((item) => item.key === filter).match);
  const refresh = async () => { await Promise.all([onRefresh(), loadMaster()]); };
  const savePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !detail) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      onNotify('danger', 'Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 2 MB.'); return;
    }
    setBusy(true);
    try {
      await api(`/admin/vehicles/${detail.id}/photo`, { method: 'PUT', body: JSON.stringify({ image: await fileToDataUrl(file) }) });
      await refresh();
      onNotify('success', 'Foto kendaraan berhasil diperbarui.');
    } catch (error) { onNotify('danger', error.message); }
    finally { setBusy(false); }
  };
  const archive = async () => {
    if (!detail || !window.confirm(`Hapus ${detail.name} dari armada aktif? Riwayat transaksi tetap tersimpan dan kendaraan dapat diaktifkan kembali.`)) return;
    setBusy(true);
    try {
      await api(`/admin/vehicles/${detail.id}`, { method: 'DELETE' });
      setDetailId(null); await refresh(); onNotify('success', 'Kendaraan dipindahkan ke armada tidak aktif.');
    } catch (error) { onNotify('danger', error.message); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    if (!detail) return;
    const payload = { companyId: detail.companyId, branchId: detail.branchId, gpsDeviceId: detail.gpsDeviceId || '', name: detail.name, plateNumber: detail.plateNumber, type: detail.type, transmission: detail.transmission, seats: detail.seats, year: detail.year, pricePerDay: detail.pricePerDay, deposit: detail.deposit, status: 'AVAILABLE' };
    setBusy(true);
    try {
      await api(`/admin/master/vehicles/${detail.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      await refresh(); onNotify('success', 'Kendaraan berhasil diaktifkan kembali.');
    } catch (error) { onNotify('danger', error.message); }
    finally { setBusy(false); }
  };
  return <div className="page-stack">
    <div className="section-split"><SectionIntro eyebrow="KENDALI ARMADA" title="Armada dan kesiapan GPS" text="Kelola kendaraan dan foto. Kendaraan tanpa GPS siap belum dapat dipesan." /><button type="button" className="primary-button" onClick={() => setEditing('NEW')}>+ Tambah armada</button></div>
    {loadError && <div className="notice danger" role="alert">Data cabang dan GPS belum dapat dimuat: {loadError} <button type="button" className="small-button" onClick={loadMaster}>Coba lagi</button></div>}
    <div className="category-filters" role="tablist" aria-label="Filter armada">{filters.map((item) => <button type="button" role="tab" aria-selected={item.key === filter} key={item.key} className={`category-filter ${item.key === filter ? 'active' : ''}`} onClick={() => setFilter(item.key)}><span>{item.label}</span><strong>{fleet.filter(item.match).length}</strong></button>)}</div>
    {!visible.length ? <EmptyState title="Belum ada kendaraan di kategori ini" text="Pilih kategori lain atau tambahkan kendaraan." /> : <div className="fleet-grid">{visible.map((vehicle) => <article className="fleet-card detail-card" key={vehicle.id} onClick={() => setDetailId(vehicle.id)} onKeyDown={(event) => openDetailWithKeyboard(event, () => setDetailId(vehicle.id))} role="button" tabIndex="0"><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div className="fleet-card-copy"><div className="fleet-card-top"><span className="vehicle-type">{vehicle.type === 'CAR' ? 'MOBIL' : 'MOTOR'}</span><StatusBadge value={vehicle.status} /></div><h3>{vehicle.name}</h3><p>{vehicle.company?.name || '-'} · {vehicle.branch?.name || '-'}</p><div className="fleet-meta"><span>GPS <b className={vehicle.gpsStatus === 'READY' ? 'green-text' : 'red-text'}>{humanStatus(vehicle.gpsStatus)}</b></span><span>{vehicle.plateNumber}</span>{vehicle.repairRequired && <strong className="red-text">Perlu perbaikan</strong>}</div><button type="button" className="small-button detail-card-action" onClick={(event) => { event.stopPropagation(); setDetailId(vehicle.id); }}>Lihat detail</button></div></article>)}</div>}
    {detail && <FleetDetailDrawer vehicle={detail} gpsCode={master.devices.find((device) => device.id === detail.gpsDeviceId)?.deviceCode} onClose={() => setDetailId(null)} actions={<div className="fleet-detail-actions"><button type="button" className="primary-button" disabled={busy || !!loadError} onClick={() => { setEditing(detail); setDetailId(null); }}>Ubah data</button><label className="secondary-button fleet-photo-button">{busy ? 'Memproses...' : 'Tambah / ganti foto'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={savePhoto} /></label>{detail.status === 'INACTIVE' ? <button type="button" className="secondary-button" disabled={busy} onClick={restore}>Aktifkan kembali</button> : <button type="button" className="small-button danger" disabled={busy} onClick={archive}>Hapus armada</button>}<p className="helper-text">Foto maksimal 2 MB. Kendaraan yang dihapus tetap tersimpan dalam riwayat dan dapat diaktifkan kembali.</p></div>} />}
    {editing && <FleetForm vehicle={editing === 'NEW' ? null : editing} actor={actor} companies={companies} master={master} onClose={() => setEditing(null)} onSaved={async (photoError) => { setEditing(null); await refresh(); onNotify(photoError ? 'danger' : 'success', photoError ? `Kendaraan tersimpan, tetapi foto belum tersimpan: ${photoError}. Tambahkan lagi dari detail armada.` : 'Data armada berhasil disimpan.'); }} />}
  </div>;
}

function MaintenancePage({ maintenance, fleet, runAction }) {
  const availableFleet = fleet.filter((vehicle) => vehicle.status !== 'INACTIVE');
  const [vehicleId, setVehicleId] = useState(availableFleet[0]?.id || '');
  const [title, setTitle] = useState('');
  const [type, setType] = useState('SERVICE');
  const [scheduledDate, setScheduledDate] = useState(todayString());
  const [scheduledTime, setScheduledTime] = useState('09:00');
  const [section, setSection] = useState('LIST');
  const [filter, setFilter] = useState('ALL');
  const [month, setMonth] = useState(todayString().slice(0, 7));
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const filters = [
    { key: 'ALL', label: 'Semua' }, { key: 'SCHEDULED', label: 'Terjadwal' },
    { key: 'IN_PROGRESS', label: 'Sedang dikerjakan' }, { key: 'COMPLETED', label: 'Selesai' },
    { key: 'CANCELLED', label: 'Dibatalkan' }
  ];
  const statusItems = filter === 'ALL' ? maintenance : maintenance.filter((item) => item.status === filter);
  const visible = statusItems.filter((item) => !selectedDate || scheduleDay(item.scheduledAt) === selectedDate).slice().sort((a,b) => (b.scheduledAt || '').localeCompare(a.scheduledAt || ''));
  const lifecycleAction = (item) => {
    if (item.status === 'SCHEDULED') return <><button type="button" className="small-button" onClick={() => runAction(() => api(`/maintenance/${item.id}/start`, { method: 'POST' }), 'Perawatan dimulai.')}>Mulai</button><button type="button" className="small-button danger" onClick={() => runAction(() => api(`/maintenance/${item.id}/cancel`, { method: 'POST' }), 'Perawatan dibatalkan.')}>Batalkan</button></>;
    if (item.status === 'IN_PROGRESS') return <><button type="button" className="small-button primary" onClick={() => runAction(() => api(`/maintenance/${item.id}/complete`, { method: 'POST' }), 'Perawatan selesai.')}>Selesai</button><button type="button" className="small-button danger" onClick={() => runAction(() => api(`/maintenance/${item.id}/cancel`, { method: 'POST' }), 'Perawatan dibatalkan.')}>Batalkan</button></>;
    return null;
  };
  return <div className="page-stack">
    <SectionIntro eyebrow="PERAWATAN ARMADA" title="Perawatan kendaraan" text="Pantau jadwal, pekerjaan yang sedang berjalan, dan riwayat perawatan kendaraan." />
    <div className="category-tabs category-tabs--split" role="tablist" aria-label="Bagian perawatan">
      <button type="button" role="tab" aria-selected={section === 'LIST'} className={`category-tab ${section === 'LIST' ? 'active' : ''}`} onClick={() => setSection('LIST')}><span className="category-tab-icon">▤</span><span className="category-tab-copy"><strong>Daftar perawatan</strong><small>Jadwal dan riwayat pekerjaan</small></span><b>{maintenance.length}</b></button>
      <button type="button" role="tab" aria-selected={section === 'NEW'} className={`category-tab ${section === 'NEW' ? 'active' : ''}`} onClick={() => setSection('NEW')}><span className="category-tab-icon">＋</span><span className="category-tab-copy"><strong>Jadwalkan perawatan</strong><small>Tambah pekerjaan kendaraan</small></span></button>
    </div>
    {section === 'NEW' ? <div className="panel maintenance-form-panel"><div className="panel-heading"><div><span className="section-label">PEKERJAAN BARU</span><h3>Jadwalkan perawatan</h3></div></div>
      <form className="stack-form" onSubmit={async (event) => { event.preventDefault(); if (saving) return; setSaving(true); const scheduledAt = new Date(`${scheduledDate}T${scheduledTime}:00+08:00`).toISOString(); const saved = await runAction(() => api('/maintenance', { method: 'POST', body: JSON.stringify({ vehicleId, title, type, scheduledAt }) }), 'Perawatan berhasil dibuat.'); if (saved) { setSection('LIST'); setFilter('ALL'); setSelectedDate(''); setTitle(''); } setSaving(false); }}>
        <label className="field"><span>Kendaraan</span><select required value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}><option value="">Pilih kendaraan</option>{availableFleet.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.name} · {vehicle.plateNumber}</option>)}</select></label>
        <label className="field"><span>Jenis pekerjaan</span><select value={type} onChange={(event) => setType(event.target.value)}><option value="SERVICE">Perawatan rutin</option><option value="REPAIR">Perbaikan kerusakan</option></select></label>
        <Field label="Judul perawatan" value={title} onChange={setTitle} required />
        <div className="form-grid two"><label className="field"><span>Tanggal perawatan</span><input type="date" required value={scheduledDate} onChange={(event) => setScheduledDate(event.target.value)} /></label><label className="field"><span>Waktu (WITA)</span><input type="time" required value={scheduledTime} onChange={(event) => setScheduledTime(event.target.value)} /></label></div>
        <p className="helper-text">Kendaraan langsung tidak tersedia untuk reservasi setelah perawatan dijadwalkan. Perbaikan dinyatakan selesai setelah pekerjaannya selesai.</p>
        <button className="primary-button" disabled={!vehicleId || saving}>{saving ? 'Menyimpan...' : 'Simpan perawatan'}</button>
      </form></div> : <>
      <div className="schedule-toolbar"><div className="category-filters" role="tablist" aria-label="Filter status perawatan">{filters.map((item) => <button type="button" role="tab" aria-selected={item.key === filter} key={item.key} className={`category-filter ${item.key === filter ? 'active' : ''}`} onClick={() => { setFilter(item.key); setSelectedDate(''); }}><span>{item.label}</span><strong>{item.key === 'ALL' ? maintenance.length : maintenance.filter((record) => record.status === item.key).length}</strong></button>)}</div><button type="button" className="secondary-button schedule-calendar-toggle" onClick={() => setCalendarOpen(!calendarOpen)}>{calendarOpen ? 'Tutup kalender' : 'Lihat kalender'}</button></div>
      <div className={`schedule-content ${calendarOpen ? 'has-calendar' : ''}`}><div className="panel">
        <div className="panel-heading"><div><span className="section-label">DAFTAR PEKERJAAN</span><h3>{selectedDate ? `Perawatan tanggal ${formatDate(selectedDate + 'T12:00:00+08:00')}` : 'Daftar perawatan'}</h3><p className="helper-text">Tanggal mengikuti waktu Bali (WITA).</p></div>{selectedDate && <button type="button" className="small-button" onClick={() => setSelectedDate('')}>Semua tanggal</button>}</div>
        {!visible.length ? <EmptyState title="Belum ada perawatan di pilihan ini" text="Pilih status atau tanggal lain untuk melihat pekerjaan." /> : visible.map((item) => <div className="maintenance-row" key={item.id}><span className="task-icon">✦</span><div><strong>{item.title}</strong><span>{item.vehicle?.name || 'Kendaraan'} · {humanStatus(item.type)}</span><small>{item.scheduledAt ? formatDateTime(item.scheduledAt) : 'Tanggal belum tersedia'}{item.notes ? ` · ${item.notes}` : ''}</small></div><div className="row-side"><StatusBadge value={item.status} /><div className="inline-actions">{lifecycleAction(item)}</div></div></div>)}
      </div>{calendarOpen && <ScheduleCalendar month={month} setMonth={setMonth} selected={selectedDate} entries={statusItems.map((item) => ({ day: scheduleDay(item.scheduledAt) }))} onSelect={(day) => setSelectedDate(day === selectedDate ? '' : day)} />}</div>
    </>}
  </div>;
}

function InspectionModal({ mode, target, onClose, onDone }) {
  const isBefore = mode === 'BEFORE';
  const subject = isBefore ? target.reservation : target.rental;
  const [staffPhotos, setStaffPhotos] = useState([]);
  const [customerPhotos, setCustomerPhotos] = useState([]);
  const [signature, setSignature] = useState(null);
  const [notes, setNotes] = useState('');
  const [actualReturnDate, setActualReturnDate] = useState(todayString());
  const [returnMethod, setReturnMethod] = useState('SELF_RETURN');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupTime, setPickupTime] = useState('10:00');
  const [damageType, setDamageType] = useState('');
  const [damageAmount, setDamageAmount] = useState('');
  const [checklist, setChecklist] = useState({ body: false, tires: false, lights: false, engine: false, fuel: false, equipment: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const checklistLabels = { body: 'Bodi dan kaca', tires: 'Ban dan velg', lights: 'Lampu', engine: 'Mesin', fuel: 'Bahan bakar', equipment: 'Kelengkapan kendaraan' };
  const readFiles = async (files, setter) => {
    const values = await Promise.all([...files].map((file) => fileToDataUrl(file)));
    setter(values.filter(Boolean));
  };
  const submit = async (event) => {
    event.preventDefault();

    setBusy(true); setError('');
    try {
      const body = { staffChecklist: Object.entries(checklist).filter(([, value]) => value).map(([key]) => checklistLabels[key]), staffPhotos, customerPhotos, customerSignature: signature, notes };
      const result = isBefore
        ? await api(`/reservations/${subject.id}/handover`, { method: 'POST', body: JSON.stringify(body) })
        : await api(`/rentals/${subject.id}/return`, { method: 'POST', body: JSON.stringify({ ...body, actualReturnDate, returnMethod, returnSchedule: returnMethod === 'STAFF_PICKUP' ? { date: actualReturnDate, time: pickupTime, address: pickupAddress } : null, damageItems: damageType && damageAmount ? [{ type: damageType, amount: Number(damageAmount) }] : [] }) });
      onDone(result);
    } catch (submitError) { setError(submitError.message); } finally { setBusy(false); }
  };
  return <div className="modal-backdrop"><section className="modal-card wide-modal" role="dialog" aria-modal="true" aria-labelledby="inspection-form-title">
    <div className="drawer-header"><div><span className="section-label">{isBefore ? 'SERAH TERIMA / PEMERIKSAAN AWAL' : 'PENGEMBALIAN / PEMERIKSAAN AKHIR'}</span><h3 id="inspection-form-title">{isBefore ? 'Dokumentasi serah terima' : 'Dokumentasi pengembalian'}</h3><p>{subject.vehicle?.name || 'Kendaraan'}</p></div><button type="button" className="close-button" aria-label="Tutup" onClick={onClose}>×</button></div>
    {error && <div className="notice danger" role="alert">{error}</div>}
    <form onSubmit={submit} className="inspection-form">
      {!isBefore && <InitialInspectionReference rentalId={subject.id} />}
      <div className="notice">Foto dan tanda tangan masih bersifat contoh dan belum diperiksa keasliannya.</div>
      <div className="inspection-columns"><div><h4>1. Foto petugas</h4><FileField label="Tambahkan foto kondisi dari petugas" multiple onChange={(files) => readFiles(files, setStaffPhotos)} /><PhotoPreview images={staffPhotos} /></div><div><h4>2. Foto pelanggan</h4><FileField label="Tambahkan foto kondisi dari pelanggan" multiple onChange={(files) => readFiles(files, setCustomerPhotos)} /><PhotoPreview images={customerPhotos} /></div></div>
      <div><h4>3. Daftar pemeriksaan petugas</h4><div className="checklist-grid">{Object.entries(checklistLabels).map(([key, label]) => <label className="check-item" key={key}><input type="checkbox" checked={checklist[key]} onChange={(event) => setChecklist((current) => ({ ...current, [key]: event.target.checked }))} /><span>{label}</span></label>)}</div></div>
      {!isBefore && <div className="return-options"><h4>4. Pengembalian dan denda</h4><div className="form-grid three"><label className="field"><span>Cara pengembalian</span><select value={returnMethod} onChange={(event) => setReturnMethod(event.target.value)}><option value="SELF_RETURN">Kembali ke cabang awal</option><option value="STAFF_PICKUP">Diambil petugas</option></select></label><label className="field"><span>Tanggal aktual</span><input type="date" value={actualReturnDate} onChange={(event) => setActualReturnDate(event.target.value)} /></label>{returnMethod === 'STAFF_PICKUP' && <label className="field"><span>Waktu penjemputan</span><input type="time" value={pickupTime} onChange={(event) => setPickupTime(event.target.value)} /></label>}</div>{returnMethod === 'STAFF_PICKUP' && <Field label="Alamat penjemputan" value={pickupAddress} onChange={setPickupAddress} required />}<div className="form-grid two"><label className="field"><span>Jenis kerusakan (opsional)</span><select value={damageType} onChange={(event) => setDamageType(event.target.value)}><option value="">Tidak ada kerusakan</option><option value="BODY">Bodi/kaca</option><option value="TIRE">Ban/velg</option><option value="LIGHT">Lampu</option><option value="ENGINE">Mesin</option><option value="EQUIPMENT">Kelengkapan</option></select></label><Field label="Nominal denda" type="number" value={damageAmount} onChange={setDamageAmount} /></div></div>}
      <div><h4>{isBefore ? '4' : '5'}. Tanda tangan pelanggan</h4><SignaturePad onChange={setSignature} /></div>
      <label className="field"><span>Catatan pemeriksaan</span><textarea rows="3" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Tambahkan catatan kondisi..." /></label>
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Batal</button><button className="primary-button" disabled={busy}>{busy ? 'Menyimpan...' : isBefore ? 'Simpan serah terima' : 'Simpan pengembalian'}</button></div>
    </form>
  </section></div>;
}

function SignaturePad({ onChange }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const point = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const start = (event) => { drawing.current = true; const context = canvasRef.current.getContext('2d'); const p = point(event); context.beginPath(); context.moveTo(p.x, p.y); };
  const move = (event) => { if (!drawing.current) return; const context = canvasRef.current.getContext('2d'); const p = point(event); context.lineWidth = 2; context.lineCap = 'round'; context.strokeStyle = '#17243c'; context.lineTo(p.x, p.y); context.stroke(); };
  const stop = () => { if (!drawing.current) return; drawing.current = false; onChange(canvasRef.current.toDataURL('image/png')); };
  const clear = () => { const canvas = canvasRef.current; canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); onChange(null); };
  return <div className="signature-wrap"><canvas ref={canvasRef} width="560" height="130" onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerLeave={stop} /><div className="signature-footer"><span>Gambar tanda tangan di area ini</span><button type="button" onClick={clear}>Bersihkan</button></div></div>;
}

function MapPanel({ results = [], locations = [] }) {
  const branchMarkers = results.map((item) => ({ latitude: item.branch.latitude, longitude: item.branch.longitude, label: item.branch.name, detail: `${item.company.name} · ${item.distanceKm} km`, distanceKm: Number(item.distanceKm) }));
  const markers = [...branchMarkers, ...locations];
  const nearestBranch = branchMarkers.reduce((nearest, marker) => marker.distanceKm < (nearest?.distanceKm ?? Infinity) ? marker : nearest, null);
  const focusMarker = locations[0] || nearestBranch || markers[0];
  const center = focusMarker ? [focusMarker.latitude, focusMarker.longitude] : [DEFAULT_LOCATION.latitude, DEFAULT_LOCATION.longitude];
  return <MapContainer center={center} zoom={12} scrollWheelZoom className="map"><MapRecenter center={center} /><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />{markers.map((marker, index) => <CircleMarker key={`${marker.label}-${index}`} center={[marker.latitude, marker.longitude]} radius={8} pathOptions={{ color: locations.length ? '#2e8d79' : '#4c6fff', fillColor: locations.length ? '#4cbea4' : '#6f88ff', fillOpacity: 0.9 }}><Popup><strong>{marker.label}</strong><br />{marker.detail}</Popup></CircleMarker>)}</MapContainer>;
}

function MapRecenter({ center }) { const map = useMap(); const [latitude, longitude] = center; useEffect(() => { map.setView([latitude, longitude]); }, [latitude, longitude, map]); return null; }

function ReservationDetailDrawer({ reservation, onClose, onPay, showCustomer = false }) {
  const vehicle = reservation.vehicle || {};
  const branch = reservation.branch || vehicle.branch || {};
  const company = reservation.company || vehicle.company || {};
  const customer = reservation.customer || {};
  const isDelivery = reservation.pickupMode === 'DELIVERY';
  const rentalDays = reservation.rentalDays || 0;
  const rentalAmount = reservation.rentalAmount ?? (vehicle.pricePerDay || 0) * rentalDays;
  const depositAmount = reservation.depositAmount ?? vehicle.deposit ?? 0;
  const paymentComplete = Boolean(reservation.paidAt) || ['CONFIRMED', 'RENTED', 'COMPLETED'].includes(reservation.status);

  return <div className="drawer-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="reservation-drawer detail-drawer"><div className="drawer-header"><div><span className="section-label">DETAIL RESERVASI</span><h3>Detail reservasi</h3><p>#{reservation.id}</p></div><button type="button" className="close-button" onClick={onClose}>×</button></div><div className="detail-vehicle"><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div><span className="vehicle-type">{vehicle.type === 'CAR' ? 'MOBIL' : 'MOTOR'}</span><h4>{vehicle.name || 'Kendaraan'}</h4><p>{company.name || '-'} · {branch.name || '-'}</p><StatusBadge value={reservation.status} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">JADWAL PERJALANAN</span><strong>{rentalDays || '-'} hari</strong></div><div className="detail-grid"><DetailItem label="Mulai rental" value={formatDate(reservation.startDate)} /><DetailItem label="Selesai rental" value={formatDate(reservation.endDate)} /><DetailItem label="Dibuat pada" value={formatDateTime(reservation.createdAt)} /><DetailItem label="GPS kendaraan" value={humanStatus(vehicle.gpsStatus || 'READY')} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">LOKASI SERAH TERIMA</span><strong>{isDelivery ? 'Antar ke lokasi' : 'Ambil di cabang'}</strong></div><div className="detail-location"><span className="detail-location-icon">{isDelivery ? '⌖' : '⌂'}</span><div><strong>{isDelivery ? 'Diantar ke alamat pelanggan' : branch.name || 'Cabang rental'}</strong><p>{isDelivery ? reservation.deliveryAddress || 'Alamat belum tersedia' : branch.address || 'Alamat cabang belum tersedia'}</p>{isDelivery && <small>{reservation.recipientPhone ? `Penerima: ${reservation.recipientPhone}` : ''}{reservation.deliveryDistanceKm ? ` · ${reservation.deliveryDistanceKm} km dari cabang` : ''}</small>}{!isDelivery && branch.phone && <small>Telepon cabang: {branch.phone}</small>}</div></div>{isDelivery && reservation.deliveryNotes && <p className="detail-note">Catatan antar: {reservation.deliveryNotes}</p>}</div>{showCustomer && <div className="detail-section"><div className="detail-section-heading"><span className="section-label">PELANGGAN</span></div><div className="detail-contact"><div className="avatar">{customer.name?.slice(0, 1).toUpperCase() || '?'}</div><div><strong>{customer.name || '-'}</strong><p>{customer.email || '-'}</p><small>{customer.phone || 'Nomor telepon belum tersedia'}</small></div></div></div>}<div className="detail-section"><div className="detail-section-heading"><span className="section-label">RINCIAN PEMBAYARAN</span><strong className={paymentComplete ? 'green-text' : 'yellow-text'}>{paymentComplete ? 'Lunas' : 'Menunggu pembayaran'}</strong></div><div className="detail-pricing"><DetailPrice label={`Sewa kendaraan${rentalDays ? ` · ${rentalDays} hari` : ''}`} value={rentalAmount} /><DetailPrice label="Deposit" value={depositAmount} /><div className="detail-total"><span>Total reservasi</span><strong>{formatCurrency(reservation.totalAmount ?? rentalAmount + depositAmount)}</strong></div></div></div>{reservation.status === 'PENDING_PAYMENT' && reservation.expiresAt && <div className="detail-expiry">Selesaikan pembayaran sebelum <strong>{formatDateTime(reservation.expiresAt)}</strong>.</div>}{onPay && reservation.status === 'PENDING_PAYMENT' && <div className="detail-actions"><button type="button" className="primary-button" onClick={onPay}>Lanjutkan pembayaran</button></div>}</aside></div>;
}

function DetailDrawerShell({ eyebrow, title, subtitle, onClose, children }) {
  return <div className="drawer-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="reservation-drawer detail-drawer"><div className="drawer-header"><div><span className="section-label">{eyebrow}</span><h3>{title}</h3>{subtitle && <p>{subtitle}</p>}</div><button type="button" className="close-button" onClick={onClose}>×</button></div>{children}<div className="detail-actions"><button type="button" className="secondary-button" onClick={onClose}>Tutup detail</button></div></aside></div>;
}

function CustomerDetailDrawer({ customer, onClose }) {
  return <DetailDrawerShell eyebrow="DETAIL PELANGGAN" title="Detail pelanggan" subtitle={`#${customer.id}`} onClose={onClose}><div className="detail-profile-hero"><div className="detail-avatar-large">{customer.name?.slice(0, 1).toUpperCase() || '?'}</div><div><h4>{customer.name || '-'}</h4><p>{customer.email || '-'}</p><StatusBadge value={customer.verificationStatus} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">INFORMASI KONTAK</span></div><div className="detail-grid"><DetailItem label="Nomor telepon" value={customer.phone} /><DetailItem label="Bergabung sejak" value={formatDate(customer.createdAt)} /><div className="detail-item detail-item-wide"><span>Alamat</span><strong>{customer.address || '-'}</strong></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">DOKUMEN VERIFIKASI</span><StatusBadge value={customer.verificationStatus} /></div><div className="detail-document-grid"><DetailDocument label="KTP" value={customer.ktpNumber} file={customer.ktpDocument} /><DetailDocument label="SIM" value={customer.simNumber} file={customer.simDocument} /></div></div></DetailDrawerShell>;
}

function CompanyDetailDrawer({ company, onClose }) {
  const branches = company.branches || [];
  const gpsActive = company.gpsAgreementStatus === 'ACTIVE' && company.gpsTrackingAllowed;
  return <DetailDrawerShell eyebrow="DETAIL PERUSAHAAN RENTAL" title="Detail perusahaan rental" subtitle={`#${company.id}`} onClose={onClose}><div className="detail-company-hero"><div className="company-symbol">{company.name?.slice(0, 1) || 'R'}</div><div><h4>{company.name || '-'}</h4><p>{company.legalName || 'Badan usaha belum tersedia'}</p><StatusBadge value={company.status} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">PROFIL PERUSAHAAN</span></div><div className="detail-grid"><DetailItem label="Email" value={company.email} /><DetailItem label="Telepon" value={company.phone} /><DetailItem label="Radius antar" value={`${company.deliveryRadiusKm || '-'} km`} /><DetailItem label="Jumlah cabang" value={`${branches.length} cabang`} /><div className="detail-item detail-item-wide"><span>Deskripsi</span><strong>{company.description || '-'}</strong></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">STATUS GPS DAN MOU</span><strong className={gpsActive ? 'green-text' : 'red-text'}>{gpsActive ? 'Aktif' : 'Belum aktif'}</strong></div><div className="detail-location"><span className="detail-location-icon">⌁</span><div><strong>Pelacakan GPS {gpsActive ? 'diizinkan' : 'belum diizinkan'}</strong><p>{company.gpsAgreementStatus ? `Status MoU: ${humanStatus(company.gpsAgreementStatus)}` : 'Belum ada MoU GPS aktif.'}</p></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">DAFTAR CABANG</span><strong>{branches.length} cabang</strong></div><div className="detail-branch-list">{branches.length ? branches.map((branch) => <div className="detail-branch" key={branch.id}><span className="detail-location-icon">⌖</span><div><strong>{branch.name}</strong><p>{branch.address || '-'}</p>{branch.phone && <small>{branch.phone}</small>}</div></div>) : <p className="helper-text">Belum ada cabang terdaftar.</p>}</div></div></DetailDrawerShell>;
}

function GpsAgreementDetailDrawer({ agreement, onClose, onStatusChange }) {
  const [nextStatus, setNextStatus] = useState(agreement.status);
  const [gpsTrackingAllowed, setGpsTrackingAllowed] = useState(Boolean(agreement.gpsTrackingAllowed));
  const canTrack = nextStatus === 'ACTIVE';
  const save = () => onStatusChange(agreement, nextStatus, canTrack && gpsTrackingAllowed);

  return <DetailDrawerShell eyebrow="DETAIL MOU GPS" title="Detail MoU GPS" subtitle={`#${agreement.id}`} onClose={onClose}><div className="detail-company-hero"><div className="company-symbol">{agreement.companyName?.slice(0, 1) || 'R'}</div><div><h4>{agreement.companyName || 'Perusahaan belum tersedia'}</h4><p>{agreement.agreementNumber || 'Nomor MoU belum tersedia'}</p><StatusBadge value={agreement.status} label={humanAgreementStatus(agreement.status)} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">INFORMASI MOU</span><strong className={agreement.gpsTrackingAllowed ? 'green-text' : 'red-text'}>{agreement.gpsTrackingAllowed ? 'GPS diizinkan' : 'GPS tidak diizinkan'}</strong></div><div className="detail-grid"><DetailItem label="Status" value={humanAgreementStatus(agreement.status)} /><DetailItem label="Ditandatangani" value={formatDate(agreement.signedAt)} /><DetailItem label="Berlaku sampai" value={formatDate(agreement.expiresAt)} /><DetailItem label="Diperbarui" value={formatDateTime(agreement.updatedAt)} /><div className="detail-item detail-item-wide"><span>Ketentuan bagi hasil</span><strong>{mouShareSummary(agreement)}</strong></div><div className="detail-item detail-item-wide"><span>Dokumen</span><strong>{agreement.documentPath ? 'Dokumen tersedia untuk diunduh' : 'Dokumen MoU belum dilampirkan'}</strong></div><div className="detail-item detail-item-wide"><span>Catatan</span><strong>{agreement.notes || 'Tidak ada catatan.'}</strong></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">PERUBAHAN STATUS</span></div><div className="agreement-control-box"><label className="field"><span>Status MoU</span><select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>{Object.keys(agreementStatusLabels).map((status) => <option key={status} value={status}>{agreementStatusLabels[status]}</option>)}</select></label><label className="agreement-toggle"><input type="checkbox" checked={canTrack && gpsTrackingAllowed} disabled={!canTrack} onChange={(event) => setGpsTrackingAllowed(event.target.checked)} /> Izinkan pelacakan GPS untuk MoU aktif</label>{!canTrack && <small className="helper-text">GPS otomatis nonaktif selama status MoU belum Aktif.</small>}<button type="button" className="primary-button" onClick={save}>Simpan perubahan</button></div></div></DetailDrawerShell>;
}

function FleetDetailDrawer({ vehicle, onClose, actions, gpsCode }) {
  const branch = vehicle.branch || {};
  const company = vehicle.company || {};
  return <DetailDrawerShell eyebrow="DETAIL ARMADA" title="Detail armada" subtitle={`#${vehicle.id}`} onClose={onClose}><div className="detail-vehicle"><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div><span className="vehicle-type">{vehicle.type === 'CAR' ? 'MOBIL' : 'MOTOR'}</span><h4>{vehicle.name || '-'}</h4><p>{company.name || '-'} · {branch.name || '-'}</p><StatusBadge value={vehicle.status} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">SPESIFIKASI KENDARAAN</span></div><div className="detail-grid"><DetailItem label="Nomor polisi" value={vehicle.plateNumber} /><DetailItem label="Tahun" value={vehicle.year} /><DetailItem label="Transmisi" value={humanTransmission(vehicle.transmission)} /><DetailItem label="Kapasitas" value={vehicle.seats ? `${vehicle.seats} kursi` : '-'} /><DetailItem label="Harga per hari" value={formatCurrency(vehicle.pricePerDay)} /><DetailItem label="Deposit" value={formatCurrency(vehicle.deposit)} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">STATUS GPS</span><strong className={vehicle.gpsStatus === 'READY' ? 'green-text' : 'red-text'}>{humanStatus(vehicle.gpsStatus)}</strong></div><div className="detail-location"><span className="detail-location-icon">⌁</span><div><strong>{gpsCode || (vehicle.gpsDeviceId ? 'Perangkat GPS terpasang' : 'Perangkat GPS belum dipasang')}</strong><p>{vehicle.gpsStatus === 'READY' ? 'Perangkat siap digunakan untuk pelacakan.' : 'Kendaraan belum siap untuk reservasi atau serah terima.'}</p></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">LOKASI ARMADA</span></div><div className="detail-location"><span className="detail-location-icon">⌖</span><div><strong>{branch.name || 'Cabang belum tersedia'}</strong><p>{branch.address || '-'}</p>{branch.phone && <small>{branch.phone}</small>}</div></div></div>{actions}</DetailDrawerShell>;
}

function RentalDetailDrawer({ rental, onClose }) {
  const vehicle = rental.vehicle || {};
  const branch = rental.branch || vehicle.branch || {};
  const company = rental.company || vehicle.company || {};
  const customer = rental.customer || {};
  const reservation = rental.reservation || {};
  const returnMethod = rental.returnMethod === 'STAFF_PICKUP' ? 'Diambil petugas' : rental.returnMethod === 'SELF_RETURN' ? 'Kembali ke cabang' : '-';
  return <DetailDrawerShell eyebrow="DETAIL RENTAL" title="Detail rental berjalan" subtitle={`#${rental.id}`} onClose={onClose}><div className="detail-vehicle"><img src={vehicleImageSrc(vehicle.image)} onError={onVehicleImageError} alt="" /><div><span className="vehicle-type">{vehicle.type === 'CAR' ? 'MOBIL' : 'MOTOR'}</span><h4>{vehicle.name || '-'}</h4><p>{company.name || '-'} · {branch.name || '-'}</p><StatusBadge value={rental.status} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">PELANGGAN</span></div><div className="detail-contact"><div className="avatar">{customer.name?.slice(0, 1).toUpperCase() || '?'}</div><div><strong>{customer.name || '-'}</strong><p>{customer.email || '-'}</p><small>{customer.phone || 'Nomor telepon belum tersedia'}</small></div></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">LINIMASA RENTAL</span></div><div className="detail-grid"><DetailItem label="Mulai rental" value={formatDate(rental.startDate)} /><DetailItem label="Selesai rental" value={formatDate(rental.endDate)} /><DetailItem label="Serah terima" value={formatDateTime(rental.handoverAt)} /><DetailItem label="Dikembalikan" value={formatDateTime(rental.returnedAt)} /><DetailItem label="Cara pengembalian" value={returnMethod} /><DetailItem label="Selesai pada" value={formatDateTime(rental.completedAt)} /></div></div><div className="detail-section"><div className="detail-section-heading"><span className="section-label">PEMBAYARAN DAN PENGEMBALIAN DANA</span></div><div className="detail-pricing">{reservation.rentalAmount !== undefined && <DetailPrice label="Biaya sewa" value={reservation.rentalAmount} />}{reservation.depositAmount !== undefined && <DetailPrice label="Deposit" value={reservation.depositAmount} />}{reservation.totalAmount !== undefined && <div className="detail-total"><span>Total reservasi</span><strong>{formatCurrency(reservation.totalAmount)}</strong></div>}{rental.fine && <DetailPrice label="Denda" value={rental.fine.amount} />}{rental.refund && <DetailPrice label="Pengembalian dana" value={rental.refund.amount} />}</div>{rental.fine?.damageItems?.length > 0 && <p className="detail-note">Item kerusakan: {rental.fine.damageItems.map((item) => typeof item === 'string' ? item : (item.label || item.name || item.description || item.type || 'Kerusakan')).join(', ')}</p>}</div>{rental.latestLocation && <div className="detail-section"><div className="detail-section-heading"><span className="section-label">LOKASI TERAKHIR</span><strong className="green-text">Data pelacakan terbaru</strong></div><div className="detail-location"><span className="detail-location-icon">⌁</span><div><strong>{rental.latestLocation.latitude.toFixed(4)}, {rental.latestLocation.longitude.toFixed(4)}</strong><p>Kecepatan {rental.latestLocation.speed || 0} km/jam</p><small>Diperbarui {formatDateTime(rental.latestLocation.recordedAt)}</small></div></div></div>}</DetailDrawerShell>;
}

function DetailItem({ label, value }) { return <div className="detail-item"><span>{label}</span><strong>{value || '-'}</strong></div>; }
function DetailPrice({ label, value }) { return <div className="detail-price"><span>{label}</span><strong>{formatCurrency(value)}</strong></div>; }
function DetailDocument({ label, value, file }) { return <div className="detail-document"><span className="detail-document-icon">▤</span><div><strong>{label}</strong><p>{value || 'Nomor belum tersedia'}</p><small>{file || 'Dokumen belum tersedia'}</small></div></div>; }

function ReservationRow({ reservation, action, onDetail, calendarInfo }) {
  const openDetail = () => onDetail?.(reservation);
  const handleClick = (event) => { if (!event.target.closest('button')) openDetail(); };
  return <div className={`data-row reservation-row ${onDetail ? 'is-clickable' : ''} ${calendarInfo ? 'has-calendar-info' : ''}`} onClick={handleClick} onKeyDown={(event) => { if (hasInteractiveTarget(event)) return; if ((event.key === 'Enter' || event.key === ' ') && onDetail) { event.preventDefault(); openDetail(); } }} role={onDetail ? 'button' : undefined} tabIndex={onDetail ? 0 : undefined}>
    <div className="row-main"><div className="vehicle-avatar"><img src={vehicleImageSrc(reservation.vehicle?.image)} onError={onVehicleImageError} alt="" /></div><div><strong>{reservation.vehicle?.name}</strong><span>{reservation.company?.name || reservation.vehicle?.company?.name} · {reservation.branch?.name || reservation.vehicle?.branch?.name}</span><small>{calendarInfo ? 'Jadwal: ' : ''}{formatDate(reservation.startDate)}—{formatDate(reservation.endDate)} · {reservation.pickupMode === 'DELIVERY' ? 'Antar ke lokasi' : 'Ambil di cabang'}</small></div></div>
    <div className="row-side"><strong>{formatCurrency(reservation.totalAmount)}</strong><StatusBadge value={calendarInfo?.status?.value || reservation.status} label={calendarInfo?.status?.label} />{reservation.cancellation && <small>Pengembalian dana {formatCurrency(reservation.cancellation.refundAmount)} · {humanStatus(reservation.cancellation.refundStatus)}<br />{reservation.cancellation.reason}<br />Bukti: {reservation.cancellation.id}</small>}{onDetail && <button type="button" className="small-button detail-button" onClick={openDetail}>Lihat detail</button>}{action}</div>
    {calendarInfo && <div className="reservation-calendar-info">{calendarInfo.labels.length > 0 && <div className="reservation-activity-labels">{calendarInfo.labels.map((item, index) => <span className={`reservation-activity-label ${item.kind}`} key={`${item.text}-${index}`}>{item.text}</span>)}</div>}<p><strong>Kondisi tercatat:</strong> {calendarInfo.summary}</p></div>}
  </div>;
}

function ReservationMini({ reservation }) { return <div className="mini-row"><span className="mini-index">{reservation.vehicle?.name?.slice(0, 1)}</span><div><strong>{reservation.vehicle?.name}</strong><small>{reservation.customer?.name} · {formatDateTime(reservation.createdAt)}</small></div><StatusBadge value={reservation.status} /></div>; }
function FlowStep({ number, title, text }) { return <div className="flow-step"><span>{number}</span><div><strong>{title}</strong><small>{text}</small></div><i>→</i></div>; }
function SectionIntro({ eyebrow, title, text }) { return <div className="section-intro"><div><span className="section-label">{eyebrow}</span><h2>{title}</h2><p>{text}</p></div></div>; }
function EmptyState({ title, text }) { return <div className="empty-state"><span>◌</span><strong>{title}</strong><p>{text}</p></div>; }
function StatusBadge({ value, label }) { const tone = ['VERIFIED', 'AVAILABLE', 'ACTIVE', 'CONFIRMED', 'APPROVED_SIMULATED', 'READY'].includes(value) ? 'success' : ['MAINTENANCE', 'FAULTY', 'REJECTED', 'RETURN_PENDING_REVIEW', 'EXPIRED', 'REVOKED'].includes(value) ? 'warning' : 'neutral'; return <span className={`status-badge ${tone}`}><i />{label || humanStatus(value)}</span>; }
function Field({ label, value, onChange, type = 'text', required = false }) { return <label className="field"><span>{label}</span><input type={type} value={value ?? ''} onChange={(event) => onChange(event.target.value)} required={required} /></label>; }
function FileField({ label, onChange, multiple = false, accept = 'image/png,image/jpeg' }) { return <label className="file-field"><span>{label}</span><input type="file" accept={accept} multiple={multiple} onChange={(event) => onChange(multiple ? event.target.files : event.target.files?.[0] || null)} /><small>{accept.includes('application/pdf') ? 'PDF/JPG/PNG · upload dari halaman web' : 'JPG/PNG · upload dari halaman web'}</small></label>; }
function PhotoPreview({ images }) { return images.length ? <div className="photo-strip">{images.map((image, index) => <img key={`${image}-${index}`} src={image} alt={`Preview ${index + 1}`} />)}</div> : null; }

export default App;
