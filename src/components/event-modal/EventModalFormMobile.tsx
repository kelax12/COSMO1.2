// ═══════════════════════════════════════════════════════════════════
// EventModalFormMobile — corps iOS bottom-sheet de EventModal
// ═══════════════════════════════════════════════════════════════════
// Extrait verbatim de EventModalForm (branche isMobile), piloté par props.
import React, { useState } from 'react';
import { Plus, Ban } from 'lucide-react';
import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { EventRecurrence } from '@/modules/events';
import ToneSheetHead from '@/components/mobile/ToneSheetHead';
import ToneTitleField from '@/components/mobile/ToneTitleField';
import DescriptionField from '@/components/DescriptionField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DAY_LABEL_KEYS } from './helpers';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import type { EventModalFormBodyProps } from './event-modal-form.types';
import { useT } from '@/i18n/useT';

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
  // Bulle de sous-catégories — même comportement que EventModalFormDesktop :
  // ouverte pour au plus une racine, sur sélection (pas au survol, absent au
  // toucher). Grille RACINES seules : une sous-catégorie n'apparaît que dans
  // la bulle de sa racine, jamais dans la grille elle-même.
  const [openSubcategoriesFor, setOpenSubcategoriesFor] = useState<string | null>(null);
  const rootCategories = categories.filter((cat) => !cat.parentId);
  const subcategoriesOf = (parentId: string) => categories.filter((cat) => cat.parentId === parentId);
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
          <input
            type="time"
            aria-label={t('start')}
            value={startTime}
            onChange={(e) => handleFieldChange("startTime", setStartTime, e.target.value)}
            className="w-[4.5rem] text-body text-[rgb(var(--color-text-secondary))] bg-transparent focus:outline-none text-center [&::-webkit-calendar-picker-indicator]:hidden"
            style={{ border: 'none', minWidth: 0 }}
          />
          <span aria-hidden="true" className="text-[rgb(var(--color-text-muted))]">→</span>
          <input
            type="time"
            aria-label={t('end')}
            value={endTime}
            onChange={(e) => handleFieldChange("endTime", setEndTime, e.target.value)}
            className="w-[4.5rem] text-body text-[rgb(var(--color-text-secondary))] bg-transparent focus:outline-none text-center [&::-webkit-calendar-picker-indicator]:hidden"
            style={{ border: 'none', minWidth: 0 }}
          />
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

      {/* Section COULEUR — chip nominée par catégorie pour que
          l'utilisateur identifie quelle couleur correspond à quelle
          catégorie (le swatch seul est ambigu). */}
      {categories.length > 0 && (
        <>
          <p data-section-label="" className="text-label font-semibold text-[rgb(var(--color-text-muted))] px-4 pb-1 pt-5">
            {t('form.color')}
          </p>
          <div  data-section="" className="bg-[rgb(var(--color-surface))] rounded-2xl shadow-sm overflow-hidden px-4 py-3">
            {/* Maquettes 321 et 322 : pastilles rondes sur une ligne, plus des cartes. */}
            <div className="flex flex-wrap items-center gap-3">
              {/* « Sans catégorie » : couleur grise neutre, toujours en premier. */}
              <button
                type="button"
                onClick={() => { handleFieldChange("color", setColor, NO_CATEGORY_COLOR); setOpenSubcategoriesFor(null); }}
                aria-label={tCommon('noCategory')}
                aria-pressed={color === NO_CATEGORY_COLOR}
                className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                  color === NO_CATEGORY_COLOR ? 'ring-2 ring-[rgb(var(--color-text-primary))] ring-offset-2 ring-offset-[rgb(var(--color-surface))]' : ''
                }`}
              >
                <span className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center" style={{ backgroundColor: "rgb(var(--color-hover))" }}>
                  <Ban size={14} style={{ color: "rgb(var(--color-text-muted))" }} aria-hidden="true" />
                </span>
              </button>
              {rootCategories.map((cat) => {
                const subs = subcategoriesOf(cat.id);
                const hasSubs = subs.length > 0;
                const isSelected = color === cat.color || subs.some((s) => s.color === color);
                return (
                  <Popover
                    key={cat.id}
                    open={openSubcategoriesFor === cat.id}
                    onOpenChange={(next) => setOpenSubcategoriesFor(next ? cat.id : null)}
                  >
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        onClick={() => {
                          handleFieldChange("color", setColor, cat.color);
                          setOpenSubcategoriesFor(hasSubs ? cat.id : null);
                        }}
                        aria-label={cat.name}
                        aria-pressed={isSelected}
                        className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                          isSelected ? 'ring-2 ring-[rgb(var(--color-text-primary))] ring-offset-2 ring-offset-[rgb(var(--color-surface))]' : ''
                        }`}
                      >
                        <span
                          className="relative w-7 h-7 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        >
                          {hasSubs && (
                            <span
                              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2"
                              style={{ backgroundColor: 'rgb(59 130 246)', borderColor: 'rgb(var(--color-surface))' }}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    </PopoverTrigger>
                    {hasSubs && (
                      <PopoverContent
                        align="start"
                        className="w-auto p-2 z-[100]"
                        aria-label={t('subcategoriesOf', { name: cat.name })}
                      >
                        <p
                          className="text-caption font-bold uppercase tracking-widest mb-1.5 px-0.5"
                          style={{ color: "rgb(var(--color-text-muted))" }}
                        >
                          {cat.name}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {/* « Aucune » — reste sur la couleur simple de la racine,
                              sans se raffiner vers une sous-catégorie. Toujours en
                              premier : c'est le choix le moins engageant. */}
                          {(() => {
                            const noneSelected = color === cat.color;
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  handleFieldChange("color", setColor, cat.color);
                                  setOpenSubcategoriesFor(null);
                                }}
                                aria-label={t('subcategoryNoneAria', { name: cat.name })}
                                aria-pressed={noneSelected}
                                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-all active:scale-95 ${
                                  noneSelected
                                    ? 'border-[rgb(var(--color-accent-solid))] bg-blue-50 dark:bg-blue-900/20'
                                    : 'border-[rgb(var(--color-border))]'
                                }`}
                              >
                                <span className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center" style={{ backgroundColor: "rgb(var(--color-hover))" }}>
                                  <Ban size={12} style={{ color: "rgb(var(--color-text-muted))" }} aria-hidden="true" />
                                </span>
                                <span className="flex-1 text-left text-[12px] font-medium text-[rgb(var(--color-text-primary))] truncate">
                                  {t('subcategoryNone')}
                                </span>
                              </button>
                            );
                          })()}
                          {subs.map((sub) => {
                            const subSelected = color === sub.color;
                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => {
                                  handleFieldChange("color", setColor, sub.color);
                                  setOpenSubcategoriesFor(null);
                                }}
                                aria-label={sub.name}
                                aria-pressed={subSelected}
                                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-all active:scale-95 ${
                                  subSelected
                                    ? 'border-[rgb(var(--color-accent-solid))] bg-blue-50 dark:bg-blue-900/20'
                                    : 'border-[rgb(var(--color-border))]'
                                }`}
                              >
                                <span className="w-5 h-5 rounded-md shrink-0" style={{ backgroundColor: sub.color }} />
                                <span className="flex-1 text-left text-[12px] font-medium text-[rgb(var(--color-text-primary))] truncate">
                                  {sub.name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    )}
                  </Popover>
                );
              })}
              <button
                type="button"
                onClick={() => setIsColorSettingsOpen(true)}
                aria-label={t('form.customizeColors')}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[rgb(var(--color-accent))]"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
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
