import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dayCellNameFromContent } from '@/lib/fullcalendar-a11y';
import { COSMO_CALENDAR_SKIN, cosmoEventClass } from '@/lib/fullcalendar-theme';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin, { Draggable } from '@fullcalendar/react/interaction';
import classicTheme from '@fullcalendar/react/themes/classic';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import type { EventReceiveInfo } from '@fullcalendar/react';
import type { CalendarRef, DateSelectInfo, EventClickInfo, EventDropInfo, DatesSetInfo, EventInput } from '@fullcalendar/react';
import type { EventResizeDoneInfo } from '@fullcalendar/react';
import { ChevronLeft, ChevronRight, Plus, ListChecks, Clock, CalendarClock } from 'lucide-react';
import {
  useMemberEventsWindow,
  useCreateMemberEvent,
  useUpdateMemberEvent,
  useDeleteMemberEvent,
  getMasterId,
  type CalendarEvent,
} from '@/modules/events';
import { useTeamTasks, useTeamProjects, useCreateTeamTask, type TeamTask } from '@/modules/team-projects';
import { useTeamCategories } from '@/modules/team-categories';
import { useOrgTeamMembers } from '@/modules/org-teams';
import { useOrgMembers } from '@/modules/organizations';
import EventModal, { type EventModalMode } from '@/components/EventModal';
import {
  buildCalendarEvents,
  getInitialScrollTime,
  defaultEventsWindow,
  bufferedWindow,
  taskEventDurationMinutes,
} from '@/pages/agenda/calendar-events';
import { PRIORITY_META, isTaskOverdue, sortOpenTasks, priorityLabelOf } from './team-projects.helpers';
import type { OrgMember } from '@/modules/organizations';
import TeamTaskModal from './TeamTaskModal';
import AbsenceButton from './absences/AbsenceButton';
import { MEMBER_CALENDAR, useMemberBackground } from './member-busy';
import { useT } from '@/i18n/useT';
import { formatDate, getIntlTag } from '@/i18n/format';
import { deadlineLocalDate } from '@/lib/deadline';
import type { KeyOf } from '@/i18n/catalog';

interface MemberAgendaBodyProps {
  member: OrgMember;
  /**
   * Restreint le volet « tâches à planifier » à cette seule tâche — utilisé
   * par AssignEventDialog, qui cible une tâche précise depuis l'action
   * « Assigner l'événement ». Absent = toutes les tâches du membre (fiche
   * membre / Pyramide « Voir l'agenda », comportement inchangé).
   */
  onlyTaskId?: string;
}

type ViewName = 'timeGridWeek' | 'timeGridDay' | 'dayGridMonth';

// Les libelles viennent du catalogue au RENDU : une constante de module
// serait figee au premier import (cf. src/i18n/catalog.ts).
const VIEW_LABEL_KEYS = {
  timeGridDay: 'common.agendaDay',
  timeGridWeek: 'common.agendaWeek',
  dayGridMonth: 'common.agendaMonth',
} as const satisfies Record<ViewName, KeyOf<'org'>>;

const VIEW_ORDER: ViewName[] = ['timeGridDay', 'timeGridWeek', 'dayGridMonth'];

// Couleur (hex) d'un projet — pour colorer l'événement issu d'une tâche d'équipe.
const PROJECT_HEX: Record<string, string> = {
  blue: '#3b82f6', indigo: '#6366f1', purple: '#a855f7', pink: '#ec4899',
  red: '#ef4444', amber: '#f59e0b', green: '#10b981', teal: '#14b8a6', slate: '#64748b',
};

/**
 * CORPS de l'agenda d'un subordonné — barre d'outils, tâches à planifier,
 * calendrier et modales, SANS overlay ni en-tête (item #18).
 *
 * ⚠️ FullCalendar mesure son conteneur au montage : ce corps ne doit être
 * monté que lorsque son onglet est actif, sinon il calcule sa hauteur dans un
 * conteneur masqué et rend une grille écrasée. Son hôte doit aussi lui donner
 * une hauteur DÉFINIE (`height="100%"` remonte jusqu'à un parent dimensionné).
 */
const CALENDAR_PLUGINS = [classicTheme, dayGridPlugin, timeGridPlugin, interactionPlugin];

const renderEventContent = (info: { event: { title: string } }) => (
  <div className="h-full w-full flex items-center justify-center p-1 text-xs cursor-pointer">
    <div className="font-medium text-white truncate text-center leading-tight">{info.event.title}</div>
  </div>
);

export const MemberAgendaBody = ({ member, onlyTaskId }: MemberAgendaBodyProps) => {
  const { t } = useT('org');
  const { t: tOrgAdmin } = useT('orgAdmin');
  const calendarRef = useRef<CalendarRef>(null);
  const draggableRef = useRef<Draggable | null>(null);
  const [view, setView] = useState<ViewName>('timeGridWeek');
  const [title, setTitle] = useState('');
  /**
   * Volet « tâches à planifier ». Il occupe 240 px : sur un écran de 375 px il
   * ne laisserait que 100 px au calendrier — un onglet Agenda qui ne montre pas
   * l'agenda (mesuré au navigateur, item #18). Il démarre donc fermé sous `sm`,
   * et les deux volets y sont exclusifs : celui qu'on ouvre prend tout.
   *
   * `window.innerWidth` plutôt que `useIsMobile()` : ce hook renvoie `false` au
   * premier rendu puis se corrige, ce qui ferait monter le calendrier à 100 px
   * avant de le corriger — exactement la mesure ratée que FullCalendar garde.
   */
  const [showTasks, setShowTasks] = useState(() => window.innerWidth >= 640);
  const [eventsWindow, setEventsWindow] = useState(() => defaultEventsWindow());

  const { data: events = [] } = useMemberEventsWindow(member.userId, eventsWindow.start, eventsWindow.end);
  const createEvent = useCreateMemberEvent(member.userId);
  const updateEvent = useUpdateMemberEvent(member.userId);
  const deleteEvent = useDeleteMemberEvent(member.userId);

  // Tâches d'équipe à planifier + couleur de leur projet. Visibles si assignées
  // nommément AU membre, OU si son projet appartient à une équipe dont le
  // membre fait partie (pas besoin d'assignation individuelle — l'agenda pro
  // reflète la charge de toute l'équipe, pas seulement « ses » tâches).
  const { data: allTeamTasks = [] } = useTeamTasks(member.orgId);
  const { data: projects = [] } = useTeamProjects(member.orgId);
  const { data: teamMembers = [] } = useOrgTeamMembers(member.orgId);
  const { data: orgMembers = [] } = useOrgMembers(member.orgId);
  // Catégories d'ENTREPRISE (mig. 111) — remplacent les catégories
  // personnelles par défaut d'EventModal : celles du manager qui planifie
  // n'ont rien à voir avec celles de l'organisation.
  const { data: teamCategories = [] } = useTeamCategories(member.orgId);
  const createTask = useCreateTeamTask(member.orgId);
  const [creatingTask, setCreatingTask] = useState(false);
  const activeProjects = useMemo(() => projects.filter((p) => !p.archivedAt), [projects]);
  const projectColorHex = useCallback(
    (projectId: string) => PROJECT_HEX[projects.find((p) => p.id === projectId)?.color ?? 'blue'] ?? PROJECT_HEX.blue,
    [projects],
  );
  const memberTeamIds = useMemo(
    () => new Set(teamMembers.filter((tm) => tm.userId === member.userId).map((tm) => tm.teamId)),
    [teamMembers, member.userId],
  );
  const memberTasks = useMemo(() => {
    // Assigner l'événement (item #3) : ne montrer QUE la tâche depuis laquelle
    // l'action a été déclenchée, peu importe qui est assigné ou l'équipe du
    // projet — c'est cette tâche précise que le manager veut planifier.
    if (onlyTaskId) {
      const task = allTeamTasks.find((t) => t.id === onlyTaskId);
      return task ? [task] : [];
    }
    return sortOpenTasks(allTeamTasks.filter((t) => {
      if (t.completed) return false;
      if (t.assigneeIds.includes(member.userId)) return true;
      const projectTeamId = projects.find((p) => p.id === t.projectId)?.teamId;
      return !!projectTeamId && memberTeamIds.has(projectTeamId);
    }));
  }, [allTeamTasks, member.userId, projects, memberTeamIds, onlyTaskId]);

  // Modales (mêmes états que la page Agenda).
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<{ start: string; end: string } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const applyVisibleRange = useCallback((rangeStart: Date, rangeEnd: Date) => {
    const next = bufferedWindow(rangeStart, rangeEnd);
    setEventsWindow((prev) => (prev.start === next.start && prev.end === next.end ? prev : next));
  }, []);

  const handleDatesSet = (arg: DatesSetInfo) => {
    setTitle(arg.view.title);
    applyVisibleRange(arg.start, arg.end);
  };

  const background = useMemberBackground(member, eventsWindow);
  const calendarEvents = [...(buildCalendarEvents(events) as EventInput[]), ...background];

  // ── Drag & drop des tâches d'équipe vers le calendrier ─────────────
  useEffect(() => {
    if (!showTasks) return;
    const timer = setTimeout(() => {
      const container = document.getElementById('member-external-events');
      if (container && !draggableRef.current) {
        draggableRef.current = new Draggable(container, {
          itemSelector: '.member-external-event',
          longPressDelay: 250,
          eventData: (el) => {
            const task = JSON.parse(el.getAttribute('data-task') || '{}');
            const color = projectColorHex(task.projectId);
            return {
              title: task.name,
              duration: { minutes: taskEventDurationMinutes(task.estimatedTime) },
              color, contrastColor: '#ffffff',
            };
          },
        });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [showTasks, memberTasks, projectColorHex]);

  useEffect(() => () => { try { draggableRef.current?.destroy(); } catch { /* ignore */ } draggableRef.current = null; }, []);

  const handleEventReceive = (info: EventReceiveInfo) => {
    const ev = info.event;
    const start = ev.start?.toISOString() ?? new Date().toISOString();
    const end = ev.end?.toISOString() ?? new Date(new Date(start).getTime() + 60 * 60000).toISOString();
    createEvent.mutate({ title: ev.title, start, end, color: ev.color || '#6366f1' });
    // Retire l'événement temporaire de FullCalendar : la mutation ajoute le vrai.
    info.event.remove();
  };

  // ── Handlers (parité page Agenda) ──────────────────────────────────
  const handleSelect = (selectInfo: DateSelectInfo) => {
    setSelectedSlot({ start: selectInfo.start.toISOString(), end: selectInfo.end.toISOString() });
    setAddOpen(true);
  };

  const openNewEvent = () => {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 60 * 60000);
    setSelectedSlot({ start: start.toISOString(), end: end.toISOString() });
    setAddOpen(true);
  };

  const handleEventClick = (clickInfo: EventClickInfo) => {
    const masterId = getMasterId(clickInfo.event.id);
    const ev = events.find((e) => e.id === masterId);
    if (ev) {
      setSelectedEvent(ev);
      setEditOpen(true);
    }
  };

  const handleEventDrop = (info: EventDropInfo) => {
    const masterId = getMasterId(info.event.id);
    if (masterId.includes('::')) { info.revert(); return; }
    const start = info.event.start?.toISOString();
    const end = info.event.end?.toISOString() ?? start;
    if (!start) { info.revert(); return; }
    updateEvent.mutate({ id: masterId, updates: { start, end } });
  };

  const handleEventResize = (info: EventResizeDoneInfo) => {
    const masterId = getMasterId(info.event.id);
    const start = info.event.start?.toISOString();
    const end = info.event.end?.toISOString();
    if (!start || !end) { info.revert(); return; }
    updateEvent.mutate({ id: masterId, updates: { start, end } });
  };

  const handleAddEvent = (data: { title: string; start: string; end: string; color: string; notes?: string; recurrence?: CalendarEvent['recurrence']; recurrenceDays?: number[] }) => {
    createEvent.mutate({
      title: data.title, start: data.start, end: data.end, color: data.color,
      notes: data.notes, recurrence: data.recurrence, recurrenceDays: data.recurrenceDays,
    });
    setAddOpen(false);
    setSelectedSlot(null);
    setTimeout(() => calendarRef.current?.getApi().unselect(), 50);
  };

  const handleUpdateEvent = (eventId: string, data: { title: string; start: string; end: string; color: string; notes?: string; recurrence?: CalendarEvent['recurrence']; recurrenceDays?: number[] }) => {
    updateEvent.mutate({ id: eventId, updates: { ...data } });
    setEditOpen(false);
    setSelectedEvent(null);
  };

  const handleDeleteEvent = (eventId: string) => {
    deleteEvent.mutate(eventId);
    setEditOpen(false);
    setSelectedEvent(null);
  };

  const changeView = (v: ViewName) => {
    setView(v);
    calendarRef.current?.getApi().changeView(v);
  };
  const nav = (dir: 'prev' | 'next' | 'today') => {
    const api = calendarRef.current?.getApi();
    if (!api) return;
    if (dir === 'prev') api.prev();
    else if (dir === 'next') api.next();
    else api.today();
  };

  return (
    <>
      {/* Barre d'outils — couleurs alignées sur l'agenda classique */}
      <div className="flex items-center gap-2 px-4 sm:px-6 py-2.5 border-b border-[rgb(var(--color-border))] shrink-0 flex-wrap">
        {/* Toggle sidebar tâches */}
        <button
          type="button"
          onClick={() => setShowTasks((v) => !v)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border shadow-sm transition-all shrink-0"
          style={{
            backgroundColor: showTasks ? 'rgb(var(--color-accent-solid))' : 'rgb(var(--color-chip-bg))',
            borderColor: showTasks ? 'rgb(var(--color-accent-solid))' : 'transparent',
            color: showTasks ? 'rgb(var(--color-accent-solid-foreground))' : 'rgb(var(--color-text-primary))',
          }}
        >
          <ListChecks size={16} aria-hidden="true" /> {tOrgAdmin('agendaSheet.tasksTitle')}
        </button>

        <div className="inline-flex items-center gap-1">
          <button type="button" onClick={() => nav('prev')} aria-label={tOrgAdmin('agendaSheet.prevPeriod')} className="w-8 h-8 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-accent-solid))] transition-colors">
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => nav('today')} className="px-3 h-8 rounded-lg text-sm font-medium border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-accent-solid))] hover:border-[rgb(var(--color-accent-solid-hover))]/60 transition-colors">
            {tOrgAdmin('agendaSheet.today')}
          </button>
          <button type="button" onClick={() => nav('next')} aria-label={tOrgAdmin('agendaSheet.nextPeriod')} className="w-8 h-8 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-accent-solid))] transition-colors">
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
        <span className="text-sm font-semibold text-[rgb(var(--color-text-primary))] capitalize px-1 hidden sm:inline">{title}</span>

        <div className="ml-auto flex items-center justify-end gap-2 flex-wrap">
          {/* Sélecteur de vue — couleur accent comme l'agenda classique */}
          <div className="flex gap-1 p-1 rounded-xl border border-[rgb(var(--color-border))]" style={{ backgroundColor: 'rgb(var(--color-surface))' }}>
            {VIEW_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => changeView(id)}
                aria-pressed={view === id}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                  view === id
                    ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] shadow-sm max-md:bg-[rgb(var(--color-text-primary))] max-md:text-[rgb(var(--color-background))] max-md:shadow-none'
                    : 'text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]'
                }`}
              >
                {t(VIEW_LABEL_KEYS[id])}
              </button>
            ))}
          </div>
          <AbsenceButton member={member} />
          {/* Bouton « Nouveau » — dégradé bleu identique à l'agenda classique */}
          <button
            type="button"
            onClick={openNewEvent}
            className="flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-[rgb(var(--color-accent-solid-foreground))] shadow-lg shadow-[rgb(var(--color-accent-solid))]/25 transition-all bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] shrink-0"
          >
            <Plus size={18} aria-hidden="true" />
            <span className="font-medium text-sm">{tOrgAdmin('agendaSheet.new')}</span>
          </button>
        </div>
      </div>

      {/* Corps : sidebar tâches + calendrier */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {showTasks && (
          <aside
            className="w-full sm:w-60 lg:w-72 shrink-0 sm:border-r border-[rgb(var(--color-border))] flex flex-col"
            style={{ backgroundColor: 'rgb(var(--nav-bg))' }}
          >
            <div className="p-4 border-b border-[rgb(var(--color-border))] flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[rgb(var(--color-text-primary))]">{tOrgAdmin('agendaSheet.teamTasks')}</h3>
                <p className="text-xs text-[rgb(var(--color-text-muted))] mt-0.5">
                  {tOrgAdmin('agendaSheet.dragHint')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreatingTask(true)}
                aria-label={tOrgAdmin('agendaSheet.addTaskFor', { name: member.displayName })}
                title={tOrgAdmin('agendaSheet.addTask')}
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-[rgb(var(--color-text-muted))] hover:text-indigo-500 hover:bg-indigo-500/10 transition-colors"
              >
                <Plus size={15} aria-hidden="true" />
              </button>
            </div>
            <div id="member-external-events" className="flex-1 overflow-y-auto p-3 space-y-2">
              {memberTasks.length === 0 ? (
                <p className="text-xs text-[rgb(var(--color-text-muted))] text-center py-8">
                  {tOrgAdmin('agendaSheet.noTasks')}
                </p>
              ) : (
                memberTasks.map((task: TeamTask) => {
                  const color = projectColorHex(task.projectId);
                  const priority = PRIORITY_META[task.priority] ?? PRIORITY_META[3];
                  const overdue = isTaskOverdue(task);
                  return (
                    <div
                      key={task.id}
                      className="member-external-event rounded-lg p-2.5 border bg-[rgb(var(--color-surface))] cursor-move hover:shadow-md transition-shadow select-none"
                      style={{ borderColor: 'rgb(var(--color-border))', borderLeft: `4px solid ${color}`, touchAction: 'pan-y' }}
                      data-task={JSON.stringify({ id: task.id, name: task.name, projectId: task.projectId, estimatedTime: task.estimatedTime, priority: task.priority })}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${priority.dot}`} role="img" aria-label={priorityLabelOf(task.priority)} title={priorityLabelOf(task.priority)} />
                        <span className="text-sm font-medium text-[rgb(var(--color-text-primary))] truncate">{task.name}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-[rgb(var(--color-text-muted))]">
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} aria-hidden="true" /> {task.estimatedTime && task.estimatedTime > 0 ? `${task.estimatedTime} min` : '1 h'}
                        </span>
                        {task.deadline && (
                          <span className={`inline-flex items-center gap-1 ${overdue ? 'text-[rgb(var(--color-danger-text))] font-semibold' : ''}`}>
                            <CalendarClock size={11} aria-hidden="true" /> {formatDate(deadlineLocalDate(task.deadline) ?? new Date(task.deadline), { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Calendrier */}
        <div className={`flex-1 min-w-0 p-2 sm:p-4 overflow-hidden ${showTasks ? 'hidden sm:block' : ''}`}>
          <div className="h-full w-full rounded-xl border border-[rgb(var(--color-border))] overflow-hidden p-2 sm:p-4" style={{ backgroundColor: 'rgb(var(--calendar-bg))' }}>
            <FullCalendar
              ref={calendarRef}
              {...COSMO_CALENDAR_SKIN}
              plugins={CALENDAR_PLUGINS}
              initialView={view}
              headerToolbar={false}
              events={calendarEvents}
              editable={true}
              droppable={true}
              selectable={true}
              selectMirror={true}
              dayMaxEvents={false}
              weekends={true}
              height="100%"
              locale={getIntlTag()}
              firstDay={1}
              slotMinTime="00:00:00"
              slotMinHeight={26.5}
              slotMaxTime="24:00:00"
              scrollTime={getInitialScrollTime()}
              allDaySlot={false}
              nowIndicator={true}
              eventDisplay="block"
              eventLongPressDelay={250}
              selectLongPressDelay={250}
              dayHeaderFormat={{ weekday: 'short', day: 'numeric' }}
              slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
              select={handleSelect}
              eventClick={handleEventClick}
              eventDrop={handleEventDrop}
              eventResize={handleEventResize}
              eventReceive={handleEventReceive}
              datesSet={handleDatesSet}
              dayCellDidMount={dayCellNameFromContent}
              unselectAuto={true}
              unselectCancel=".modal-overlay,.modal-content,input,textarea,select,button,[data-radix-popper-content-wrapper]"
              eventContent={renderEventContent}
              {...MEMBER_CALENDAR}
              eventClass={(arg) => cosmoEventClass('rounded-lg shadow-sm border-0 cursor-pointer hover:shadow-md transition-all', arg)}
            />
          </div>
        </div>
      </div>

      {/* Modale d'ajout — EventModal réutilisé tel quel, catégories
          d'entreprise (mig. 111) au lieu des catégories personnelles. */}
      {addOpen && (
        <EventModal
          mode={'add' as EventModalMode}
          isOpen={addOpen}
          onClose={() => { setAddOpen(false); setSelectedSlot(null); }}
          task={{ id: '', name: '', priority: 3, category: '', deadline: '', estimatedTime: 60, createdAt: '', bookmarked: false, completed: false }}
          onAddEvent={handleAddEvent}
          prefilledTimeSlot={selectedSlot || undefined}
          enterprisePublic
          categoriesOverride={teamCategories}
        />
      )}

      {/* Modale d'édition */}
      {editOpen && selectedEvent && (
        <EventModal
          mode={'edit' as EventModalMode}
          isOpen={editOpen}
          onClose={() => { setEditOpen(false); setSelectedEvent(null); }}
          event={selectedEvent}
          onUpdateEvent={handleUpdateEvent}
          onDeleteEvent={handleDeleteEvent}
          enterprisePublic
          categoriesOverride={teamCategories}
        />
      )}

      {creatingTask && (
        <TeamTaskModal
          isCreating
          projects={activeProjects.length > 0 ? activeProjects : projects}
          members={orgMembers}
          defaultProjectId={(activeProjects[0] ?? projects[0])?.id}
          defaultAssigneeIds={[member.userId]}
          onCreate={(input) => createTask.mutateAsync(input)}
          onClose={() => setCreatingTask(false)}
        />
      )}
    </>
  );
};
