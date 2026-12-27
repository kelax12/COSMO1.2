import { useT } from '@/i18n/useT';

interface LoadFailedProps {
  /** Rien ne s'affiche tant que la lecture n'a pas échoué. */
  when: boolean;
  message: string;
  onRetry: () => void;
  className?: string;
}

/** Une lecture en échec se dit et se réessaie : jamais montrée comme une liste vide. */
export const LoadFailed = ({ when, message, onRetry, className = '' }: LoadFailedProps) => {
  const { t } = useT('common');
  if (!when) return null;
  return (
    <p role="alert" className={`text-sm text-[rgb(var(--color-danger-text))] ${className}`}>
      {message}{' '}
      <button type="button" onClick={onRetry} className="min-h-11 font-semibold underline">{t('pageError.retry')}</button>
    </p>
  );
};
