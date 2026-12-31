import React, { useEffect, useState } from 'react';
import { useEventsAroundToday } from '@/modules/events';
import { getIntlTag } from '@/i18n/format';
import { useT } from '@/i18n/useT';

const MINUTE = 60_000;
const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** « Dans 52 minutes », « Dans 3 heures » : arrondi à l'heure au-delà de la première. */
function untilText(minutes: number): string {
  const rtf = new Intl.RelativeTimeFormat(getIntlTag(), { numeric: 'auto' });
  return capital(minutes < 60 ? rtf.format(minutes, 'minute') : rtf.format(Math.round(minutes / 60), 'hour'));
}

/**
 * Le prochain événement de la journée, sur UNE ligne au-dessus de la grille.
 * Rien s'il n'en reste aucun : la grille prend la place.
 */
const MobileNextEvent: React.FC = () => {
  const { t } = useT('agenda');
  const { data: events = [] } = useEventsAroundToday();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), MINUTE);
    return () => window.clearInterval(timer);
  }, []);

  const today = now.toLocaleDateString('en-CA');
  const next = events
    .filter((event) => {
      const start = new Date(event.start);
      return start > now && start.toLocaleDateString('en-CA') === today;
    })
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!next) return null;

  return (
    // Dépend de l'heure du run : masqué par la garde visuelle comme le résumé de l'accueil.
    <p className="m-on-tone -mt-1 truncate px-gutter pb-3.5 font-hero text-headline font-bold tracking-[-0.02em]" data-testid="dashboard-summary">
      {t('nextEvent', {
        when: untilText(Math.max(1, Math.ceil((new Date(next.start).getTime() - now.getTime()) / MINUTE))),
        title: next.title || t('quickCreate.slot'),
      })}
    </p>
  );
};

export default MobileNextEvent;
