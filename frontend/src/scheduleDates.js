const localDateFormatter = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Makassar' });

export function scheduleDay(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : localDateFormatter.format(date);
}

export function scheduleGroup(day, today, tomorrow) {
  if (!day) return 'UNKNOWN';
  if (day < today) return 'PAST';
  if (day === today) return 'TODAY';
  if (day === tomorrow) return 'TOMORROW';
  return 'LATER';
}
