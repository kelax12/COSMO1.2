// Point hebdomadaire d'un projet : santé préremplie, faits du jour, un clic.
//
// La base ne date que les CHANGEMENTS de santé ou de note (trigger de la mig.
// 190). La note publiée commence donc par les faits datés : deux points de
// semaines différentes diffèrent toujours, et chacun est daté.

import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { useUpdateTeamProject, type TeamProject, type TeamProjectHealth } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { HEALTH_DOT, HEALTHS } from './health-state.helpers';
import type { ProjectFacts } from './project-attention.helpers';

const COMMENT_MAX = 700;

interface ProjectCheckinProps {
  project: TeamProject;
  facts: ProjectFacts;
  onClose: () => void;
  /** Proposé depuis la liste, où le statut n'a pas d'autre commande. */
  onMarkDone?: () => void;
}

const ProjectCheckin = ({ project, facts, onClose, onMarkDone }: ProjectCheckinProps) => {
  const { t: pf, tp } = useT('portfolio');
  const update = useUpdateTeamProject(project.orgId);
  const [health, setHealth] = useState<TeamProjectHealth | ''>(project.health ?? '');
  const [comment, setComment] = useState('');
  const shortDate = (d: Date) => format(d, 'd MMM', { locale: getDateLocale() });

  const factsLine = pf('attention.factsLine', {
    date: shortDate(new Date()),
    facts: [
      tp('attention.overdue', facts.overdue),
      tp('attention.doneLately', facts.doneLately),
      project.dueDate
        ? pf('dueOn', { date: shortDate(parseISO(project.dueDate)) })
        : pf('attention.endUnset'),
    ].join(', '),
  });

  const publish = () => {
    if (!health) return;
    const healthNote = [factsLine, comment.trim()].filter(Boolean).join('\n');
    update.mutate({ projectId: project.id, input: { health, healthNote } }, { onSuccess: onClose });
  };

  return (
    <form
      aria-label={pf('attention.checkinAria', { name: project.name })}
      onSubmit={(e) => { e.preventDefault(); publish(); }}
      className="space-y-2.5 whitespace-normal text-left"
    >
      <div role="radiogroup" aria-label={pf('attention.health')} className="flex flex-wrap gap-1.5">
        {HEALTHS.map((h) => (
          <button
            key={h}
            type="button"
            role="radio"
            aria-checked={health === h}
            onClick={() => setHealth(h)}
            className={`inline-flex items-center gap-1.5 h-11 md:h-8 px-3 rounded-lg text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] ${
              health === h
                ? 'border-[rgb(var(--color-accent))] bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-primary))]'
                : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${HEALTH_DOT[h]}`} aria-hidden="true" />
            {pf(`health.${h}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-[rgb(var(--color-text-muted))]">{factsLine}</p>
      <label className="block">
        <span className="sr-only">{pf('health.noteLabel')}</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={COMMENT_MAX}
          rows={2}
          placeholder={pf('health.notePlaceholder')}
          className="w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-3 py-2 text-sm text-[rgb(var(--color-text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
        />
      </label>
      {(health === 'at_risk' || health === 'off_track') && (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{pf('health.notifyHint')}</p>
      )}
      <div className="flex items-center justify-end gap-2 flex-wrap">
        {onMarkDone && (
          <button type="button" onClick={() => { onMarkDone(); onClose(); }} className="mr-auto h-11 md:h-8 px-3 rounded-lg text-xs font-semibold text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
            {pf('attention.markDone')}
          </button>
        )}
        <button type="button" onClick={onClose} className="h-11 md:h-8 px-3 rounded-lg text-xs font-semibold text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]">
          {pf('health.cancel')}
        </button>
        <button type="submit" disabled={!health || update.isPending} className="h-11 md:h-8 px-4 rounded-lg text-xs font-semibold bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] disabled:opacity-60">
          {pf('attention.publish')}
        </button>
      </div>
    </form>
  );
};

export default ProjectCheckin;
