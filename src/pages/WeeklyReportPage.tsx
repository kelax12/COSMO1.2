// Page de l'auteur : rapport de la semaine + partage opt-in (mig. 268).
// Le partage reste désactivé tant que l'auteur ne clique pas « Activer et publier ».
import React, { useMemo, useState } from 'react';
import { Copy, Download, ExternalLink, Instagram, Linkedin, Share2, Twitter } from 'lucide-react';
import { PageHeading } from '@/components/ui/typography';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import { useLocale } from '@/i18n/store';
import { DEFAULT_LOCALE } from '@/i18n/locale';
import { useTasks, useTaskSubset } from '@/modules/tasks';
import { addDays } from 'date-fns';
import { useHabits } from '@/modules/habits';
import { useOkrs } from '@/modules/okrs';
import {
  buildPublicShareUrl,
  buildWeeklySnapshot,
  habitRate,
  linkedInShareUrl,
  renderWeeklyImage,
  useMyWeeklyShare,
  usePublishWeeklyShare,
  useRevokeWeeklyShare,
  weekStartOf,
  xShareUrl,
  type WeeklyImageLabels,
} from '@/modules/weekly-share';
import WeeklyReportView from './weekly-share/WeeklyReportView';

const IMAGE_NAME = 'cosmo-week.png';
const CHECK = 'h-4 w-4 accent-[rgb(var(--color-accent-solid))]';
const FIELD = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground';

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const WeeklyReportPage: React.FC = () => {
  const { t } = useT('weeklyShare');
  const locale = useLocale();
  const { data: workingSet = [] } = useTasks();
  // Terminées cette semaine : requête dédiée (le jeu de travail ne garde pas tout l'historique).
  const weekStart = useMemo(() => weekStartOf(new Date()), []);
  const { data: completedThisWeek = [] } = useTaskSubset({
    completedSince: weekStart.toISOString(),
    completedBefore: addDays(weekStart, 7).toISOString(),
  });
  const tasks = useMemo(() => {
    const byId = new Map(workingSet.map((t) => [t.id, t]));
    for (const t of completedThisWeek) byId.set(t.id, t);
    return [...byId.values()];
  }, [workingSet, completedThisWeek]);
  const { data: habits = [] } = useHabits();
  const { data: okrs = [] } = useOkrs();
  const { data: mine } = useMyWeeklyShare();
  const publish = usePublishWeeklyShare();
  const revoke = useRevokeWeeklyShare();

  const [showNames, setShowNames] = useState(true);
  const [indexable, setIndexable] = useState<boolean | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const nameValue = displayName ?? mine?.displayName ?? '';
  const indexValue = indexable ?? (mine?.enabled ? mine.indexable : false);

  const snapshot = useMemo(
    () => buildWeeklySnapshot({ tasks, habits, okrs, now: new Date(), showNames }),
    [tasks, habits, okrs, showNames],
  );

  const labels: WeeklyImageLabels = {
    title: t('imageTitle'),
    dayInitials: t('dayInitials').split(','),
    habitFallback: (n) => t('habitFallback', { n }),
    tasksDone: t('statTasksDone'),
    habitsKept: t('statHabits'),
    footer: t('imageFooter'),
  };

  const enabled = mine?.enabled === true;
  const prefix = locale === DEFAULT_LOCALE ? '' : `/${locale}`;
  const publicUrl = enabled && mine ? buildPublicShareUrl(window.location.origin, mine.token, prefix) : null;
  const shareText = t('shareText', { tasks: snapshot.tasksCompleted, habits: habitRate(snapshot) });

  const onPublish = async () => {
    try {
      const image = await renderWeeklyImage(snapshot, labels);
      await publish.mutateAsync({ snapshot, indexable: indexValue, displayName: nameValue, image });
      toast.success(t('published'));
    } catch {
      toast.error(t('errorPublish'));
    }
  };

  const onRevoke = async () => {
    try {
      await revoke.mutateAsync();
      setIndexable(null);
      toast.success(t('revoked'));
    } catch {
      toast.error(t('errorPublish'));
    }
  };

  const onInstagram = async () => {
    const blob = await renderWeeklyImage(snapshot, labels);
    if (!blob) return;
    const file = new File([blob], IMAGE_NAME, { type: 'image/png' });
    // Instagram n'a pas d'URL de partage web : partage natif du fichier, sinon téléchargement.
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text: shareText }).catch(() => undefined);
    } else {
      downloadBlob(blob, IMAGE_NAME);
    }
  };

  const onDownload = async () => {
    const blob = await renderWeeklyImage(snapshot, labels);
    if (blob) downloadBlob(blob, IMAGE_NAME);
  };

  const onCopy = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl).catch(() => undefined);
    toast.success(t('linkCopied'));
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-4 sm:p-6">
      <header>
        <PageHeading>{t('pageTitle')}</PageHeading>
        <p className="mt-1 text-muted-foreground">{t('pageIntro')}</p>
      </header>

      <WeeklyReportView snapshot={snapshot} />

      <section className="space-y-4 rounded-xl border border-border bg-card p-5" aria-labelledby="weekly-share-title">
        <h2 id="weekly-share-title" className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <Share2 className="h-5 w-5" aria-hidden /> {t('shareSection')}
        </h2>
        <p className="text-sm text-muted-foreground" data-testid="weekly-share-status">
          {enabled ? t('shareOn') : t('shareOff')}
        </p>

        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" className={CHECK} checked={showNames} onChange={(e) => setShowNames(e.target.checked)} />
            {t('optShowNames')}
          </label>
          <div className="space-y-1">
            <label htmlFor="weekly-display-name" className="text-sm font-medium text-foreground">{t('optDisplayName')}</label>
            <input
              className={FIELD}
              id="weekly-display-name"
              maxLength={60}
              value={nameValue}
              placeholder={t('optDisplayNamePlaceholder')}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <label className="flex items-start gap-2 text-sm text-foreground">
            <input type="checkbox" className={`${CHECK} mt-0.5`} checked={indexValue} onChange={(e) => setIndexable(e.target.checked)} />
            <span>
              {t('optIndexable')}
              <span className="block text-xs text-muted-foreground">{t('optIndexableHint')}</span>
            </span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={onPublish} disabled={publish.isPending}>
            {enabled ? t('republish') : t('publish')}
          </Button>
          <Button variant="outline" onClick={onDownload}>
            <Download className="mr-1 h-4 w-4" aria-hidden /> {t('downloadImage')}
          </Button>
          {enabled && (
            <Button variant="outline" onClick={onRevoke} disabled={revoke.isPending} title={t('revokeHint')}>
              {t('revoke')}
            </Button>
          )}
        </div>

        {publicUrl && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex gap-2">
              <input className={FIELD} readOnly value={publicUrl} aria-label={t('copyLink')} data-testid="weekly-public-url" />
              <Button variant="outline" onClick={onCopy} aria-label={t('copyLink')}>
                <Copy className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <a href={xShareUrl(publicUrl, shareText)} target="_blank" rel="noopener noreferrer">
                  <Twitter className="mr-1 h-4 w-4" aria-hidden /> {t('shareX')}
                </a>
              </Button>
              <Button variant="outline" asChild>
                <a href={linkedInShareUrl(publicUrl)} target="_blank" rel="noopener noreferrer">
                  <Linkedin className="mr-1 h-4 w-4" aria-hidden /> {t('shareLinkedIn')}
                </a>
              </Button>
              <Button variant="outline" onClick={onInstagram}>
                <Instagram className="mr-1 h-4 w-4" aria-hidden /> {t('shareInstagram')}
              </Button>
              <Button variant="ghost" asChild>
                <a href={publicUrl} target="_blank" rel="noopener">
                  <ExternalLink className="mr-1 h-4 w-4" aria-hidden /> {t('openPublic')}
                </a>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t('revokeHint')}</p>
          </div>
        )}
      </section>
    </div>
  );
};

export default WeeklyReportPage;
