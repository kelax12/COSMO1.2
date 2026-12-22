import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import OrgReportsSection from './OrgReportsSection';

/** Section Rapports (`/entreprise/reports`) : l'écran des rapports d'activité, sous son titre. */
const OrgReportsPage = ({ orgId, members, currentUserId }: { orgId: string; members: OrgMember[]; currentUserId?: string }) => {
  const { t } = useT('orgAdmin');
  return (
    <section className="max-w-5xl space-y-4">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-[rgb(var(--color-text-primary))]">
          {t('reports.title')}
          <span className="px-1.5 py-0.5 rounded-md text-caption font-semibold uppercase tracking-wide bg-[rgb(var(--color-accent)/0.12)] text-[rgb(var(--color-accent))]">
            {t('reports.beta')}
          </span>
        </h2>
        <p className="text-sm text-[rgb(var(--color-text-muted))]">{t('reports.betaHint')}</p>
      </div>
      <OrgReportsSection orgId={orgId} members={members} currentUserId={currentUserId} />
    </section>
  );
};

export default OrgReportsPage;
