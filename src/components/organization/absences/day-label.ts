import { formatDate } from '@/i18n/format';
import { todayKeyInTz } from '@/lib/timezone';

/** « 4 janvier ». L'année est écrite dès qu'elle n'est pas celle en cours. */
export function dayLabel(day: string, options: Intl.DateTimeFormatOptions = {}): string {
  const sameYear = day.slice(0, 4) === todayKeyInTz().slice(0, 4);
  return formatDate(new Date(`${day}T12:00:00`), {
    day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }), ...options,
  });
}
