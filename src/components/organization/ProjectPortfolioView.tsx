// ═══════════════════════════════════════════════════════════════════
// Vue « Portefeuille » de l'onglet Projets (M2, audit)
//
// Une ligne par projet, aucune tâche : santé, retards, prochaine échéance, date
// de fin, responsable, avancement. Un dirigeant y voit en quelques secondes
// quel projet demande son attention.
//
// Recherche et tri sont faits par l'appelant (`portfolio.helpers`), pour que
// la liste de cartes et ce tableau montrent exactement le même ensemble.
// ═══════════════════════════════════════════════════════════════════

import { useState } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject, TeamProjectDependency, TeamProjectTaskStats, TeamTask } from '@/modules/team-projects';
import { projectProgressOf, openBlockers } from './portfolio.helpers';
import ProjectBulkBar from './ProjectBulkBar';
import ProjectPortfolioRow, { type RowPanel } from './ProjectPortfolioRow';
import type { PortfolioRowActions } from './ProjectRowMenu';
import { useT } from '@/i18n/useT';

export type { PortfolioRowActions };

interface ProjectPortfolioViewProps {
  rowActions?: PortfolioRowActions;
  projects: TeamProject[];
  tasks: TeamTask[];
  /** Avancement compté par le serveur (mig. 191) — prioritaire sur `tasks`. */
  statsById?: Map<string, TeamProjectTaskStats>;
  members: OrgMember[];
  teams: OrgTeam[];
  dependencies: TeamProjectDependency[];
  /** Tous les projets visibles, pour nommer un bloqueur hors du filtre courant. */
  allProjects: TeamProject[];
  onOpenProject: (projectId: string) => void;
  /** Le responsable d'un projet est invité à faire le point de la semaine. */
  currentUserId?: string;
  /**
   * Actions groupées (audit) : `project.edit` pour le statut et
   * le responsable, `project.delete` pour l'archivage. Sans l'un ni l'autre,
   * la sélection n'est pas proposée.
   */
  canBulkEdit?: boolean;
  canBulkArchive?: boolean;
  /** Sélection ouverte par la pastille « Sélectionner » des préréglages. */
  selectMode?: boolean;
  onExitSelect?: () => void;
}

/** Ce qui est déplié sous une ligne : un seul à la fois. */
type Unfolded = { id: string; what: RowPanel } | null;

const ProjectPortfolioView = ({
  projects, tasks, statsById, members, teams, dependencies, allProjects, onOpenProject, currentUserId,
  canBulkEdit = false, canBulkArchive = false, selectMode = false, onExitSelect, rowActions,
}: ProjectPortfolioViewProps) => {
  const { t: ta } = useT('orgAdmin');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [unfolded, setUnfolded] = useState<Unfolded>(null);
  const toggle = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const exitSelect = () => { onExitSelect?.(); setSelectedIds(new Set()); };
  const { t: pf } = useT('portfolio');
  const memberById = new Map(members.map((m) => [m.userId, m]));
  const teamById = new Map(teams.map((tm) => [tm.id, tm]));

  return (
    <>
    <div className="relative rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] overflow-x-auto">
      <table className="w-full text-sm" aria-label={pf('tableAria')}>
        <thead>
          <tr className="text-left text-caption font-semibold uppercase tracking-wide text-[rgb(var(--color-text-muted))] border-b border-[rgb(var(--color-border))]">
            {selectMode && <th scope="col" className="px-3 py-2.5 w-8"><span className="sr-only">{ta('bulk.selectProjects')}</span></th>}
            <th scope="col" className="px-3 py-2.5">{pf('col.project')}</th>
            <th scope="col" className="px-3 py-2.5">{pf('attention.health')}</th>
            <th scope="col" className="px-3 py-2.5">{pf('attention.colOverdue')}</th>
            <th scope="col" className="px-3 py-2.5 hidden md:table-cell">{pf('attention.colNext')}</th>
            <th scope="col" className="px-3 py-2.5 hidden md:table-cell">{pf('attention.colEnd')}</th>
            <th scope="col" className="px-3 py-2.5 hidden lg:table-cell">{pf('col.owner')}</th>
            <th scope="col" className="px-3 py-2.5 hidden lg:table-cell">{pf('col.progress')}</th>
            <th scope="col" className="px-2 py-2.5 w-10"><span className="sr-only">{pf('actions.open')}</span></th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <ProjectPortfolioRow
              key={project.id}
              project={project}
              tasks={tasks}
              stats={statsById?.get(project.id)}
              progress={projectProgressOf(project.id, tasks, statsById)}
              owner={project.ownerId ? memberById.get(project.ownerId) : undefined}
              team={project.teamId ? teamById.get(project.teamId) : undefined}
              blockers={openBlockers(project.id, dependencies, allProjects)}
              members={members}
              currentUserId={currentUserId}
              rowActions={rowActions}
              onOpenProject={onOpenProject}
              selectMode={selectMode}
              selected={selectedIds.has(project.id)}
              onToggle={toggle}
              unfolded={unfolded?.id === project.id ? unfolded.what : null}
              onUnfold={(what) => setUnfolded(what ? { id: project.id, what } : null)}
            />
          ))}
        </tbody>
      </table>
    </div>
    {selectMode && (
      <ProjectBulkBar
        selected={projects.filter((p) => selectedIds.has(p.id))}
        members={members}
        canEdit={canBulkEdit}
        canArchive={canBulkArchive}
        onDone={() => setSelectedIds(new Set())}
        onExit={exitSelect}
      />
    )}
    </>
  );
};

export default ProjectPortfolioView;
