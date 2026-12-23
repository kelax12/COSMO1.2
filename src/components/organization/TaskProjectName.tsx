import { useTeamProjects } from '@/modules/team-projects';

/** Projet d'une tâche proposée en dépendance : deux projets ont souvent des tâches de même nom. */
const TaskProjectName = ({ orgId, projectId }: { orgId: string; projectId: string }) => {
  const { data: projects = [] } = useTeamProjects(orgId);
  const name = projects.find((p) => p.id === projectId)?.name;
  if (!name) return null;
  return <span className="max-w-[40%] shrink-0 truncate text-xs text-[rgb(var(--color-text-muted))]">{name}</span>;
};

export default TaskProjectName;
