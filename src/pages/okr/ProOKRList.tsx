import React from 'react';
import { useNavigate } from 'react-router';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useActiveOrganization } from '@/modules/organizations/ActiveOrgContext';
import { useTeamCategories } from '@/modules/team-categories';
import { useTeamOKRsAcrossOrgs, type TeamOKR } from '@/modules/team-okrs';
import { effectiveKrRatio, okrRatioPercent } from '@/components/organization/okr-execution.helpers';
import { useOkrExecution } from '@/components/organization/use-okr-execution';
import { buildOrgLink } from '@/components/organization/deep-link.helpers';
import { formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import OKRListRow, { OKRGroup, OKRList, OKR_GROUP_TITLE } from './OKRListRow';
import { isMyTeamKR, myProOkrs } from './pro-okrs';

const percent = (value: number) => formatNumber(value / 100, { style: 'percent', maximumFractionDigits: 0 });

const OrgGroup = ({ name, okrs, userId, wide, reserveArchive, onOpen }: {
  name: string;
  okrs: TeamOKR[];
  userId: string;
  wide: boolean;
  reserveArchive: boolean;
  onOpen: (okr: TeamOKR) => void;
}) => {
  const { t } = useT('okr');
  const { links, statsById } = useOkrExecution(okrs[0].orgId);
  const { data: categories = [] } = useTeamCategories(okrs[0].orgId);
  return (
    <section className="[section+&]:mt-3 [section+&]:border-t [section+&]:border-[rgb(var(--color-border))] [section+&]:pt-4">
      <h2 className={OKR_GROUP_TITLE}>{t('board.withOrg', { org: name })}</h2>
      <OKRList wide={wide}>
        {okrs.map((okr) => (
          <li key={okr.id}>
            <OKRListRow
              title={okr.title}
              progress={okrRatioPercent(okr.keyResults, links, statsById)}
              krs={{ done: okr.keyResults.filter((kr) => effectiveKrRatio(kr, links, statsById) >= 1).length, total: okr.keyResults.length }}
              category={categories.find((c) => c.id === okr.categoryId)}
              endDate={okr.endDate}
              wide={wide}
              action={null}
              reserveArchive={reserveArchive}
              onClick={() => onOpen(okr)}
              status={(
                <span className="flex items-center gap-1 text-[rgb(var(--color-text-muted))]">
                  {t('board.yourShare', { percent: percent(okrRatioPercent(okr.keyResults.filter((kr) => isMyTeamKR(kr, userId)), links, statsById)) })}
                  <ArrowUpRight size={13} aria-hidden="true" />
                  <span className="sr-only">{t('pro.openInOrg')}</span>
                </span>
              )}
            />
          </li>
        ))}
      </OKRList>
    </section>
  );
};

/** Les OKR d'entreprise dont je porte un résultat clé ; un clic ouvre l'espace entreprise, où ils se pilotent. */
const ProOKRList: React.FC<{ query: string; wide: boolean; reserveArchive: boolean }> = ({ query, wide, reserveArchive }) => {
  const { t } = useT('okr');
  const { user } = useAuth();
  const navigate = useNavigate();
  const { organizations, setActiveOrgId } = useActiveOrganization();
  const teamOkrs = useTeamOKRsAcrossOrgs(organizations.map((o) => o.id));
  if (!user) return null;
  const mine = myProOkrs(teamOkrs, user.id).filter((o) => !query || o.title.toLocaleLowerCase().includes(query));

  if (mine.length === 0) return null;
  return (
    <OKRGroup aria-label={t('pro.sectionTitle')}>
      {organizations.map((org) => {
        const okrs = mine.filter((o) => o.orgId === org.id);
        return okrs.length > 0 && (
          <OrgGroup
            key={org.id}
            name={org.name}
            okrs={okrs}
            userId={user.id}
            wide={wide}
            reserveArchive={reserveArchive}
            onOpen={(okr) => { setActiveOrgId(okr.orgId); navigate(buildOrgLink('okr', { okr: okr.id })); }}
          />
        );
      })}
    </OKRGroup>
  );
};

export default ProOKRList;
