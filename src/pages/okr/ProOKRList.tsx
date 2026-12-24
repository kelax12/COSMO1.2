import React from 'react';
import { useNavigate } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useActiveOrganization } from '@/modules/organizations/ActiveOrgContext';
import { useTeamOKRsAcrossOrgs, type TeamOKR } from '@/modules/team-okrs';
import { okrRatioPercent } from '@/components/organization/okr-execution.helpers';
import { useOkrExecution } from '@/components/organization/use-okr-execution';
import { buildOrgLink } from '@/components/organization/deep-link.helpers';
import { formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import OKRPanelFrame from './OKRPanelFrame';
import { isMyTeamKR, myProOkrs } from './pro-okrs';

const percent = (value: number) => formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 });

const OrgGroup = ({ name, okrs, userId, onOpen }: {
  name: string;
  okrs: TeamOKR[];
  userId: string;
  onOpen: (okr: TeamOKR) => void;
}) => {
  const { t } = useT('okr');
  const { links, statsById } = useOkrExecution(okrs[0].orgId);
  return (
    <section className="mt-8">
      <h2 className="pb-3 text-sm text-[rgb(var(--color-text-secondary))]">{t('board.withOrg', { org: name })}</h2>
      <ul className="space-y-4">
        {okrs.map((okr) => (
          <li key={okr.id}>
            <OKRPanelFrame
              title={okr.title}
              heading="h3"
              progress={okrRatioPercent(okr.keyResults, links, statsById)}
              onToggle={() => onOpen(okr)}
              status={(
                <p className="flex items-center gap-1 text-[rgb(var(--color-text-secondary))]">
                  {t('board.yourShare', { percent: percent(okrRatioPercent(okr.keyResults.filter((kr) => isMyTeamKR(kr, userId)), links, statsById)) })}
                  <ArrowUpRight size={14} aria-hidden="true" />
                  <span className="sr-only">{t('pro.openInOrg')}</span>
                </p>
              )}
            />
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Les OKR d'entreprise dont je porte un résultat clé ; un clic ouvre l'espace entreprise, où ils se pilotent. */
const ProOKRList: React.FC<{ query: string }> = ({ query }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { organizations, setActiveOrgId } = useActiveOrganization();
  const teamOkrs = useTeamOKRsAcrossOrgs(organizations.map((o) => o.id));
  if (!user) return null;
  const mine = myProOkrs(teamOkrs, user.id).filter((o) => !query || o.title.toLocaleLowerCase().includes(query));

  return organizations.map((org) => {
    const okrs = mine.filter((o) => o.orgId === org.id);
    return okrs.length > 0 && (
      <OrgGroup
        key={org.id}
        name={org.name}
        okrs={okrs}
        userId={user.id}
        onOpen={(okr) => { setActiveOrgId(okr.orgId); navigate(buildOrgLink('okr', { okr: okr.id })); }}
      />
    );
  });
};

export default ProOKRList;
