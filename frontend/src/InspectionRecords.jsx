import { useEffect, useState } from 'react';
import { api, formatCurrency } from './api.js';
import { BusinessDialog } from './BusinessPages.jsx';

const damageLabels = { BODY: 'Bodi dan kaca', TIRE: 'Ban dan velg', LIGHT: 'Lampu', ENGINE: 'Mesin', EQUIPMENT: 'Kelengkapan' };
const inspectionDate = (value) => value ? `${new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' }).format(new Date(value))} WITA` : '-';

function useInspectionRecords(rentalId, enabled = true) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !rentalId) return undefined;
    let active = true;
    setState({ loading: true, data: null, error: '' });
    api(`/rentals/${encodeURIComponent(rentalId)}/inspections`)
      .then((data) => { if (active) setState({ loading: false, data, error: '' }); })
      .catch((error) => { if (active) setState({ loading: false, data: null, error: error.message }); });
    return () => { active = false; };
  }, [rentalId, enabled, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}

function PhotoGroup({ title, photos = [] }) {
  const [selectedPhoto, setSelectedPhoto] = useState('');
  return <div className="inspection-photo-group">
    <h5>{title}</h5>
    {photos.length ? <div className="inspection-photo-grid">{photos.map((src, index) => src
      ? <button type="button" className="inspection-photo-button" key={index} onClick={() => setSelectedPhoto(src)} aria-label={`Perbesar ${title.toLowerCase()}, foto ${index + 1}`}><img src={src} alt={`${title}, foto ${index + 1}`} /></button>
      : <span className="inspection-photo-missing" key={index}>Foto tidak tersedia</span>)}</div>
      : <p className="inspection-muted">Tidak ada foto yang disimpan.</p>}
    {selectedPhoto && <BusinessDialog title={title} onClose={() => setSelectedPhoto('')}><img className="inspection-photo-expanded" src={selectedPhoto} alt={title} /><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setSelectedPhoto('')}>Tutup foto</button></div></BusinessDialog>}
  </div>;
}

function InspectionSnapshot({ record, title, emptyText, damageItems = [] }) {
  return <article className="inspection-snapshot">
    <header><span className="section-label">{title}</span><strong>{record ? 'Tersimpan' : 'Belum tersedia'}</strong></header>
    {record ? <>
      <p className="inspection-time">Dicatat {inspectionDate(record.submittedAt)}</p>
      <div className="inspection-snapshot-section"><h5>Bagian yang diperiksa</h5>
        {record.checklist?.length ? <ul className="inspection-checklist">{record.checklist.map((item, index) => <li key={`${item}-${index}`}>✓ {item}</li>)}</ul> : <p className="inspection-muted">Tidak ada bagian yang ditandai.</p>}
      </div>
      <div className="inspection-snapshot-section"><h5>Catatan kondisi</h5><p>{record.notes || 'Tidak ada catatan.'}</p></div>
      {damageItems.length > 0 && <div className="inspection-snapshot-section"><h5>Kerusakan yang dicatat saat pengembalian</h5><ul className="inspection-damage-list">{damageItems.map((item, index) => <li key={index}>{typeof item === 'string' ? item : <>{damageLabels[item?.type] || item?.label || item?.name || item?.description || item?.type || 'Kerusakan'}{item?.amount != null && Number.isFinite(Number(item.amount)) && ` · ${formatCurrency(item.amount)}`}</>}</li>)}</ul></div>}
      <div className="inspection-snapshot-section inspection-photo-sections"><PhotoGroup title="Foto petugas" photos={record.staffPhotos} /><PhotoGroup title="Foto pelanggan" photos={record.customerPhotos} /></div>
      {record.customerSignature && <div className="inspection-snapshot-section"><h5>Tanda tangan pelanggan</h5><img className="inspection-signature" src={record.customerSignature} alt="Tanda tangan pelanggan" /></div>}
      {record.hasCustomerSignature && !record.customerSignature && <div className="inspection-snapshot-section"><h5>Tanda tangan pelanggan</h5><p className="inspection-muted">Tanda tangan tidak dapat ditampilkan.</p></div>}
    </> : <p className="inspection-empty">{emptyText}</p>}
  </article>;
}

export function InspectionComparisonDialog({ rental, rentalId = rental?.id, onClose }) {
  const { loading, data, error, retry } = useInspectionRecords(rentalId);
  return <BusinessDialog title="Perbandingan pemeriksaan kendaraan" onClose={onClose}>
    {rental?.vehicle?.name && <p className="inspection-dialog-subtitle">{rental.vehicle.name}{rental.customer?.name ? ` · ${rental.customer.name}` : ''}</p>}
    {loading && <p role="status">Memuat hasil pemeriksaan...</p>}
    {error && <div className="notice danger" role="alert">{error} <button type="button" className="small-button" onClick={retry}>Coba lagi</button></div>}
    {data && <>
      <p className="inspection-explanation">Bandingkan catatan dan foto sebelum kendaraan diserahkan dengan hasil saat pengembalian. Daftar hanya menampilkan bagian yang ditandai petugas.</p>
      <div className="inspection-comparison-grid">
        <InspectionSnapshot title="Pemeriksaan awal" record={data.before} emptyText="Belum ada pemeriksaan awal yang tersimpan untuk rental ini." />
        <InspectionSnapshot title="Pemeriksaan akhir" record={data.after} damageItems={data.damageItems} emptyText="Pemeriksaan akhir akan muncul setelah kendaraan dikembalikan." />
      </div>
    </>}
    <div className="modal-actions">{data && <button type="button" className="secondary-button" onClick={retry}>Muat ulang hasil</button>}<button type="button" className="secondary-button" onClick={onClose}>Tutup</button></div>
  </BusinessDialog>;
}

export function InspectionComparisonButton({ rental }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="small-button" onClick={() => setOpen(true)}>Lihat pemeriksaan awal & akhir</button>
    {open && <InspectionComparisonDialog rental={rental} onClose={() => setOpen(false)} />}
  </>;
}

export function InitialInspectionReference({ rentalId }) {
  const [open, setOpen] = useState(false);
  const { loading, data, error, retry } = useInspectionRecords(rentalId, open);
  return <details className="inspection-reference" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Lihat hasil pemeriksaan awal</summary>
    {open && <div className="inspection-reference-content">
      {loading && <p role="status">Memuat pemeriksaan awal...</p>}
      {error && <div className="notice danger" role="alert">{error} <button type="button" className="small-button" onClick={retry}>Coba lagi</button></div>}
      {data && <InspectionSnapshot title="Pemeriksaan awal" record={data.before} emptyText="Belum ada pemeriksaan awal yang tersimpan untuk rental ini." />}
    </div>}
  </details>;
}
