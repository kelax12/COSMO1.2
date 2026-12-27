// src/components/org-guide/scenarios/work.ts
import type { GuideAction, GuideStep } from '../guide-types';
import { SAVE_AS_TEMPLATE_ENABLED } from '@/components/organization/projectTemplatesFlag';

const k = (id: string, b: string) => `actions.${id}.${b}`;

/** Ouvre le premier projet : ligne du portefeuille, ou menu ⋯ de la carte en vue liste. */
const OPEN_PROJECT: GuideStep[] = [
  { kind: 'goto', section: 'projects', via: 'nav-projects' },
  { kind: 'pick-first', target: 'projects-list', emptyKey: 'empty.noProject' },
  { kind: 'click', target: 'project-menu-open', optional: true },
];

export const WORK_ACTIONS: GuideAction[] = [
  { id: 'project.create', category: 'work', requires: 'project.create', steps: [
    { kind: 'goto', section: 'projects', via: 'nav-projects' },
    { kind: 'click', target: 'projects-new' },
    { kind: 'field', target: 'project-form-name', bubbleKey: k('project.create', 'b1') },
    { kind: 'field', target: 'project-form-due', bubbleKey: k('project.create', 'b3') },
  ] },
  // Le modèle se choisit dans une liste en tête du formulaire (pas d'onglet) ;
  // ses tâches s'ajoutent à la section « Tâches de départ ».
  // Masqué du menu d'aide tant que les modèles le sont (projectTemplatesFlag).
  ...(SAVE_AS_TEMPLATE_ENABLED ? [{ id: 'project.fromTemplate', category: 'work', requires: 'project.create', steps: [
    { kind: 'goto', section: 'projects', via: 'nav-projects' },
    { kind: 'click', target: 'projects-new' },
    { kind: 'field', target: 'project-form-template', bubbleKey: k('project.fromTemplate', 'b1') },
    { kind: 'field', target: 'project-form-tasks', bubbleKey: k('project.fromTemplate', 'b2') },
  ] } satisfies GuideAction] : []),
  { id: 'task.create', category: 'work', requires: 'task.create', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'click', target: 'tasks-new' },
    { kind: 'field', target: 'task-form-title', bubbleKey: k('task.create', 'b1') },
    { kind: 'field', target: 'task-form-project', bubbleKey: k('task.create', 'b2') },
    { kind: 'field', target: 'task-form-assignees', bubbleKey: k('task.create', 'b3') },
  ] },
  // La fiche d'une tâche existante est le même modal que la création.
  { id: 'task.assign', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'pick-first', target: 'tasks-list', emptyKey: 'empty.noTask' },
    { kind: 'field', target: 'task-form-assignees', bubbleKey: k('task.assign', 'b1') },
    { kind: 'field', target: 'task-detail-followers', bubbleKey: k('task.assign', 'b2') },
  ] },
  { id: 'task.subtaskDependency', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'pick-first', target: 'tasks-list', emptyKey: 'empty.noTask' },
    { kind: 'field', target: 'task-detail-subtasks', bubbleKey: k('task.subtaskDependency', 'b1') },
    { kind: 'field', target: 'task-detail-dependencies', bubbleKey: k('task.subtaskDependency', 'b2') },
  ] },
  // L'audience d'un projet = ses équipes associées (pas de case « confidentiel »).
  { id: 'project.audience', category: 'work', requires: 'project.edit', steps: [
    { kind: 'goto', section: 'projects', via: 'nav-projects' },
    // Vue portfolio : l'élément choisi ouvre le projet. Vue liste : il ouvre
    // le menu ⋯ de la carte, dont « Ouvrir la page » est l'étape suivante.
    { kind: 'pick-first', target: 'projects-list', emptyKey: 'empty.noProject' },
    { kind: 'click', target: 'project-menu-open', optional: true },
    // Les avatars disent qui voit le projet ; le « + » ouvre un menu (personne / équipe)
    // avant la modale d'ajout. Deux modales ne s'ouvrent pas l'une sur l'autre :
    // la bulle 1 vise donc la rangée d'avatars, pas la modale des rôles.
    { kind: 'field', target: 'project-detail-viewers', bubbleKey: k('project.audience', 'b1') },
    { kind: 'click', target: 'project-detail-audience', emptyKey: 'empty.noProjectTeam' },
    { kind: 'click', target: 'project-audience-add-person' },
    { kind: 'field', target: 'project-audience-add', bubbleKey: k('project.audience', 'b2') },
  ] },
  // Le formulaire de liste porte un nom et une couleur ; l'épinglage se fait sur une liste existante.
  { id: 'list.create', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'click', target: 'tasks-filters', unless: 'task-lists-new' },
    { kind: 'click', target: 'task-lists-new' },
    { kind: 'field', target: 'task-list-form-name', bubbleKey: k('list.create', 'b1') },
    { kind: 'field', target: 'task-list-form-color', bubbleKey: k('list.create', 'b2') },
  ] },
  { id: 'task.comment', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'pick-first', target: 'tasks-list', emptyKey: 'empty.noTask' },
    { kind: 'field', target: 'task-detail-comments', bubbleKey: k('task.comment', 'b1') },
  ] },
  // Valider et Refuser ÉCRIVENT : la bulle vise la liste, jamais ses boutons.
  { id: 'task.decide', category: 'work', steps: [
    { kind: 'goto', section: 'overview', via: 'nav-overview' },
    { kind: 'field', target: 'apercu-decisions-list', emptyKey: 'empty.noDecision', bubbleKey: k('task.decide', 'b1') },
  ] },
  { id: 'task.filter', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'click', target: 'tasks-filters', unless: 'tasks-view' },
    { kind: 'field', target: 'tasks-filter-person', bubbleKey: k('task.filter', 'b1') },
    { kind: 'field', target: 'tasks-view', bubbleKey: k('task.filter', 'b2') },
  ] },
  { id: 'task.bulk', category: 'work', steps: [
    { kind: 'goto', section: 'tasks', via: 'nav-tasks' },
    { kind: 'field', target: 'tasks-list', emptyKey: 'empty.noTask', bubbleKey: k('task.bulk', 'b1') },
  ] },
  { id: 'project.views', category: 'work', steps: [
    { kind: 'goto', section: 'projects', via: 'nav-projects' },
    // Téléphone seulement : les vues vivent dans la feuille des filtres.
    { kind: 'click', target: 'projects-filters', unless: 'projects-view', optional: true },
    { kind: 'field', target: 'projects-view', emptyKey: 'empty.noProject', bubbleKey: k('project.views', 'b1') },
  ] },
  { id: 'project.checkin', category: 'work', steps: [
    ...OPEN_PROJECT,
    { kind: 'field', target: 'project-health', bubbleKey: k('project.checkin', 'b1') },
    { kind: 'field', target: 'team-links', bubbleKey: k('project.checkin', 'b2') },
  ] },
  // Ouvrir l'onglet marquerait la conversation comme lue, suivre s'enregistre :
  // la démo montre les deux sans cliquer.
  { id: 'project.discuss', category: 'work', steps: [
    ...OPEN_PROJECT,
    { kind: 'field', target: 'project-tab-chat', bubbleKey: k('project.discuss', 'b1') },
    { kind: 'field', target: 'project-follow', bubbleKey: k('project.discuss', 'b2') },
  ] },
  // La corbeille vit dans la barre de l'onglet Projets (et OKR), pas dans Tâches.
  { id: 'trash.restore', category: 'work', requires: 'task.deleteAny', steps: [
    { kind: 'goto', section: 'projects', via: 'nav-projects' },
    { kind: 'click', target: 'trash-open', emptyKey: 'empty.noTrash' },
    { kind: 'field', target: 'trash-list', bubbleKey: k('trash.restore', 'b1') },
    { kind: 'field', target: 'trash-retention', bubbleKey: k('trash.restore', 'b2') },
  ] },
];
