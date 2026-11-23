import { useEffect, useState } from 'react';
import { api, formatCurrency, formatDateTime } from './api.js';

export default function RevenueShare({ actor, refreshKey }) {
  const [entries, setEntries] = useState([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (actor.role !== 'RENTAL_ADMIN') return;
    let active = true;
    api('/rental/revenue-share').then(result => { if (active) { setEntries(result.entries); setError(''); setLoading(false); } })
      .catch(err => { if (active) { setError(err.message); setLoading(false); } });
    return () => { active = false; };
  }, [actor.role, actor.companyId, refreshKey]);
  if (actor.role !== 'RENTAL_ADMIN') return null;
  const totals = entries.reduce((sum, entry) => ({ base: sum.base + entry.baseAmount, rental: sum.rental + entry.rentalAmount, platform: sum.platform + entry.platformAmount }), { base: 0, rental: 0, platform: 0 });
  const labels = { RENT: 'Biaya sewa lunas', RENT_REVERSAL: 'Pembatalan sewa', FINE: 'Denda diselesaikan' };
  return <section className="panel"><div className="panel-heading"><div><span className="section-label">BAGI HASIL</span><h3>Catatan bagi hasil</h3></div><button type="button" className="small-button" onClick={() => setOpen(!open)}>{open ? 'Tutup rincian' : 'Lihat rincian'}</button></div>
    <p className="panel-copy">Sewa dan denda dibagi 90% untuk rental dan 10% untuk TransRent. Deposit jaminan tidak dipotong. Ini catatan perhitungan; tidak ada transfer otomatis.</p>
    {loading ? <p className="helper-text" role="status">Memuat catatan bagi hasil...</p> : error ? <div className="notice danger">{error}</div> : entries.length ? <><div className="revenue-summary"><div><span>Dasar bagi hasil</span><strong>{formatCurrency(totals.base)}</strong></div><div><span>Bagian rental</span><strong>{formatCurrency(totals.rental)}</strong></div><div><span>Bagian TransRent</span><strong>{formatCurrency(totals.platform)}</strong></div></div>
    {open && <div className="revenue-entries">{entries.map(entry => <article className="revenue-entry" key={entry.id}><div className="revenue-entry-heading"><strong>{labels[entry.kind]}</strong><small>{formatDateTime(entry.createdAt)} · Reservasi {entry.reservationId}</small></div><div className="revenue-entry-values"><div><span>Dasar</span><strong>{formatCurrency(entry.baseAmount)}</strong></div><div><span>Bagian rental</span><strong>{formatCurrency(entry.rentalAmount)}</strong></div><div><span>Bagian TransRent</span><strong>{formatCurrency(entry.platformAmount)}</strong></div></div></article>)}</div>}</> : <p className="helper-text">Belum ada catatan untuk MoU baru. Transaksi yang memakai MoU lama tidak dihitung otomatis.</p>}
  </section>;
}
