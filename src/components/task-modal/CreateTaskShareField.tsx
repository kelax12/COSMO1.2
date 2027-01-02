// Collaborateurs d'une tâche : les noms sur la fiche, le choix dans
// une pop-up posée par-dessus.
import { Suspense, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useT } from '@/i18n/useT';
import type { DesktopCollaboratorsStepProps } from './DesktopCollaboratorsStep';

const DesktopCollaboratorsStep = lazyWithRetry(() => import('./DesktopCollaboratorsStep'));

const CreateTaskShareField = (p: DesktopCollaboratorsStepProps) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const [open, setOpen] = useState(false);
  // Sur une tâche reçue, le propriétaire est nommé comme tel.
  const nameOf = (id: string) => {
    const { name } = p.displayInfo(id);
    return !p.isTaskOwner && id === p.task?.userId ? `${name} (${t('modal.owner')})` : name;
  };

  return (
    <section aria-label={t('collaborators.heading')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('collaborators.headingCount', { count: p.collaborators.length })}</h3>
        {p.isTaskOwner && <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-label font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-9">
          <Plus size={14} aria-hidden="true" /> {tCommon('actions.add')}
        </button>}
      </div>
      {p.collaborators.length > 0 && (
        <ul>
          {p.collaborators.map((id) => (
            <li key={id} className="group/person -mx-2 flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]">
              <span className="min-w-0 flex-1 truncate">{nameOf(id)}</span>
              {/* Au survol du nom ou au clavier ; toujours là sans survol possible. Part avec « Enregistrer ». */}
              {p.isTaskOwner && (
                <button
                  type="button"
                  onClick={() => p.handleRemoveCollaborator(id)}
                  aria-label={t('collaborators.removeNamed', { name: nameOf(id) })}
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-error))] opacity-0 hover:bg-red-500/10 focus-visible:opacity-100 group-hover/person:opacity-100 [@media(hover:none)]:opacity-100"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent overlayClassName="backdrop-blur-none" className="flex max-h-[80dvh] flex-col gap-2 overflow-hidden sm:max-w-[34rem]">
          <DialogHeader>
            <DialogTitle className="sr-only">{t('collaborators.heading')}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto">
            <Suspense fallback={null}><DesktopCollaboratorsStep {...p} /></Suspense>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="min-h-10 shrink-0 self-end rounded-lg px-4 text-sm font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]">
            {tCommon('actions.confirm')}
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default CreateTaskShareField;
