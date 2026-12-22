// Santé d'un projet : l'état et sa description, préremplis, un clic. La note
// repart avec la santé : ce qui est affiché est toujours ce qui a été relu.

import { useEffect, useRef, useState } from 'react';
import {
  useUpdateTeamProject, type TeamProject, type TeamProjectHealth,
} from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import HealthChoices from './HealthChoices';

const NOTE_MAX = 1000;

interface ProjectCheckinProps {
  project: TeamProject;
  onClose: () => void;
  /** Ouvert par un bouton qui disparaît : le focus suit dans le formulaire. */
  focusOnOpen?: boolean;
  /** Proposé depuis la liste, où le statut n'a pas d'autre commande. */
  onMarkDone?: () => void;
}

const ProjectCheckin = ({ project, onClose, focusOnOpen, onMarkDone }: ProjectCheckinProps) => {
  const { t: pf } = useT('portfolio');
  const update = useUpdateTeamProject(project.orgId);
  const [health, setHealth] = useState<TeamProjectHealth | ''>(project.health ?? '');
  const [comment, setComment] = useState(project.healthNote ?? '');
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (focusOnOpen) formRef.current?.querySelector<HTMLButtonElement>('[role="radio"]')?.focus();
  }, [focusOnOpen]);
  const publish = () => {
    if (!health) return;
    update.mutate({ projectId: project.id, input: { health, healthNote: comment.trim() } }, { onSuccess: onClose });
  };

  return (
    <form
      ref={formRef}
      aria-label={pf('attention.checkinAria', { name: project.name })}
      onSubmit={(e) => { e.preventDefault(); publish(); }}
      className="space-y-2.5 whitespace-normal text-left"
    >
      <HealthChoices value={health} onChange={setHealth} />
      <label className="block">
        <span className="sr-only">{pf('health.noteLabel')}</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={NOTE_MAX}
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
