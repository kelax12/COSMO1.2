// ═══════════════════════════════════════════════════════════════════
// EventModalFormDesktop — corps desktop de EventModal
// ═══════════════════════════════════════════════════════════════════
// Extrait verbatim de EventModalForm (branche desktop), piloté par props.
import React from 'react';
import { motion } from 'framer-motion';
import { X, Clock, CalendarIcon } from 'lucide-react';
import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import DescriptionField from '@/components/DescriptionField';
import EventModalDesktopCategoryPicker from './EventModalDesktopCategoryPicker';
import MenuSelect from '@/components/organization/MenuSelect';
import type { EventRecurrence } from '@/modules/events';
import { DAY_LABEL_KEYS, formatEventDuration } from './helpers';
import type { EventModalFormBodyProps } from './event-modal-form.types';
import { useT } from '@/i18n/useT';

const EventModalFormDesktop: React.FC<EventModalFormBodyProps> = ({
  mode, onClose, handleBarWidth,
  title, setTitle, startDate, setStartDate, startTime, setStartTime,
  endDate, setEndDate, endTime, setEndTime, notes, setNotes, color, setColor,
  recurrence, setRecurrence, recurrenceDays, setShowDaysModal,
  showDescription, setShowDescription, setIsColorSettingsOpen,
  prefilledFields, categories, lockedSet, register, isInvalid,
  handleFieldChange, handleSubmit, handleDelete, handleDuplicate,
  getHeaderTitle, getSubmitButtonText, isPrefilledMode,
}) => {
  const { t } = useT('eventModal');
  const { t: tCommon } = useT('common');
  const duration = formatEventDuration(startDate, startTime, endDate, endTime);
  // « fin avant début » est un fait rendu par le helper ; sa phrase vit ici.
  const durationText = duration === null
    ? null
    : duration.kind === 'invalid' ? t('endBeforeStart') : duration.text;

  return (
    <>
      {/* Drag handle — reacts to swipe on mobile */}
      <div className="md:hidden flex justify-center pt-3 pb-2 shrink-0">
        <motion.div style={{ width: handleBarWidth }} className="h-[5px] rounded-full bg-slate-300/70 dark:bg-slate-500/60" />
      </div>
      <div
        className="flex justify-between items-center px-4 md:px-6 py-[0.420204rem] md:py-[0.560272rem] border-b transition-colors gap-2"
        style={{ borderColor: "rgb(var(--color-border))", backgroundColor: "rgb(var(--color-surface))" }}
      >
        <h2
          className="text-base md:text-xl font-bold truncate"
          style={{ color: "rgb(var(--color-text-primary))" }}
        >
          {getHeaderTitle()}
        </h2>

        <button
          onClick={onClose}
          type="button"
          aria-label="Fermer"
          className="min-w-11 min-h-11 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          style={{ color: "rgb(var(--color-text-muted))" }}
        >
          <X size={22} />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        data-scroll-area
        className="p-4 md:p-5 overflow-y-auto h-[calc(100%-64px)] md:h-auto md:max-h-[calc(90vh-64px)]"
        style={{ backgroundColor: 'rgb(var(--color-background))' }}
      >
        <div className="flex flex-col gap-5">
          <div className="space-y-3">
            <div ref={register('title')}>
              <label
                className="block text-xs font-semibold uppercase tracking-wider mb-2 !whitespace-pre-line"
                style={{ color: "rgb(var(--color-text-secondary))" }}
              >
                {t('title')}
              </label>
              <input
                type="text" aria-label={t('title')}
                value={title}
                onChange={(e) =>
                  handleFieldChange("title", setTitle, e.target.value)
                }
                readOnly={lockedSet.has('title')}
                className={`w-full px-[0.875425rem] py-[0.546516rem] border rounded-lg focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))] focus:border-[rgb(var(--color-accent))] transition-colors ${
                  isInvalid('title')
                    ? 'border-red-400 dark:border-red-500'
                    : lockedSet.has('title')
                    ? 'cursor-not-allowed opacity-80 bg-slate-50 dark:bg-slate-800/60 border-[rgb(var(--color-border))]'
                    : isPrefilledMode && prefilledFields.has("title")
                    ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800"
                    : ""
                }`}
                  style={{
                    backgroundColor:
                      isPrefilledMode && prefilledFields.has("title")
                        ? undefined
                        : "rgb(var(--color-surface))",
                    color: "rgb(var(--color-text-primary))",
                    borderColor: isInvalid('title')
                      ? '#ef4444'
                      : isPrefilledMode && prefilledFields.has("title")
                        ? undefined
                        : "rgb(var(--color-border))",
                  }}
                placeholder={t('titlePlaceholder')}
              />
            </div>

            <div className="space-y-3">
              {/* Ligne compacte : Date (50%) + Début/Fin (25% chacun) */}
              <div className="flex gap-3">
              <div className="w-1/2" ref={register('date')}>
                <label
                  className="block text-xs font-semibold uppercase tracking-wider mb-2"
                  style={{ color: "rgb(var(--color-text-secondary))" }}
                >
                  {t('date')}
                </label>
                {/* Mobile : input natif système (iOS/Android wheel picker) */}
                <input
                  type="date" aria-label={t('date')}
                  value={startDate}
                  onChange={(e) => {
                    handleFieldChange("startDate", setStartDate, e.target.value);
                    handleFieldChange("endDate", setEndDate, e.target.value);
                  }}
                  disabled={lockedSet.has('startDate')}
                  placeholder={t('datePlaceholder')}
                  className={`md:hidden w-full px-[0.875425rem] h-[2.407419rem] border rounded-lg text-[0.765997rem] transition-colors ${
                    lockedSet.has('startDate')
                      ? 'cursor-not-allowed opacity-80 bg-slate-50 dark:bg-slate-800/60 border-[rgb(var(--color-border))]'
                      : isPrefilledMode && prefilledFields.has("startDate")
                      ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800"
                      : ""
                  }`}
                  style={{
                    color: "rgb(var(--color-text-primary))",
                    backgroundColor: "rgb(var(--color-surface))",
                    borderColor: isPrefilledMode && prefilledFields.has("startDate") ? undefined : "rgb(var(--color-border))",
                  }}
                />
                {/* Desktop : calendrier custom */}
                <div className="hidden md:block">
                  <Popover>
                    <PopoverTrigger asChild>
                      <button
                        type="button"
                        disabled={lockedSet.has('startDate')}
                        className={`w-full flex items-center justify-between px-[0.875425rem] py-[0.546516rem] border rounded-lg text-[0.765997rem] transition-colors ${
                          isInvalid('date')
                            ? 'border-red-400 dark:border-red-500'
                            : lockedSet.has('startDate')
                            ? 'cursor-not-allowed opacity-80 bg-slate-50 dark:bg-slate-800/60 border-[rgb(var(--color-border))]'
                            : isPrefilledMode && prefilledFields.has("startDate")
                            ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800"
                            : ""
                        }`}
                        style={{
                          backgroundColor:
                            isPrefilledMode && prefilledFields.has("startDate")
                              ? undefined
                              : "rgb(var(--color-surface))",
                          borderColor: isInvalid('date')
                            ? '#ef4444'
                            : isPrefilledMode && prefilledFields.has("startDate")
                              ? undefined
                              : "rgb(var(--color-border))",
                          color: startDate
                            ? "rgb(var(--color-text-primary))"
                            : "rgb(var(--color-text-muted))",
                        }}
                      >
                        <span>
                          {startDate
                            ? format(new Date(startDate + "T12:00:00"), "dd MMMM yyyy", { locale: getDateLocale() })
                            : "Choisir une date"}
                        </span>
                        <CalendarIcon size={16} />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 z-[100]" align="start" sideOffset={8}>
                      <Calendar
                        mode="single"
                        selected={startDate ? new Date(startDate + "T12:00:00") : undefined}
                        onSelect={(d) => {
                          if (!d) return;
                          const formatted = format(d, "yyyy-MM-dd");
                          handleFieldChange("startDate", setStartDate, formatted);
                          handleFieldChange("endDate", setEndDate, formatted);
                        }}
                        locale={getDateLocale()}
                      />
                    </PopoverContent>
                  </Popover>
                </div>
              </div>

              <div className="w-1/4" ref={register('startTime')}>
                  <label
                    className="block text-xs font-semibold uppercase tracking-wider mb-2"
                    style={{ color: "rgb(var(--color-text-secondary))" }}
                  >
                    {t('start')}
                  </label>
                  {/* Mobile : input natif direct (pas de wrapper pour éviter conflits touch iOS) */}
                  <input
                    type="time" aria-label={t('start')}
                    value={startTime}
                    onChange={(e) => handleFieldChange("startTime", setStartTime, e.target.value)}
                    className="md:hidden w-full px-[0.656569rem] h-[2.407419rem] border rounded-lg text-[0.765997rem]"
                    style={{
                      color: "rgb(var(--color-text-primary))",
                      borderColor: isInvalid('startTime') ? '#ef4444' : "rgb(var(--color-border))",
                      backgroundColor: "rgb(var(--color-surface))",
                    }}
                  />
                  {/* Desktop : wrapper avec icône */}
                  <div
                    className="hidden md:flex time-input-wrapper items-center gap-2 px-[0.656569rem] py-[0.546516rem] border rounded-lg"
                    style={{ borderColor: isInvalid('startTime') ? '#ef4444' : "rgb(var(--color-border))", backgroundColor: "rgb(var(--color-surface))" }}
                  >
                    <Clock size={14} className="shrink-0" style={{ color: "rgb(var(--color-text-muted))" }} />
                    <input
                      type="time" aria-label={t('start')}
                      value={startTime}
                      onChange={(e) => handleFieldChange("startTime", setStartTime, e.target.value)}
                      className="flex-1 bg-transparent text-[0.765997rem] outline-none focus:outline-none border-0 ring-0 shadow-none"
                      style={{ color: "rgb(var(--color-text-primary))", outline: "none" }}
                    />
                  </div>
                </div>

                <div className="w-1/4" ref={register('endTime')}>
                  <label
                    className="block text-xs font-semibold uppercase tracking-wider mb-2"
                    style={{ color: "rgb(var(--color-text-secondary))" }}
                  >
                    {t('end')}
                  </label>
                  {/* Mobile : input natif direct */}
                  <input
                    type="time" aria-label={t('end')}
                    value={endTime}
                    onChange={(e) => handleFieldChange("endTime", setEndTime, e.target.value)}
                    className="md:hidden w-full px-[0.656569rem] h-[2.407419rem] border rounded-lg text-[0.765997rem]"
                    style={{
                      color: "rgb(var(--color-text-primary))",
                      borderColor: isInvalid('endTime') ? '#ef4444' : "rgb(var(--color-border))",
                      backgroundColor: "rgb(var(--color-surface))",
                    }}
                  />
                  {/* Desktop : wrapper avec icône */}
                  <div
                    className="hidden md:flex time-input-wrapper items-center gap-2 px-[0.656569rem] py-[0.546516rem] border rounded-lg"
                    style={{ borderColor: isInvalid('endTime') ? '#ef4444' : "rgb(var(--color-border))", backgroundColor: "rgb(var(--color-surface))" }}
                  >
                    <Clock size={14} className="shrink-0" style={{ color: "rgb(var(--color-text-muted))" }} />
                    <input
                      type="time" aria-label={t('end')}
                      value={endTime}
                      onChange={(e) => handleFieldChange("endTime", setEndTime, e.target.value)}
                      className="flex-1 bg-transparent text-[0.765997rem] outline-none focus:outline-none border-0 ring-0 shadow-none"
                      style={{ color: "rgb(var(--color-text-primary))", outline: "none" }}
                    />
                  </div>
                </div>
              </div>

              {/* Durée calculée */}
              {durationText && (
                <div className="pt-1">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-medium"
                      style={{ color: "rgb(var(--color-text-muted))" }}
                    >
                      {t('totalDuration')}
                    </span>
                    <div className="flex items-center gap-2 bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] px-3 py-1 rounded-full text-xs font-bold shadow-sm">
                      <Clock size={12} />
                      <span>{durationText}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Catégorie + récurrence côte à côte, deux menus déroulants
                  (modale en une colonne, maquette 3). */}
              <div className="pt-1">
                <div className="grid grid-cols-2 gap-3">
                  <EventModalDesktopCategoryPicker
                    categories={categories}
                    color={color}
                    setColor={setColor}
                    handleFieldChange={handleFieldChange}
                    setIsColorSettingsOpen={setIsColorSettingsOpen}
                  />
                  <div>
                    <span
                      className="block text-xs font-semibold uppercase tracking-wider mb-2"
                      style={{ color: "rgb(var(--color-text-secondary))" }}
                    >
                      {t('recurrence')}
                    </span>
                    <MenuSelect
                      aria-label={t('recurrenceAria')}
                      value={recurrence}
                      onChange={(e) => {
                        const next = e.target.value as EventRecurrence;
                        setRecurrence(next);
                        if (next === 'custom') setShowDaysModal(true);
                      }}
                      className="w-full min-h-11 rounded-xl border px-3 text-sm border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-primary))]"
                    >
                      <option value="none">{t('form.recurrenceNone')}</option>
                      <option value="daily">{t('form.recurrenceDaily')}</option>
                      <option value="weekly">{t('form.recurrenceWeekly')}</option>
                      <option value="custom">{t('form.recurrenceCustom')}</option>
                    </MenuSelect>
                  </div>
                </div>
                {/* Jours personnalisés (récurrence 'custom') */}
                {recurrence === 'custom' && (
                  <div className="flex items-center justify-between gap-3 mt-2">
                    <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "rgb(var(--color-text-secondary))" }}>
                      Jours
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowDaysModal(true)}
                      className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                      {recurrenceDays.length > 0
                        ? [...recurrenceDays].sort().map((d) => t(DAY_LABEL_KEYS[d])).join(', ')
                        : t('chooseDays')}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Section Description — masquée par défaut pour épurer l'UI.
                Bouton "+ Ajouter un commentaire" pour la révéler. */}
            {showDescription ? (
              <div>
                <label
                  className="block text-xs font-semibold uppercase tracking-wider mb-2"
                  style={{ color: "rgb(var(--color-text-secondary))" }}
                >
                  Description
                </label>
                <DescriptionField
                  value={notes}
                  onChange={(value) =>
                    handleFieldChange("notes", setNotes, value)
                  }
                  rows={6}
                  autoFocus={!notes}
                  className={`w-full px-[0.875425rem] py-[0.546516rem] border rounded-lg focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))] focus:border-[rgb(var(--color-accent))] resize-none transition-colors text-[0.765997rem] ${
                    isPrefilledMode && prefilledFields.has("notes")
                      ? "bg-blue-50/50 dark:bg-blue-900/10 border-blue-200 dark:border-blue-800"
                      : ""
                  }`}
                    style={{
                      backgroundColor:
                        isPrefilledMode && prefilledFields.has("notes")
                          ? undefined
                          : "rgb(var(--color-surface))",
                      color: "rgb(var(--color-text-primary))",
                      borderColor:
                        isPrefilledMode && prefilledFields.has("notes")
                          ? undefined
                          : "rgb(var(--color-border))",
                    }}
                    placeholder={t('descriptionPlaceholder')}
                    expandedTitle={t('descriptionTitle')}
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowDescription(true)}
                className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded px-1 -mx-1"
              >
                {t('form.addComment')}
              </button>
            )}
          </div>

        </div>

        {/* Actions — footer fixe en bas à droite de la popup, indépendant de
            la hauteur des colonnes (ne suit plus le contenu de la légende). */}
        <div
          className="sticky bottom-0 -mx-4 md:-mx-5 px-4 md:px-5 pt-[0.874rem] pb-[0.6555rem] md:pb-[0.874rem] mt-4 border-t flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3"
          style={{
            borderColor: 'rgb(var(--color-border))',
            backgroundColor: 'rgb(var(--color-surface))',
            paddingBottom: 'max(env(safe-area-inset-bottom), 0.6555rem)',
          }}
        >
          {mode === 'edit' && (
            <Button
              type="button"
              onClick={handleDelete}
              className="min-h-11 sm:w-auto text-sm font-bold border-0 text-white bg-red-600 hover:bg-red-700 active:bg-red-800 rounded-lg transition-all"
            >
              {tCommon('actions.delete')}
            </Button>
          )}
          {mode === 'edit' && handleDuplicate && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDuplicate}
              className="min-h-11 sm:w-auto text-sm font-semibold rounded-lg transition-all"
            >
              Dupliquer
            </Button>
          )}
          <Button
            type="submit"
            className={`min-h-12 px-8 text-base font-semibold border-0 text-[rgb(var(--color-accent-solid-foreground))] bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] active:bg-blue-800 shadow-md shadow-blue-500/20 transition-all ${mode === 'edit' ? 'sm:w-auto' : 'w-full sm:w-auto'}`}
          >
            {getSubmitButtonText()}
          </Button>
        </div>
      </form>
    </>
  );
};

export default EventModalFormDesktop;
