import type { OrgMember } from '@/modules/organizations';
import { useAwayLabel } from './absence-labels';

/** « Absent du ... au ... » sous le nom, dans un choix de personne. Rien sans absence à venir. */
const AwayNote = ({ member }: { member: OrgMember }) => {
  const label = useAwayLabel(member.orgId)(member.userId);
  return label ? <span className="block text-xs whitespace-normal text-[rgb(var(--color-text-secondary))]">{label}</span> : null;
};

export default AwayNote;
