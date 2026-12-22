import { useNavigate } from 'react-router';
import { CommandGroup, CommandItem } from '@/components/ui/command';
import { useAuth } from '@/modules/auth/AuthContext';
import { useActiveOrganization } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { useProjectShortcuts } from './org-page.hooks';

/**
 * Projets ouverts récemment, en tête de la palette tant que rien n'est tapé.
 * La barre de gauche ne garde que les épinglés.
 */
const OrgRecentProjects = ({ onDone }: { onDone: () => void }) => {
  const { t } = useT('overlays');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeOrg } = useActiveOrganization();
  const { recent } = useProjectShortcuts(activeOrg?.id, user?.id);
  if (recent.length === 0) return null;
  return (
    <CommandGroup heading={t('palette.orgRecent')}>
      {recent.map((project) => (
        <CommandItem
          key={project.id}
          value={`recent-project-${project.id}`}
          onSelect={() => { navigate(project.href); onDone(); }}
        >
          <span className="w-4 flex justify-center shrink-0" aria-hidden="true">
            <span className={`size-2 rounded-full ${project.dotClass}`} />
          </span>
          <span className="truncate">{project.label}</span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
};

export default OrgRecentProjects;
