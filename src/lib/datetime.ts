/**
 * Date/time formatting for learning history — topics learned are stamped with
 * both the date and the time, so the helpers here keep the two in one place.
 */

/** "Oct 5, 2026" — the date half of a history stamp. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** "3:24 PM" — the time half of a history stamp. */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** Today / Yesterday / short date — the day label for a session stamp. */
export function formatDayLabel(iso: string): string {
  const then = new Date(iso).getTime();
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const diff = now - then;
  if (diff < day && new Date(iso).getDate() === new Date(now).getDate()) return 'Today';
  if (diff < 2 * day) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** "Today · 3:24 PM" — the full session stamp (day + clock time). */
export function formatSessionStamp(iso: string): string {
  const time = formatTime(iso);
  if (time === '—') return '—';
  return `${formatDayLabel(iso)} · ${time}`;
}

/** True when `iso` falls within the last 7 days (used by profile stats). */
export function withinLastWeek(iso: string): boolean {
  const t = new Date(iso).getTime();
  return !Number.isNaN(t) && Date.now() - t <= 7 * 24 * 60 * 60 * 1000;
}
