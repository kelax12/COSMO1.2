import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { useT } from '@/i18n/useT';

interface AbsenceShellProps {
  title: string;
  intro?: ReactNode;
  wide?: boolean;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
}

export const PRIMARY_BUTTON = 'min-h-11 px-4 rounded-xl text-sm font-semibold bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))] disabled:opacity-50';
export const SECONDARY_BUTTON = 'min-h-11 px-4 rounded-xl border border-[rgb(var(--color-border))] text-sm font-semibold text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-50';

/** Une lecture a échoué : le dire, et proposer de recommencer. */
export const LoadFailed = ({ retry }: { retry: () => void }) => {
  const { t } = useT('orgAdmin');
  return (
    <p role="alert" className="text-sm text-[rgb(var(--color-danger-text))]">
      {t('lot9Absences.loadFailed')}{' '}
      <button type="button" onClick={retry} className="min-h-11 font-semibold underline">{t('lot9Absences.retry')}</button>
    </p>
  );
};

/** Cadre des fenêtres d'absence : feuille en bas sur mobile, centrée ensuite. Le pied reste visible. */
const AbsenceShell = ({ title, intro, wide = false, busy, onClose, children, footer }: AbsenceShellProps) => {
  const { t } = useT('org');
  const close = () => { if (!busy) onClose(); };
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({ open: true, onClose: close, label: title });

  return createPortal(
    <div
      className="modal-overlay fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm sm:p-4"
      onClick={close}
    >
      <div
        ref={ref}
        {...dialogProps}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'} max-h-[92vh] flex flex-col rounded-t-[28px] sm:rounded-2xl bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-[rgb(var(--color-text-primary))] break-words">{title}</h2>
            {intro && <p className="text-sm text-[rgb(var(--color-text-secondary))] mt-1">{intro}</p>}
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label={t('common.close')}
            className="min-w-11 min-h-11 flex items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 space-y-4">{children}</div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 px-5 py-4 border-t border-[rgb(var(--color-border))]">
          {footer}
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default AbsenceShell;
