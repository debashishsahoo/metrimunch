/**
 * Diary days are calendar days where the person is, not UTC days: a late
 * dinner in Perth belongs to that evening, not tomorrow.
 */

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${String(date.getFullYear())}-${month}-${day}`;
}

export function today(): string {
  return toIsoDate(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  // Noon avoids daylight-saving edges moving the date.
  return toIsoDate(new Date(year, month - 1, day + days, 12));
}

/** "Today", "Yesterday", or a short date like "Mon 30 Nov". */
export function describeDay(isoDate: string, now = today()): string {
  if (isoDate === now) return 'Today';
  if (isoDate === addDays(now, -1)) return 'Yesterday';
  if (isoDate === addDays(now, 1)) return 'Tomorrow';
  const [year = 0, month = 1, day = 1] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(year, month - 1, day, 12));
}
