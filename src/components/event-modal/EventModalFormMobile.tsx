// ═══════════════════════════════════════════════════════════════════
// EventModalFormMobile — corps iOS bottom-sheet de EventModal
// ═══════════════════════════════════════════════════════════════════
// Extrait verbatim de EventModalForm (branche isMobile), piloté par props.
import React from 'react';
import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { EventRecurrence } from '@/modules/events';
import ToneSheetHead from '@/components/mobile/ToneSheetHead';
import ToneTitleField from '@/components/mobile/ToneTitleField';
import DescriptionField from '@/components/DescriptionField';
import CategoryTreeSelect from '@/components/category/CategoryTreeSelect';
import { DAY_LABEL_KEYS } from './helpers';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import type { EventModalFormBodyProps } from './event-modal-form.types';
import { useT } from '@/i18n/useT';

/**
 * Une heure en pastille, la roue du système posée dessus. Vide : trois points,
 * un champ natif sans valeur ne montre RIEN sur iPhone (retour d'Axel).
 */
const TimeField: React.FC<{ label: string; value: string; onChange: (value: string) => void }> = ({ label, value, onChange }) => (
  <span className="relative inline-flex min-h-9 min-w-[4.25rem] items-center justify-center rounded-xl bg-[rgb(var(--color-chip-page))] px-2.5 text-body font-medium tabular-nums text-[rgb(var(--color-text-primary))] focus-within:ring-2 focus-within:ring-[rgb(var(--color-accent))]">
    <span aria-hidden="true">{value || '•••'}</span>
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      // Souris : sans l'horloge native, masquée ici, un clic n'ouvrirait rien.
      onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* déjà ouvert, ou refusé */ } }}
      className="absolute -inset-y-1 inset-x-0 w-full cursor-pointer opacity-0"
      style={{ border: 'none', minWidth: 0 }}
    />
  </span>
);

const EventModalFormMobile: React.FC<EventModalFormBodyProps> = ({
  mode, onClose, handleBarWidth,
  title, setTitle, startDate, setStartDate, startTime, setStartTime,
  setEndDate, endTime, setEndTime, notes, setNotes, color, setColor,
  recurrence, setRecurrence, recurrenceDays, setShowDaysModal,
  showDescription, setIsColorSettingsOpen,
  categories, lockedSet, register, isInvalid,
  handleFieldChange, doSave, handleDelete, handleDuplicate,
  getHeaderTitle, getSubmitButtonText, duration, isMobileFormValid,
}) => {
  const { t } = useT('eventModal');
  const { t: tCommon } = useT('common');
  return (
  <div data-tone="agenda" className="flex h-full flex-col bg-[rgb(var(--tone))]">
    <ToneSheetHead
      handleBarWidth={handleBarWidth}
      cancelLabel={tCommon('actions.cancel')} onCancel={onClose}
      title={getHeaderTitle()}
      submitLabel={mode === 'convert' ? t('create') : getSubmitButtonText()}
      onSubmit={doSave} ready={isMobileFormValid}
    />

    {/* Scroll area */}
    <div data-scroll-area className="flex min-h-0 flex-1 flex-col overflow-y-auto px-gutter">
      <ToneTitleField
        value={title}
        onChange={(value) => handleFieldChange("title", setTitle, value)}
        placeholder={t('titlePlaceholderMobile')} label={t('titlePlaceholderMobile')}
        boxRef={register('title')} shaking={isInvalid('title')}
        readOnly={lockedSet.has('title')} autoFocus={!lockedSet.has('title')}
      />

      <div className="m-sheet m-fiche">
      {/* Section HORAIRES */}
      <p data-section-label="" className="text-label font-semibold text-[rgb(var(--color-text-muted))] px-4 pb-1 pt-5">
        {t('form.schedule')}
      </p>
      <div
        ref={(el) => { register('date')(el); register('startTime')(el); register('endTime')(el); }}
         data-section="" className={`bg-[rgb(var(--color-surface))] rounded-2xl shadow-sm overflow-hidden transition-[box-shadow] ${
          isInvalid('date') || isInvalid('startTime') || isInvalid('endTime') ? 'ring-2 ring-red-500' : ''
        }`}
      >

        {/* Date */}
        <div data-row="" className={`flex items-center px-4 min-h-11 relative ${lockedSet.has('startDate') ? 'opacity-60' : ''}`}>
          <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">{t('date')}</span>
          <span className={`text-body ${startDate ? 'text-[rgb(var(--color-text-secondary))]' : 'text-[rgb(var(--color-text-muted))]'}`}>
            {startDate
              ? format(new Date(startDate + "T12:00:00"), "d MMM yyyy", { locale: getDateLocale() })
              : 'Aucune'}
          </span>
          {!lockedSet.has('startDate') && (
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                handleFieldChange("startDate", setStartDate, e.target.value);
                handleFieldChange("endDate", setEndDate, e.target.value);
              }}
              className="absolute inset-0 opacity-0 cursor-pointer"
              style={{ border: 'none' }}
            />
          )}
        </div>

        <div data-row-line="" className="h-px bg-[rgb(var(--color-border))] ml-4" />

        {/* Maquettes 318 et 319 : début, fin et durée sur une ligne, sans horloges. */}
        <div data-row="" className="flex items-center px-4 min-h-11 gap-1">
          <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">{t('form.timeRange')}</span>
          <TimeField label={t('start')} value={startTime} onChange={(value) => handleFieldChange('startTime', setStartTime, value)} />
          <span aria-hidden="true" className="text-[rgb(var(--color-text-muted))]">→</span>
          <TimeField label={t('end')} value={endTime} onChange={(value) => handleFieldChange('endTime', setEndTime, value)} />
          {duration && duration.kind !== 'invalid' && (
            <span className="text-body text-[rgb(var(--color-text-muted))] whitespace-nowrap">· {duration.text}</span>
          )}
        </div>
        {duration?.kind === 'invalid' && (
          <p className="px-4 pb-2 text-label text-[rgb(var(--color-danger-text))]">{t('endBeforeStart')}</p>
        )}
      </div>

      {/* Section OPTIONS */}
      <p data-section-label="" className="text-label font-semibold text-[rgb(var(--color-text-muted))] px-4 pb-1 pt-5">
        {t('form.options')}
      </p>
      <div  data-section="" className="bg-[rgb(var(--color-surface))] rounded-2xl shadow-sm overflow-hidden">
        {/* Récurrence */}
        <div data-row="" className="flex items-center px-4 min-h-11 gap-3">
          <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">{t('recurrence')}</span>
          {/* Maquette 320 : une ligne, plus un segmenté abrégé « Sem. ». */}
          <select
            value={recurrence}
            aria-label={t('recurrenceAria')}
            onChange={(e) => {
              const v = e.target.value as EventRecurrence;
              setRecurrence(v);
              if (v === 'custom') setShowDaysModal(true);
            }}
            className="no-input-chrome appearance-none bg-transparent text-right text-body text-[rgb(var(--color-text-secondary))] focus:outline-none"
            style={{ border: 'none' }}
          >
            <option value="none">{t('form.recurrenceNever')}</option>
            <option value="daily">{t('form.recurrenceDaily')}</option>
            <option value="weekly">{t('form.recurrenceWeekly')}</option>
            <option value="custom">{t('form.recurrenceCustom')}</option>
          </select>
        </div>
        {/* Jours personnalisés — visible uniquement en récurrence 'custom' */}
        {recurrence === 'custom' && (
          <>
            <div data-row-line="" className="h-px bg-[rgb(var(--color-border))] ml-4" />
            <button
              type="button"
              onClick={() => setShowDaysModal(true)}
              data-row="" className="w-full flex items-center px-4 min-h-11 gap-3 active:bg-[rgb(var(--color-hover))]"
            >
              <span className="flex-1 text-left text-body text-[rgb(var(--color-text-primary))]">{t('days')}</span>
              <span className="text-body text-[rgb(var(--color-text-secondary))]">
                {recurrenceDays.length > 0
                  ? [...recurrenceDays].sort().map((d) => t(DAY_LABEL_KEYS[d])).join(', ')
                  : t('choose')}
              </span>
            </button>
          </>
        )}
      </div>

      {/* Catégorie : un événement n'en garde que la couleur, d'où la recherche par couleur. */}
      {categories.length > 0 && (
        <div data-section="" className="mt-5 overflow-hidden rounded-2xl bg-[rgb(var(--color-surface))] shadow-sm">
          <CategoryTreeSelect
            value={categories.find((cat) => cat.color === color)?.id ?? ''}
            onChange={(id) => handleFieldChange('color', setColor, categories.find((cat) => cat.id === id)?.color ?? NO_CATEGORY_COLOR)}
            categories={categories.map((cat, position) => ({ ...cat, position }))}
            cellLabel={t('form.color')}
            onManage={() => setIsColorSettingsOpen(true)}
          />
        </div>
      )}

      {/* Description */}
      <p data-section-label="" className="text-label font-semibold text-[rgb(var(--color-text-muted))] px-4 pb-1 pt-5">
        {t('form.comment')}
      </p>
      <div  data-section="" className="bg-[rgb(var(--color-surface))] rounded-2xl shadow-sm overflow-hidden">
        {/* Maquette 323 : une ligne qui grandit (155), sans bouton intermédiaire. */}
          <div className="px-4 py-2.5">
            <DescriptionField
              value={notes}
              onChange={(value) => handleFieldChange("notes", setNotes, value)}
              rows={1}
              autoGrow
              autoFocus={showDescription && !notes}
              className="no-input-chrome w-full text-body bg-transparent focus:outline-none focus:ring-0 text-[rgb(var(--color-text-primary))] placeholder-[rgb(var(--color-text-muted))] resize-none"
              placeholder={t('descriptionTitle')}
              expandedTitle={t('descriptionTitle')}
              style={{ border: 'none' }}
            />
          </div>
      </div>

      {/* Maquette 324 : dupliquer en gris, supprimer en rouge, dans un groupe. */}
      {mode === 'edit' && (
        <div  data-section="" className="bg-[rgb(var(--color-surface))] rounded-2xl shadow-sm overflow-hidden mt-6">
          {handleDuplicate && (
            <>
              <button
                type="button"
                onClick={handleDuplicate}
                data-row="" className="flex items-center justify-center px-4 min-h-11 w-full text-body text-[rgb(var(--color-text-secondary))] active:bg-[rgb(var(--color-hover))]"
              >
                {t('duplicate')}
              </button>
              <div data-row-line="" className="h-px bg-[rgb(var(--color-border))] ml-4" />
            </>
          )}
          <button
            type="button"
            onClick={handleDelete}
            data-row="" className="flex items-center justify-center px-4 min-h-11 w-full text-body text-[rgb(var(--color-danger-text))] active:bg-[rgb(var(--color-hover))]"
          >
            {t('delete')}
          </button>
        </div>
      )}

      {/* Espace bas pour libérer la zone safe-area iOS (le bouton de
          validation footer a été retiré — la validation se fait via le
          bouton en haut à droite). */}
      <div style={{ height: 'max(env(safe-area-inset-bottom), 1rem)' }} />
      </div>
    </div>
  </div>
);
};

export default EventModalFormMobile;
