import type { CalendarEvent } from '@/modules/events';

/** Minutes d'agenda par couleur, la plus lourde d'abord, au nom de la catégorie qui porte cette couleur. */
export function timeByEventColor(events: CalendarEvent[], categories: { color: string; name: string }[]) {
  const byColor = new Map<string, { minutes: number; count: number }>();
  for (const event of events) {
    if (!event.color) continue;
    const entry = byColor.get(event.color) ?? { minutes: 0, count: 0 };
    entry.minutes += (new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000;
    entry.count += 1;
    byColor.set(event.color, entry);
  }
  return [...byColor]
    .map(([color, { minutes, count }]) => ({
      color,
      name: categories.find((c) => c.color.toLowerCase() === color.toLowerCase())?.name || color,
      minutes,
      count,
    }))
    .filter((item) => item.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}
