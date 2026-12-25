// Bilan de la journée (accueil mobile) : calcul pur, testé.
import type { CalendarEvent } from '@/modules/events';
import type { Habit } from '@/modules/habits';
import type { Task } from '@/modules/tasks';
import type { TeamTask } from '@/modules/team-projects';

const pad = (n: number) => String(n).padStart(2, '0');

export interface TodayCompletionReport {
  tasksDone: number;
  habitsDone: number;
  eventsToday: number;
  /** Total, pour distinguer « journée bouclée » de « compte vide ». */
  total: number;
  /** `HH:MM` de la DERNIÈRE chose terminée, ou null si aucun horodatage. */
  closedAt: string | null;
  /** Rendez-vous du jour PAS ENCORE terminés — ils gardent la journée ouverte. */
  upcomingEvents: number;
}

/**
 * Ce qui a été fait aujourd'hui — maquette 49, « La journée bouclée, sans
 * confettis ». Un fait, un chiffre, une heure.
 *
 * ⚠️ `closedAt` peut être null et l'appelant doit le supporter : `completedAt`
 * n'est pas garanti (les tâches créées avant son introduction, et le
 * repository local, n'en portent pas). Mieux vaut taire l'heure que la
 * remplacer par « maintenant » — ce serait afficher l'heure à laquelle on
 * REGARDE l'écran comme celle à laquelle on a fini.
 *
 * Aucune série de jours ici : la compter demanderait un historique de journées
 * complètes que rien ne stocke. « Cinquième jour d'affilée » aurait été un
 * chiffre inventé, et un chiffre inventé dans une récompense est pire qu'une
 * récompense absente.
 */
export function todayCompletionReport({
  tasks,
  teamTasks = [],
  habits,
  events,
  now = new Date(),
}: {
  tasks: Task[];
  /** Tâches d'équipe qui me sont assignées — elles comptent autant. */
  teamTasks?: TeamTask[];
  habits: Habit[];
  events: CalendarEvent[];
  now?: Date;
}): TodayCompletionReport {
  const today = now.toLocaleDateString('en-CA');

  let lastCompletion: Date | null = null;
  let tasksDone = 0;
  // ⚠️ Les DEUX sources sont comptées. Ne prendre que `tasks` sous-estimait le
  // chiffre d'un membre d'organisation : mesuré dans le navigateur, trois
  // tâches cochées d'affilée dans le fil s'affichaient « 1 tâche ». Un écran de
  // récompense qui compte moins que ce qu'on vient de faire est pire que pas
  // d'écran du tout. Les deux modèles portent `completedAt` (mig. 091 côté
  // équipe), donc les deux sont datables.
  for (const task of [...tasks, ...teamTasks]) {
    if (!task.completed || !task.completedAt) continue;
    const at = new Date(task.completedAt);
    if (Number.isNaN(at.getTime()) || at.toLocaleDateString('en-CA') !== today) continue;
    tasksDone += 1;
    if (!lastCompletion || at > lastCompletion) lastCompletion = at;
  }

  const habitsDone = habits.filter((habit) => habit.completions?.[today]).length;

  const todaysEvents = events.filter((event) => {
    const start = new Date(event.start);
    return !Number.isNaN(start.getTime()) && start.toLocaleDateString('en-CA') === today;
  });
  const eventsToday = todaysEvents.length;

  // Un rendez-vous ne se « termine » pas d'un clic : il passe. Sans cette
  // distinction, « Tout est fait » ne pourrait JAMAIS s'afficher un jour où
  // l'agenda contient quoi que ce soit — la condition aurait été morte, et le
  // seul moyen de s'en apercevoir aurait été de tomber sur une journée sans
  // aucun rendez-vous. On regarde donc la fin (à défaut le début).
  const upcomingEvents = todaysEvents.filter((event) => !isEventPast(event, now)).length;

  return {
    tasksDone,
    habitsDone,
    eventsToday,
    total: tasksDone + habitsDone + eventsToday,
    closedAt: lastCompletion
      ? `${pad(lastCompletion.getHours())}:${pad(lastCompletion.getMinutes())}`
      : null,
    upcomingEvents,
  };
}

/**
 * Un rendez-vous est PASSÉ quand sa fin (à défaut son début) est atteinte.
 * Date illisible : considéré comme passé, il ne garde ni la journée ouverte
 * ni le premier plan (maquette 135 : ce qui est passé s'estompe).
 */
export function isEventPast(event: Pick<CalendarEvent, 'start' | 'end'>, now: Date): boolean {
  const end = new Date(event.end || event.start);
  return Number.isNaN(end.getTime()) ? true : end <= now;
}
