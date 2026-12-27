// ═══════════════════════════════════════════════════════════════════
// Presets de dates des pickers (#25) — helpers purs, testés unitairement.
// Convention projet : dates calendaires locales au format YYYY-MM-DD
// (toLocaleDateString 'en-CA'), jamais toISOString (décalage UTC nocturne).
// ═══════════════════════════════════════════════════════════════════

const toLocalYMD = (d: Date): string => d.toLocaleDateString('en-CA');

const addDays = (base: Date, days: number): Date => {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
};

export const todayStr = (now: Date = new Date()): string => toLocalYMD(now);

export const tomorrowStr = (now: Date = new Date()): string => toLocalYMD(addDays(now, 1));

/** Lundi de la semaine suivante. */
export const nextWeekStr = (now: Date = new Date()): string => {
  const day = now.getDay(); // 0=dim … 6=sam
  const delta = day === 0 ? 1 : 8 - day;
  return toLocalYMD(addDays(now, delta));
};

/**
 * Clé de catalogue, jamais un libellé.
 *
 * Ces trois presets sont rendus par les deux pickers du produit (calendrier
 * desktop, feuille mobile). Les traduire ici est impossible : ce module est
 * pur, il n'a pas de locale.
 */
export type DatePresetKey = 'datePicker.today' | 'datePicker.tomorrow' | 'datePicker.nextMonday';

export interface DatePreset {
  labelKey: DatePresetKey;
  /** '' = pas de date. */
  value: string;
}

export const buildDatePresets = (now: Date = new Date()): DatePreset[] => [
  { labelKey: 'datePicker.today', value: todayStr(now) },
  { labelKey: 'datePicker.tomorrow', value: tomorrowStr(now) },
  { labelKey: 'datePicker.nextMonday', value: nextWeekStr(now) },
];

/** L'échéance commune à une sélection de tâches ; rien si les dates diffèrent. */
export function sharedDeadline(tasks: readonly { deadline?: string }[]): string | undefined {
  const first = tasks[0]?.deadline;
  return first && tasks.every((task) => task.deadline === first) ? first.slice(0, 10) : undefined;
}
