// Le texte de chaque pastille de filtre actif.

import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject } from '@/modules/team-projects';
import type { Translator } from '@/i18n/useT';
import type { OrgTaskFilters } from './task-filters';
import type { ChipKind } from './team-tasks-chips.helpers';
import { priorityWordsOf } from './priority-words';

export interface ChipLabelContext {
  t: Translator<'portfolio'>['t'];
  filters: OrgTaskFilters;
  currentUserId?: string;
  members: OrgMember[];
  teams: OrgTeam[];
  projects: TeamProject[];
  categoryNameOf: (id: string) => string | undefined;
}

const day = (iso: string) => format(parseISO(iso), 'd MMM', { locale: getDateLocale() });

const dueLabel = ({ t, filters }: ChipLabelContext): string => {
  if (filters.dueFrom && filters.dueTo) return t('lot7Tasks.chipDueRange', { from: day(filters.dueFrom), to: day(filters.dueTo) });
  return filters.dueFrom
    ? t('lot7Tasks.chipDueFrom', { from: day(filters.dueFrom) })
    : t('lot7Tasks.chipDueTo', { to: day(filters.dueTo) });
};

const LABELS: Record<ChipKind, (c: ChipLabelContext) => string> = {
  q: ({ t, filters }) => t('lot7Tasks.chipSearch', { value: filters.q.trim() }),
  assignee: ({ t, filters, currentUserId, members }) => t('lot7Tasks.chipPerson', {
    name: filters.assignees
      .map((id) => (id === currentUserId ? t('lot7Tasks.you') : members.find((m) => m.userId === id)?.displayName ?? t('lot7Tasks.notFound')))
      .join(', '),
  }),
  team: ({ t, filters, teams }) => t('lot7Tasks.chipTeam', {
    name: filters.team === 'org' ? t('lot7Tasks.noTeam') : teams.find((x) => x.id === filters.team)?.name ?? t('lot7Tasks.notFound'),
  }),
  project: ({ t, filters, projects }) => t('lot7Tasks.chipProject', { name: projects.find((p) => p.id === filters.project)?.name ?? t('lot7Tasks.notFound') }),
  status: ({ t, filters }) => (filters.status === 'doneThisWeek' ? t('lot7Tasks.chipDoneThisWeek') : t('lot7Tasks.chipAllStatuses')),
  priorities: ({ t, filters }) => t('lot7Tasks.chipPriority', { value: filters.priorities.map(priorityWordsOf).join(', ') }),
  due: dueLabel,
  noDue: ({ t }) => t('lot7Tasks.chipNoDue'),
  category: ({ t, filters, categoryNameOf }) => t('lot7Tasks.chipCategory', { name: categoryNameOf(filters.category as string) ?? t('lot7Tasks.notFound') }),
  blocked: ({ t }) => t('lot7Tasks.chipBlocked'),
};

export const chipLabelOf = (kind: ChipKind, context: ChipLabelContext): string => LABELS[kind](context);
