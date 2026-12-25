import { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { DatePopup } from '@/components/ui/date-picker';
import { useT } from '@/i18n/useT';
import { getTimezonePref, todayKeyInTz } from '@/lib/timezone';
import { getSnoozeOptions } from '@/modules/tasks/snooze';

/**
 * « Tout replanifier » : demain, la semaine prochaine, ou une date choisie.
 * ⚠️ Le calendrier s'ouvre depuis `onSelect`, hors du menu : monté dans un
 * popover ancré au menu, il se refermait avec lui (course au focus de Radix).
 */
export default function RescheduleAllMenu({ onSnoozeAll, className }: {
  onSnoozeAll: (deadline: string) => void;
  className: string;
}) {
  const { t } = useT('tasks');
  const [showCalendar, setShowCalendar] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={className}>{t('table.rescheduleAllBtn')}</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {getSnoozeOptions().map((opt) => (
            <DropdownMenuItem key={opt.id} onClick={() => onSnoozeAll(opt.deadline)}>
              {t(opt.labelKey)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onSelect={() => setShowCalendar(true)}>
            {t('table.pickADate')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {showCalendar && (
        <DatePopup
          title={t('table.rescheduleAll')}
          // 🔴 `todayKeyInTz` et jamais la date MACHINE : la borne écrit une
          // échéance, et une échéance suit le fuseau CHOISI.
          minDate={todayKeyInTz(getTimezonePref())}
          allowClear={false}
          onClose={() => setShowCalendar(false)}
          onSelect={(date) => { if (date) onSnoozeAll(date); }}
        />
      )}
    </>
  );
}
