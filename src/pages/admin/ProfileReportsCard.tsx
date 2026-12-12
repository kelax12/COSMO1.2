// Carte « Signalements » de la console admin (mig. 269, maquette 401).
//
// Un profil signalé par ligne : pseudo, nombre de signalements ouverts,
// motifs, date du dernier. « Masquer » rend le profil introuvable pour tous
// (404) ; « Rétablir » l'annule. Axel décide à la main, rien d'automatique.
// `null` = migration non appliquée : la carte le dit, sans zéro trompeur.
import React from 'react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import { useProfileReports, useSetProfileSuspension } from '@/modules/admin';

const muted = { color: 'rgb(var(--color-text-muted))' } as const;

export const ProfileReportsCard: React.FC = () => {
  const { t } = useT('admin');
  const { data: reports } = useProfileReports();
  const suspension = useSetProfileSuspension();

  const toggle = (userId: string, suspend: boolean) =>
    suspension.mutate(
      { userId, suspend },
      {
        onSuccess: () => toast.success(suspend ? t('reportsHidden') : t('reportsRestored')),
        onError: (err) => toast.error(normalizeApiError(err).message),
      },
    );

  return (
    <div className="card p-4 md:p-6">
      <h2 className="font-bold mb-1" style={{ color: 'rgb(var(--color-text-primary))' }}>{t('reportsTitle')}</h2>
      <p className="text-xs mb-3" style={muted}>{t('reportsNote')}</p>
      {reports === null ? (
        <p className="text-sm" style={muted}>{t('reportsNotInstalled')}</p>
      ) : reports === undefined ? (
        <p className="text-sm" style={muted}>{t('supportLoading')}</p>
      ) : reports.length === 0 ? (
        <p className="text-sm" style={muted}>{t('reportsEmpty')}</p>
      ) : (
        <ul className="divide-y" style={{ borderColor: 'rgb(var(--color-border))' }} data-testid="admin-profile-reports">
          {reports.map((r) => (
            <li key={r.targetId} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate" style={{ color: 'rgb(var(--color-text-primary))' }}>
                  {r.username ? `@${r.username}` : r.displayName ?? r.targetId}
                  {r.suspended && <span className="ml-2 text-xs font-normal" style={muted}>{t('reportsSuspended')}</span>}
                </p>
                <p className="text-xs truncate" style={muted}>
                  {t('reportsLine', {
                    count: r.openReports,
                    reasons: r.reasons.map((x) => t(`reportReason_${x}` as Parameters<typeof t>[0])).join(', '),
                    date: format(new Date(r.lastAt), 'd MMM yyyy', { locale: getDateLocale() }),
                  })}
                </p>
              </div>
              <Button
                size="sm"
                variant={r.suspended ? 'outline' : 'destructive'}
                disabled={suspension.isPending}
                onClick={() => toggle(r.targetId, !r.suspended)}
              >
                {r.suspended ? t('reportsRestore') : t('reportsHide')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
