// ═══════════════════════════════════════════════════════════════════
// EventModalFormDesktop — corps desktop de EventModal
// ═══════════════════════════════════════════════════════════════════
// Extrait verbatim de EventModalForm (branche desktop), piloté par props.
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { Button } from '@/components/ui/button';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import TaskProperty, { TaskChoices } from '@/components/organization/TaskProperty';
import { SHEET_GRID, SHEET_SIDE, SheetDescriptionField, SheetTitleField } from '@/components/sheet-fields';
import CategoryProperty from '@/components/category/CategoryProperty';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import type { EventRecurrence } from '@/modules/events';
import { DAY_LABEL_KEYS, formatEventDuration } from './helpers';
import type { EventModalFormBodyProps } from './event-modal-form.types';
import { useT } from '@/i18n/useT';

const EventModalFormDesktop: React.FC<EventModalFormBodyProps> = ({
  mode, onClose,
  title, setTitle, startDate, setStartDate, startTime, setStartTime,
  endDate, setEndDate, endTime, setEndTime, notes, setNotes, color, setColor,
  recurrence, setRecurrence, recurrenceDays, setShowDaysModal,
  setIsColorSettingsOpen,
  categories, lockedSet, register, isInvalid,
  handleFieldChange, handleSubmit, handleDelete, handleDuplicate,
  getHeaderTitle, getSubmitButtonText,
}) => {
  const { t } = useT('eventModal');
  const { t: tCommon } = useT('common');
  const duration = formatEventDuration(startDate, startTime, endDate, endTime);
  // « fin avant début » est un fait rendu par le helper ; sa phrase vit ici.
  const durationText = duration === null
    ? null
    : duration.kind === 'invalid' ? t('endBeforeStart') : duration.text;

  const [openRow, setOpenRow] = useState<string | null>(null);
  const row = (id: string) => ({ open: openRow === id, onToggle: () => setOpenRow(openRow === id ? null : id) });
  const date = startDate ? new Date(startDate + 'T12:00:00') : null;
  const recurrenceLabel = {
    none: t('form.recurrenceNone'), daily: t('form.recurrenceDaily'), weekly: t('form.recurrenceWeekly'), custom: t('form.recurrenceCustom'),
  } as Record<EventRecurrence, string>;

  const timeRow = (name: 'startTime' | 'endTime', label: string, value: string, setter: typeof setStartTime) => (
    <div ref={register(name)} className="flex items-center justify-between gap-3 border-b border-[rgb(var(--color-border))] py-1.5 md:border-0">
      <label htmlFor={`event-${name}`} className="text-label text-[rgb(var(--color-text-muted))]">{label}</label>
      <input
        id={`event-${name}`}
        type="time"
        value={value}
        onChange={(e) => handleFieldChange(name, setter, e.target.value)}
        aria-invalid={isInvalid(name)}
        className="min-h-9 rounded-lg bg-transparent px-2 text-sm font-medium text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-500"
      />
    </div>
  );

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 pl-6 pr-3 pt-3">
        <h2 className="min-w-0 flex-1 truncate text-label text-[rgb(var(--color-text-muted))]">{getHeaderTitle()}</h2>
        <button
          onClick={onClose}
          type="button"
          aria-label={tCommon('actions.close')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))]"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div data-scroll-area className={`${SHEET_GRID} md:min-h-[24rem]`}>
          <div className="space-y-4 px-6 pt-2 pb-4">
            <div ref={register('title')}>
              <SheetTitleField
                id="event-title"
                label={t('title')}
                value={title}
                onChange={(v) => handleFieldChange('title', setTitle, v)}
                placeholder={t('titlePlaceholder')}
                invalid={isInvalid('title')}
                readOnly={lockedSet.has('title')}
                autoFocus={mode !== 'edit'}
              />
            </div>
            <SheetDescriptionField
              id="event-notes"
              label={t('descriptionTitle')}
              value={notes}
              onChange={(v) => handleFieldChange('notes', setNotes, v)}
              placeholder={t('descriptionPlaceholder')}
            />
          </div>

          <div className={SHEET_SIDE}>
            <div className="md:space-y-2">
              <div ref={register('date')}>
                <TaskProperty
                  {...row('date')}
                  popup
                  readOnly={lockedSet.has('startDate')}
                  label={t('date')}
                  value={date ? format(date, 'EEE d MMM yyyy', { locale: getDateLocale() }) : <span className={isInvalid('date') ? 'text-red-600' : 'font-normal text-[rgb(var(--color-text-muted))]'}>{t('datePlaceholder')}</span>}
                >
                  {(close) => (
                    <div className="[&_[data-slot=calendar]]:bg-transparent">
                      <DateCalendarPanel
                        value={startDate}
                        onSelect={(day) => {
                          if (!day) return;
                          handleFieldChange('startDate', setStartDate, day);
                          handleFieldChange('endDate', setEndDate, day);
                          close();
                        }}
                      />
                    </div>
                  )}
                </TaskProperty>
              </div>
              {timeRow('startTime', t('start'), startTime, setStartTime)}
              {timeRow('endTime', t('end'), endTime, setEndTime)}
              {durationText && (
                <p className="py-1.5 text-label text-[rgb(var(--color-text-muted))]">{t('totalDuration')} : <span className="font-medium text-[rgb(var(--color-text-primary))]">{durationText}</span></p>
              )}

              <TaskProperty {...row('recurrence')} label={t('recurrence')} value={recurrenceLabel[recurrence]}>
                {(close) => (
                  <TaskChoices
                    label={t('recurrenceAria')}
                    choices={(['none', 'daily', 'weekly', 'custom'] as const).map((r) => ({ value: r as string, label: recurrenceLabel[r] }))}
                    current={recurrence}
                    onPick={(r) => {
                      setRecurrence(r as EventRecurrence);
                      close();
                      if (r === 'custom') setShowDaysModal(true);
                    }}
                  />
                )}
              </TaskProperty>
              {recurrence === 'custom' && (
                <button type="button" onClick={() => setShowDaysModal(true)} className="min-h-9 text-left text-sm font-medium text-[rgb(var(--color-accent))]">
                  {recurrenceDays.length > 0 ? [...recurrenceDays].sort().map((d) => t(DAY_LABEL_KEYS[d])).join(', ') : t('chooseDays')}
                </button>
              )}

              <CategoryProperty
                {...row('category')}
                value={categories.find((c) => c.color === color)?.id ?? ''}
                categories={categories}
                // Un événement porte une COULEUR, pas un identifiant de catégorie.
                onChange={(id) => handleFieldChange('color', setColor, categories.find((c) => c.id === id)?.color ?? NO_CATEGORY_COLOR)}
                onAdd={() => setIsColorSettingsOpen(true)}
              />
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[rgb(var(--color-border))] px-6 py-3">
          {mode === 'edit' && (
            <Button type="button" variant="ghost" size="lg" onClick={handleDelete} className="mr-auto min-h-11 text-red-600 hover:bg-red-500/10 hover:text-red-700">
              {tCommon('actions.delete')}
            </Button>
          )}
          {mode === 'edit' && handleDuplicate && (
            <Button type="button" variant="ghost" size="lg" onClick={handleDuplicate} className="min-h-11">
              {tCommon('actions.duplicate')}
            </Button>
          )}
          <Button
            type="submit"
            size="lg"
            className="min-h-11 !border-0 bg-[rgb(var(--color-accent-solid))] !text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))]"
          >
            {getSubmitButtonText()}
          </Button>
        </div>
      </form>
    </>
  );
};

export default EventModalFormDesktop;
