// Page publique `/hebdo/:token` : rapport partagé « Fait avec Cosmo » (mig. 268).
// Lecture par la RPC `get_public_weekly_share` (liste blanche, jeton révocable).
// `noindex` par défaut ; `index` seulement si l'auteur l'a demandé ET que la
// semaine montre une activité. La fonction `api/hebdo.ts` pose les mêmes
// balises côté serveur pour les robots qui n'exécutent pas le JavaScript.
import React, { useEffect } from 'react';
import { useParams } from 'react-router';
import Logo from '@/components/Logo';
import { useT } from '@/i18n/useT';
import { formatDate } from '@/i18n/format';
import { CONTACT_EMAIL } from '@/lib/contact.mjs';
import { madeWithCosmoUrl, usePublicWeeklyShare } from '@/modules/weekly-share';
import WeeklyReportView from './weekly-share/WeeklyReportView';

function setRobots(content: string) {
  let el = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!el) {
    el = document.createElement('meta');
    el.name = 'robots';
    document.head.appendChild(el);
  }
  el.content = content;
}

const PublicWeeklyPage: React.FC = () => {
  const { t } = useT('weeklyShare');
  const { token } = useParams<{ token: string }>();
  const { data, isLoading } = usePublicWeeklyShare(token);

  const indexable = data?.indexable === true;
  useEffect(() => {
    const previous = document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? null;
    setRobots(indexable ? 'index, follow' : 'noindex, follow');
    return () => setRobots(previous ?? 'index, follow');
  }, [indexable]);

  const title = data?.displayName ? t('publicTitle', { name: data.displayName }) : t('publicTitleAnonymous');
  useEffect(() => {
    if (data) document.title = `${title} · Cosmo`;
  }, [data, title]);

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl space-y-8 p-4 sm:p-8">
        <header className="flex items-center justify-between">
          <a href={madeWithCosmoUrl()} aria-label="Cosmo">
            <Logo />
          </a>
        </header>

        {isLoading ? (
          <p className="text-muted-foreground">{t('publicLoading')}</p>
        ) : !data ? (
          <p className="text-muted-foreground" data-testid="weekly-public-missing">{t('publicNotFound')}</p>
        ) : (
          <main className="space-y-6" data-testid="weekly-public-report">
            <div>
              <h1 className="text-3xl font-bold text-foreground">{title}</h1>
              {data.weekStart && (
                <p className="text-muted-foreground">
                  {t('publicWeekOf', { date: formatDate(new Date(`${data.weekStart}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' }) })}
                </p>
              )}
            </div>
            {data.imageUrl && (
              <img src={data.imageUrl} alt={t('habitsBoard')} width={1200} height={630} className="w-full rounded-xl border border-border" />
            )}
            <WeeklyReportView snapshot={data.snapshot} />
          </main>
        )}

        <footer className="space-y-3 border-t border-border pt-6 text-center">
          <a href={madeWithCosmoUrl()} className="inline-block font-semibold text-primary hover:underline">
            {t('madeWith')}
          </a>
          <p className="text-sm text-muted-foreground">
            <a href={madeWithCosmoUrl()} className="hover:underline">{t('madeWithCta')}</a>
          </p>
          <p className="text-xs text-muted-foreground">
            <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Signalement /hebdo/${token ?? ''}`)}`} className="hover:underline">
              {t('report')}
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
};

export default PublicWeeklyPage;
