import { useEffect, useMemo, useState } from 'react';
import { addDaysString, todayString } from './api.js';
import { scheduleDay, scheduleGroup } from './scheduleDates.js';

const weekdays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const dateFormatter = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthFormatter = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function readableDay(day) {
  return day ? dateFormatter.format(new Date(`${day}T00:00:00Z`)) : 'Tanggal belum tersedia';
}

function moveMonth(month, offset) {
  const [year, monthIndex] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthIndex - 1 + offset, 1)).toISOString().slice(0, 7);
}

export function ScheduleCalendar({ month, setMonth, selected, onSelect, entries, entryLabel = 'kegiatan', calendarLabel = 'Kalender jadwal', hint = 'Angka menunjukkan jumlah kegiatan pada tanggal tersebut.' }) {
  const [year, monthIndex] = month.split('-').map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthIndex - 1, 1)).getUTCDay();
  const totalDays = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();
  const counts = entries.reduce((map, item) => { if (item.day) map.set(item.day, (map.get(item.day) || 0) + 1); return map; }, new Map());
  const today = todayString();

  return <div className="schedule-calendar" aria-label={calendarLabel}>
    <div className="schedule-calendar-heading">
      <button type="button" className="icon-button" aria-label="Bulan sebelumnya" onClick={() => setMonth(moveMonth(month, -1))}>‹</button>
      <strong>{monthFormatter.format(new Date(Date.UTC(year, monthIndex - 1, 1)))}</strong>
      <button type="button" className="icon-button" aria-label="Bulan berikutnya" onClick={() => setMonth(moveMonth(month, 1))}>›</button>
    </div>
    <div className="schedule-calendar-grid">
      {weekdays.map((day) => <span className="schedule-weekday" key={day}>{day}</span>)}
      {Array.from({ length: firstWeekday }, (_, index) => <span aria-hidden="true" key={`blank-${index}`} />)}
      {Array.from({ length: totalDays }, (_, index) => {
        const day = `${month}-${String(index + 1).padStart(2, '0')}`;
        const count = counts.get(day) || 0;
        return <button type="button" key={day} className={`schedule-day ${day === selected ? 'selected' : ''} ${day === today ? 'today' : ''}`} aria-pressed={day === selected} aria-label={`${readableDay(day)}, ${count} ${entryLabel}`} onClick={() => onSelect(day)}><span>{index + 1}</span>{count > 0 && <small>{count}</small>}</button>;
      })}
    </div>
    <p className="schedule-calendar-hint">{hint}</p>
  </div>;
}

export default function OperationsSchedule({ type, reservations, rentals, section, onSectionChange, onStart, onView }) {
  const isHandover = type === 'HANDOVER';
  const today = todayString();
  const tomorrow = addDaysString(1);
  const [group, setGroup] = useState('TODAY');
  const [selectedDate, setSelectedDate] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [month, setMonth] = useState(today.slice(0, 7));

  useEffect(() => { setGroup('TODAY'); setSelectedDate(''); }, [section]);

  const active = useMemo(() => (isHandover
    ? reservations.filter((item) => item.status === 'CONFIRMED').map((item) => ({ key: item.id, subject: item, day: scheduleDay(item.startDate) }))
    : rentals.filter((item) => item.status === 'ACTIVE').map((item) => ({ key: item.id, subject: item, day: scheduleDay(item.endDate) }))), [isHandover, reservations, rentals]);
  const history = useMemo(() => rentals
    .filter((item) => isHandover ? Boolean(item.handoverAt) || ['ACTIVE', 'RETURN_PENDING_REVIEW', 'COMPLETED'].includes(item.status) : Boolean(item.returnedAt) || ['RETURN_PENDING_REVIEW', 'COMPLETED'].includes(item.status))
    .map((item) => ({ key: item.id, subject: item, day: scheduleDay(isHandover ? item.handoverAt : item.returnedAt || item.actualReturnDate) })), [isHandover, rentals]);
  const entries = section === 'HISTORY' ? history : active;
  const filters = section === 'HISTORY'
    ? [{ key: 'TODAY', label: 'Hari ini' }, { key: 'PAST', label: 'Sebelumnya' }, { key: 'ALL', label: 'Semua riwayat' }]
    : [{ key: 'TODAY', label: 'Hari ini' }, { key: 'TOMORROW', label: 'Besok' }, { key: 'PAST', label: 'Terlewat' }, { key: 'LATER', label: 'Setelah besok' }, { key: 'ALL', label: 'Semua jadwal' }];
  const shown = entries.filter((entry) => selectedDate ? entry.day === selectedDate : group === 'ALL' || scheduleGroup(entry.day, today, tomorrow) === group)
    .sort((a, b) => !a.day && !b.day ? 0 : !a.day ? 1 : !b.day ? -1 : section === 'HISTORY' ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day));
  const selectedFilter = filters.find((item) => item.key === group);
  const title = selectedDate ? readableDay(selectedDate) : selectedFilter?.label || 'Jadwal';

  return <div className="page-stack operations-schedule">
    <div className="category-tabs category-tabs--split" role="group" aria-label="Jenis daftar">
      {[{ key: 'SCHEDULE', icon: '▤', title: 'Jadwal kegiatan', description: 'Kegiatan yang masih perlu dilakukan', count: active.length }, { key: 'HISTORY', icon: '✓', title: 'Riwayat pemeriksaan', description: 'Kendaraan yang sudah diproses', count: history.length }].map((item) => <button key={item.key} type="button" aria-pressed={section === item.key} className={`category-tab ${section === item.key ? 'active' : ''}`} onClick={() => onSectionChange(item.key)}><span className="category-tab-icon">{item.icon}</span><span className="category-tab-copy"><strong>{item.title}</strong><small>{item.description}</small></span><b>{item.count}</b></button>)}
    </div>
    <div className="schedule-toolbar">
      <div className="category-filters" role="group" aria-label="Kelompok waktu">
        {filters.map((item) => <button type="button" key={item.key} aria-pressed={!selectedDate && group === item.key} className={`category-filter ${!selectedDate && group === item.key ? 'active' : ''}`} onClick={() => { setSelectedDate(''); setGroup(item.key); }}><span>{item.label}</span><strong>{item.key === 'ALL' ? entries.length : entries.filter((entry) => scheduleGroup(entry.day, today, tomorrow) === item.key).length}</strong></button>)}
      </div>
      <button type="button" className="secondary-button schedule-calendar-toggle" aria-expanded={calendarOpen} onClick={() => setCalendarOpen((value) => !value)}>▦ {calendarOpen ? 'Tutup kalender' : 'Pilih dari kalender'}</button>
    </div>
    <div className={`schedule-content ${calendarOpen ? 'has-calendar' : ''}`}>
      <div className="schedule-results">
        <div className="schedule-results-heading"><div><span className="section-label">{section === 'HISTORY' ? 'RIWAYAT' : 'JADWAL'}</span><h3>{title}</h3><p>{section === 'HISTORY' ? 'Buka kembali hasil pemeriksaan kendaraan.' : 'Tanggal mengikuti waktu Bali (WITA).'}</p></div><div className="schedule-results-meta"><span className="soft-chip">{shown.length} kegiatan</span>{selectedDate && <button type="button" className="text-button" onClick={() => setSelectedDate('')}>Hapus tanggal</button>}</div></div>
        {!shown.length ? <div className="empty-state"><span>◌</span><strong>Tidak ada kegiatan di pilihan ini</strong><p>Pilih kelompok waktu atau tanggal lain untuk melihat kegiatan.</p></div> : <div className="action-grid schedule-card-grid">{shown.map(({ key, subject, day }) => {
          const branch = subject.branch || subject.vehicle?.branch || subject.reservation?.branch;
          const customer = subject.customer?.name || 'Pelanggan';
          const vehicle = subject.vehicle?.name || 'Kendaraan';
          const status = section === 'HISTORY' ? (isHandover ? 'Sudah diserahkan' : 'Sudah dikembalikan') : (isHandover ? 'Dikonfirmasi' : 'Rental aktif');
          return <article className="task-card schedule-task-card" key={key}>
            <div className="task-card-head"><span className={`task-icon ${isHandover ? '' : 'return'}`}>{isHandover ? '↗' : '↙'}</span><span className="status-badge success"><i />{status}</span></div>
            <strong>{vehicle}</strong><span>{customer}</span><small>{isHandover && subject.pickupMode === 'DELIVERY' ? 'Diantar ke pelanggan' : branch?.name || 'Cabang belum tersedia'}</small>
            <div className="schedule-task-date"><span>{section === 'HISTORY' ? (isHandover ? 'Tanggal serah terima' : 'Tanggal pengembalian') : isHandover ? 'Jadwal serah terima' : 'Jadwal pengembalian'}</span><strong>{readableDay(day)}</strong></div>
            <div className="schedule-task-actions">{section === 'HISTORY' ? <button type="button" className="secondary-button" onClick={() => onView(subject)}>Lihat hasil pemeriksaan</button> : <><button type="button" className="primary-button" onClick={() => onStart(subject)}>{isHandover ? 'Buka pemeriksaan awal' : 'Buka pemeriksaan akhir'}</button>{!isHandover && <button type="button" className="secondary-button" onClick={() => onView(subject)}>Lihat pemeriksaan awal</button>}</>}</div>
          </article>;
        })}</div>}
      </div>
      {calendarOpen && <ScheduleCalendar month={month} setMonth={setMonth} selected={selectedDate} entries={entries} onSelect={(day) => { setSelectedDate(day); setCalendarOpen(false); }} />}
    </div>
  </div>;
}
