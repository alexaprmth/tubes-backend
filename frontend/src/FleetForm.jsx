import { useState } from 'react';
import { api, fileToDataUrl } from './api.js';
import { BusinessDialog } from './BusinessPages.jsx';
import { humanStatus } from './statusLabels.js';

const initialForm = (vehicle, actor) => ({
  companyId: vehicle?.companyId || actor.companyId || '',
  name: vehicle?.name || '', plateNumber: vehicle?.plateNumber || '',
  type: vehicle?.type || 'CAR', branchId: vehicle?.branchId || '',
  gpsDeviceId: vehicle?.gpsDeviceId || '',
  transmission: vehicle?.transmission || 'Automatic',
  seats: vehicle?.seats || 4, year: vehicle?.year || new Date().getFullYear(),
  pricePerDay: vehicle?.pricePerDay ?? 0, deposit: vehicle?.deposit ?? 0,
  status: vehicle?.status === 'INACTIVE' ? 'INACTIVE' : 'AVAILABLE'
});

export default function FleetForm({ vehicle, actor, companies = [], master, onClose, onSaved }) {
  const [form, setForm] = useState(() => initialForm(vehicle, actor));
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const numeric = (key, label, min, max) => <label className="field"><span>{label}</span><input required type="number" min={min} max={max} step="1" value={form[key]} onChange={(event) => set(key, event.target.value === '' ? '' : Number(event.target.value))} /></label>;
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (photo && (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 2 * 1024 * 1024)) {
      setError('Pilih foto JPG, PNG, atau WebP dengan ukuran maksimal 2 MB.');
      return;
    }
    setBusy(true);
    let record;
    try {
      const result = await api(`/admin/master/vehicles${vehicle ? `/${vehicle.id}` : ''}`, {
        method: vehicle ? 'PATCH' : 'POST', body: JSON.stringify(form)
      });
      record = result.record;
    } catch (err) {
      setError(err.message);
      setBusy(false);
      return;
    }
    let photoError = '';
    if (photo) {
      try {
        const image = await fileToDataUrl(photo);
        await api(`/admin/vehicles/${record.id}/photo`, { method: 'PUT', body: JSON.stringify({ image }) });
      } catch (err) { photoError = err.message; }
    }
    await onSaved(photoError);
  };
  const company = form.companyId || actor.companyId;
  const branches = master.branches.filter((item) => item.companyId === company);
  const devices = master.devices.filter((item) => item.companyId === company &&
    (!master.vehicles.some((v) => v.id !== vehicle?.id && v.gpsDeviceId === item.id) || item.id === vehicle?.gpsDeviceId));
  return <BusinessDialog title={vehicle ? 'Ubah data armada' : 'Tambah armada'} busy={busy} onClose={onClose}>
    {error && <div className="notice danger" role="alert">{error}</div>}
    <form className="stack-form fleet-form" onSubmit={submit}>
      {vehicle && !['AVAILABLE', 'INACTIVE'].includes(vehicle.status) && <p className="helper-text">Perubahan data kendaraan hanya dapat disimpan setelah reservasi, rental, atau perawatan yang terkait selesai. Foto tetap dapat diubah dari detail armada.</p>}
      {actor.role === 'CENTRAL_ADMIN' && <label className="field"><span>Perusahaan rental</span><select required disabled={busy || Boolean(vehicle)} value={form.companyId} onChange={(event) => setForm((current) => ({ ...current, companyId: event.target.value, branchId: '', gpsDeviceId: '' }))}><option value="">Pilih perusahaan</option>{companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      <div className="form-grid two">
        <label className="field"><span>Nama kendaraan</span><input required maxLength="200" value={form.name} onChange={(event) => set('name', event.target.value)} /></label>
        <label className="field"><span>Nomor polisi</span><input required maxLength="100" value={form.plateNumber} onChange={(event) => set('plateNumber', event.target.value)} /></label>
        <label className="field"><span>Jenis kendaraan</span><select value={form.type} onChange={(event) => set('type', event.target.value)}><option value="CAR">Mobil</option><option value="MOTORCYCLE">Motor</option></select></label>
        <label className="field"><span>Cabang</span><select required value={form.branchId} onChange={(event) => set('branchId', event.target.value)}><option value="">Pilih cabang</option>{branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="field"><span>Perangkat GPS</span><select value={form.gpsDeviceId} onChange={(event) => set('gpsDeviceId', event.target.value)}><option value="">Belum dipasang</option>{devices.map((item) => <option key={item.id} value={item.id}>{item.deviceCode} · {humanStatus(item.status)}</option>)}</select></label>
        <label className="field"><span>Transmisi</span><select value={form.transmission} onChange={(event) => set('transmission', event.target.value)}><option value="Automatic">Otomatis</option><option value="Manual">Manual</option></select></label>
        {numeric('seats', 'Jumlah kursi', 1, 60)}{numeric('year', 'Tahun kendaraan', 1900, new Date().getFullYear() + 1)}
        {numeric('pricePerDay', 'Harga per hari (Rp)', 0)}{numeric('deposit', 'Deposit (Rp)', 0)}
      </div>
      {vehicle?.status === 'INACTIVE' && <p className="helper-text">Kendaraan ini tidak aktif. Gunakan tombol “Aktifkan kembali” pada detail untuk menampilkannya di armada aktif.</p>}
      <label className="field"><span>{vehicle ? 'Ganti foto (opsional)' : 'Foto kendaraan (opsional)'}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files?.[0] || null)} /><small>JPG, PNG, atau WebP, maksimal 2 MB.</small></label>
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Batal</button><button className="primary-button" disabled={busy || !branches.length}>{busy ? 'Menyimpan...' : 'Simpan kendaraan'}</button></div>
      {!company && actor.role === 'CENTRAL_ADMIN' ? <p className="helper-text">Pilih perusahaan untuk melihat cabang dan perangkat GPS.</p> : !branches.length && <p className="helper-text">Tambahkan cabang terlebih dahulu pada menu Cabang & GPS.</p>}
    </form>
  </BusinessDialog>;
}
