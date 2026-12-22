// Le compte rendu : prérempli, modifiable, enregistré, copiable. Envoyé à personne.
import { useState } from 'react';
import { Copy, Save } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { REPORT_MAX } from './weekly-review-report';
import { PRIMARY, SECONDARY } from './apercu-decisions.styles';
import { Block } from './WeeklyReviewBlocks';

export const REPORT_FIELD_ID = 'weekly-review-report';

interface Props {
  text: string;
  /** Retouché à la main : on propose de reprendre les faits. */
  edited: boolean;
  saved: boolean;
  saving: boolean;
  onEdit: (text: string | null) => void;
  onSave: () => Promise<void>;
}

const WeeklyReviewReport = ({ text, edited, saved, saving, onEdit, onSave }: Props) => {
  const { t } = useT('orgAdmin');
  const [copyStatus, setCopyStatus] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus(t('lot8Review.copied'));
    } catch {
      setCopyStatus(t('lot8Review.copyFailed'));
    }
  };

  return (
    <Block id="review-report" title={t('lot8Review.reportTitle')}>
      <label htmlFor={REPORT_FIELD_ID} className="block mb-2 text-xs text-[rgb(var(--color-text-muted))]">{t('lot8Review.reportHint')}</label>
      <textarea
        id={REPORT_FIELD_ID}
        value={text}
        onChange={(e) => { setCopyStatus(''); onEdit(e.target.value); }}
        rows={Math.min(18, Math.max(8, text.split('\n').length + 1))}
        maxLength={REPORT_MAX}
        className="w-full px-3 py-2 rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-background))] text-base md:text-sm text-[rgb(var(--color-text-primary))] resize-y focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={PRIMARY} disabled={saving || saved} onClick={() => { setCopyStatus(''); void onSave(); }}>
          <Save size={14} aria-hidden="true" /> {t('weeklyReview.save')}
        </button>
        <button type="button" className={SECONDARY} onClick={copy}>
          <Copy size={14} aria-hidden="true" /> {t('lot8Review.copy')}
        </button>
        {edited && !saved && (
          <button type="button" className={SECONDARY} onClick={() => onEdit(null)}>{t('lot8Review.backToFacts')}</button>
        )}
        <p role="status" className="text-xs text-[rgb(var(--color-text-muted))]">
          {copyStatus || (saved ? t('lot8Review.saved') : '')}
        </p>
      </div>
    </Block>
  );
};

export default WeeklyReviewReport;
