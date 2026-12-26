import { useState } from 'react';
import { Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Label } from '@/components/ui/label';
import { useT } from '@/i18n/useT';

/** Titre « Résultats clés » et son explication, au survol, au focus et au clic (seul chemin au doigt). */
const KeyResultsLabel = () => {
  const { t } = useT('okr');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Label className="max-sm:text-label max-sm:text-[rgb(var(--color-text-muted))]">{t('modal.keyResults')}</Label>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          type="button"
          aria-label={t('modal.keyResultsInfo')}
          // Radix ferme l'infobulle au clic : on l'en empêche, le clic l'ouvre.
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => { e.preventDefault(); setOpen(true); }}
          className="flex size-6 items-center justify-center rounded-full text-[rgb(var(--color-text-muted))] transition-colors hover:text-[rgb(var(--color-text-primary))]"
        >
          <Info size={15} aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent
          sideOffset={6}
          className="z-[60] rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2.5 py-1 text-xs font-medium text-[rgb(var(--color-text-primary))] shadow-md [&>svg]:hidden"
        >
          {t('modal.keyResultsInfo')}
        </TooltipContent>
      </Tooltip>
    </>
  );
};

export default KeyResultsLabel;
