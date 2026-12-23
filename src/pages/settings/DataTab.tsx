// ═══════════════════════════════════════════════════════════════════
// settings/DataTab — onglet « Mes données » (export RGPD CSV).
// Extrait verbatim de SettingsPage (god-component refactor).
// ═══════════════════════════════════════════════════════════════════
import React, { Suspense, lazy, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, FileSpreadsheet, FileUp } from 'lucide-react';
import { useTaskCount, useLoadAllTasks, useTaskDependencies } from '@/modules/tasks';
import { useHabits, useLoadAllHabits } from '@/modules/habits';
import { useEventsCount, useLoadAllEvents } from '@/modules/events';
import { useOkrs } from '@/modules/okrs';
import { useCategories } from '@/modules/categories';
import { useLists } from '@/modules/lists';
import { useKRCompletionsExport } from '@/modules/kr-completions';
import { useMyOrgRoleAssignments } from '@/modules/organizations/roles.queries';
import { useMyAbsences } from '@/modules/org-absences/queries';
import { useMyTeamLinks } from '@/modules/team-attachments/queries';
import { useLoadMyProfile } from '@/modules/profile';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  exportTasksCSV,
  exportTaskDependenciesCSV,
  exportHabitsCSV,
  exportEventsCSV,
  exportOKRsCSV,
  exportCategoriesCSV,
  exportListsCSV,
  exportProfileCSV,
  exportKRCompletionsCSV,
  exportOrgRolesCSV,
  exportOrgAbsencesCSV,
  exportTeamLinksCSV,
  exportAllCSV,
} from '@/lib/csv-export';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';
import ManageCookiesButton from '@/components/ManageCookiesButton';
import { Link } from 'react-router';
import { useLocalizedPath } from '@/i18n/useLocalizedPath';

// Fenêtre d'import (point 44) : chargée au premier clic, l'onglet n'en paie rien.
const ImportTasksDialog = lazy(() => import('./ImportTasksDialog'));

// Profil exporte au titre de l'article 20 : le nom et l'adresse sont les
// donnees les plus evidemment « fournies par la personne concernee ». Le
// repli sur des chaines vides couvre le rendu avant resolution de la session,
// jamais un cas nominal : DataTab vit derriere ProtectedRoute.
function exportedProfile(user: ReturnType<typeof useAuth>['user']) {
  return {
    id: user?.id ?? '',
    name: user?.name ?? '',
    email: user?.email ?? '',
    avatar: user?.avatar,
    autoValidation: user?.autoValidation,
  };
}

export function DataTab() {
  const { t, tp } = useT('settings');
  // V14.1 (PER-01) : l'export de portabilité (art. 20) doit être COMPLET. Le
  // jeu de travail (`useTasks`) ne garde que 35 jours de terminées : l'export
  // relit donc tout l'historique au clic, sans plafond, et le compte affiché
  // vient du serveur.
  const { data: taskCount = 0 } = useTaskCount({});
  const loadAllTasks = useLoadAllTasks();
  // Le graphe « bloquée par » (mig. 132) est saisi par la personne : il est dû
  // au titre de l'article 20 au même titre que les tâches qu'il ordonne.
  const { data: taskDependencies = [] } = useTaskDependencies();
  // Le compteur lit la liste affichée ; l'export relit tout l'historique au clic
  // (`get_my_habits` ne rend que les 400 derniers jours cochés).
  const { data: habits = [] } = useHabits();
  const loadAllHabits = useLoadAllHabits();
  // PER-01 : le compteur lit `countAll` (aucune ligne rapatriée) ; l'export relit tout au clic.
  const { data: eventsCount = 0 } = useEventsCount();
  const loadAllEvents = useLoadAllEvents();
  const { data: okrs = [] } = useOkrs();
  const { data: categories = [] } = useCategories();
  const { data: lists = [] } = useLists();
  // Le journal des KR (QUAND chaque résultat clé a été atteint) et les rôles
  // reçus dans une organisation : déclarés non exportés.
  const { data: krCompletions = [] } = useKRCompletionsExport();
  const { data: orgRoles = [] } = useMyOrgRoleAssignments();
  const { data: orgAbsences = [] } = useMyAbsences();
  const { data: teamLinks = [] } = useMyTeamLinks();
  const { user } = useAuth();
  const localizedPath = useLocalizedPath();
  const [importOpen, setImportOpen] = useState(false);
  const [importMounted, setImportMounted] = useState(false);

  const loadMyProfile = useLoadMyProfile();
  const loadProfile = async () => ({ ...exportedProfile(user), social: user ? await loadMyProfile(user.id) : null });

  const exports: { label: string; icon: React.ElementType; count: number; run: () => void | Promise<void> }[] = [
    { label: t('data.tasks'), icon: FileSpreadsheet, count: taskCount, run: async () => { const tasks = await loadAllTasks(); exportTasksCSV(tasks); toast.success(t('data.tasksExported', { count: tasks.length })); } },
    { label: t('data.taskDependencies'), icon: FileSpreadsheet, count: taskDependencies.length, run: async () => { exportTaskDependenciesCSV(taskDependencies, await loadAllTasks()); toast.success(t('data.taskDependenciesExported', { count: taskDependencies.length })); } },
    { label: t('data.habits'), icon: FileSpreadsheet, count: habits.length, run: async () => { const all = await loadAllHabits(); exportHabitsCSV(all); toast.success(t('data.habitsExported', { count: all.length })); } },
    { label: t('data.events'), icon: FileSpreadsheet, count: eventsCount, run: async () => { const all = await loadAllEvents(); exportEventsCSV(all); toast.success(t('data.eventsExported', { count: all.length })); } },
    { label: t('data.okrs'), icon: FileSpreadsheet, count: okrs.length, run: () => { exportOKRsCSV(okrs); toast.success(t('data.okrsExported', { count: okrs.length })); } },
    { label: t('data.categories'), icon: FileSpreadsheet, count: categories.length, run: () => { exportCategoriesCSV(categories); toast.success(t('data.categoriesExported', { count: categories.length })); } },
    { label: t('data.lists'), icon: FileSpreadsheet, count: lists.length, run: () => { exportListsCSV(lists); toast.success(t('data.listsExported', { count: lists.length })); } },
    { label: t('data.krCompletions'), icon: FileSpreadsheet, count: krCompletions.length, run: () => { exportKRCompletionsCSV(krCompletions); toast.success(t('data.krCompletionsExported', { count: krCompletions.length })); } },
    { label: t('data.orgRoles'), icon: FileSpreadsheet, count: orgRoles.length, run: () => { exportOrgRolesCSV(orgRoles); toast.success(t('data.orgRolesExported', { count: orgRoles.length })); } },
    { label: t('lot9Absences.label'), icon: FileSpreadsheet, count: orgAbsences.length, run: () => { exportOrgAbsencesCSV(orgAbsences); toast.success(t('lot9Absences.exported', { count: orgAbsences.length })); } },
    { label: t('lot10Links.label'), icon: FileSpreadsheet, count: teamLinks.length, run: () => { exportTeamLinksCSV(teamLinks); toast.success(t('lot10Links.exported', { count: teamLinks.length })); } },
    { label: t('data.profile'), icon: FileSpreadsheet, count: 1, run: async () => { exportProfileCSV(await loadProfile()); toast.success(t('data.profileExported')); } },
  ];

  const handleExportAll = async () => {
    const [tasks, allEvents, allHabits, profile] = await Promise.all([loadAllTasks(), loadAllEvents(), loadAllHabits(), loadProfile()]);
    exportAllCSV({ tasks, taskDependencies, habits: allHabits, events: allEvents, okrs, categories, lists, krCompletions, orgRoles, orgAbsences, teamLinks, profile });
    toast.success(t('data.exportingAll'), {
      description: t('lot9Absences.allCount', {
        count:
          tasks.length + taskDependencies.length + allHabits.length + allEvents.length + okrs.length
          + categories.length + lists.length + krCompletions.length + orgRoles.length + orgAbsences.length + teamLinks.length,
      }),
    });
  };

  return (
    <motion.div
      key="data"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.2 }}
      className="max-w-3xl flex flex-col gap-6"
    >
      <div>
        <h2
         
          className="text-xl font-extrabold text-[rgb(var(--color-text-primary))] mb-1"
        >
          {t('data.title')}
        </h2>
        <p className="text-sm text-[rgb(var(--color-text-secondary))]">
          {t('data.description')}
        </p>
      </div>

      {/* CTA : tout exporter */}
      <button
        type="button"
        onClick={handleExportAll}
        // Maquette 213 : sur mobile, une ligne d'action (texte bleu), plus une carte teintée.
        className="w-full flex items-center gap-4 p-5 max-md:px-4 max-md:py-3 rounded-2xl bg-[rgb(var(--color-accent-solid))]/10 max-md:bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-accent-solid))]/30 max-md:border-0 hover:bg-[rgb(var(--color-accent-solid))]/15 transition-colors text-left"
      >
        <div className="hidden md:flex w-12 h-12 rounded-xl bg-[rgb(var(--color-accent-solid))] items-center justify-center shrink-0">
          <Download size={22} className="text-[rgb(var(--color-accent-solid-foreground))]" />
        </div>
        <div className="flex-1">
          <div className="font-bold max-md:font-semibold text-[rgb(var(--color-text-primary))] max-md:text-[rgb(var(--color-accent))] text-base">
            {t('data.exportAll')}
          </div>
          <p className="text-sm text-[rgb(var(--color-text-secondary))] mt-0.5">
            {t('lot9Absences.allFiles')}
          </p>
        </div>
      </button>

      {/* Exports individuels */}
      <div>
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-secondary))] mb-3 md:uppercase md:tracking-wider">
          {t('data.byCategory')}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-md:gap-0 max-md:rounded-2xl max-md:bg-[rgb(var(--color-surface))] max-md:px-4">
          {exports.map(ex => {
            const Icon = ex.icon;
            return (
              <button
                key={ex.label}
                type="button"
                onClick={ex.run}
                disabled={ex.count === 0}
                className="flex items-center gap-3 p-4 max-md:px-0 max-md:py-2.5 max-md:min-h-touch rounded-xl max-md:rounded-none border border-[rgb(var(--color-border))] max-md:border-0 max-md:border-b max-md:last:border-b-0 bg-[rgb(var(--color-surface))] hover:bg-[rgb(var(--color-hover))] transition-colors text-left disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <div className="hidden md:flex w-10 h-10 rounded-lg bg-[rgb(var(--color-hover))] items-center justify-center shrink-0">
                  <Icon size={18} className="text-[rgb(var(--color-text-secondary))]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm text-[rgb(var(--color-text-primary))]">
                    {ex.label}
                  </div>
                  <p className="text-xs text-[rgb(var(--color-text-muted))]">
                    {tp('data.item', ex.count)}
                  </p>
                </div>
                <Download size={16} className="text-[rgb(var(--color-text-muted))]" />
              </button>
            );
          })}
        </div>
      </div>

      {/* Import (point 44) : remplace la mention « bientôt disponible ». */}
      <div className="p-4 rounded-xl border border-[rgb(var(--color-border))] flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-[rgb(var(--color-hover))] flex items-center justify-center shrink-0">
          <FileUp size={18} className="text-[rgb(var(--color-text-secondary))]" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm text-[rgb(var(--color-text-primary))]">{t('import.cardTitle')}</p>
          <p className="text-xs text-[rgb(var(--color-text-muted))]">{t('import.cardHint')}</p>
        </div>
        <button
          type="button"
          onClick={() => { setImportMounted(true); setImportOpen(true); }}
          className="min-h-11 px-4 rounded-xl text-sm font-semibold bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))] shrink-0"
        >
          {t('import.open')}
        </button>
      </div>
      {importMounted && (
        <Suspense fallback={null}>
          <ImportTasksDialog open={importOpen} onClose={() => setImportOpen(false)} />
        </Suspense>
      )}

      {/* Consentement aux traceurs : revenir sur son choix (RGPD art. 7.3) */}
      <div className="p-4 rounded-xl border border-[rgb(var(--color-border))] flex items-center justify-between gap-3">
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{t('data.cookiesHint')}</p>
        <ManageCookiesButton className="shrink-0 text-sm font-semibold underline underline-offset-2 text-[rgb(var(--color-text-primary))]" />
      </div>

      {/* 🔴 LCEN : mentions légales, CGU et politique « directement et
          facilement accessibles ». Avant, une fois connecté,
          aucun écran de l'application n'y menait. Nouvel onglet : on ne quitte
          pas ses réglages pour lire un contrat. */}
      <nav aria-label={t('data.legalTitle')} className="p-4 rounded-xl border border-[rgb(var(--color-border))]">
        <p className="text-xs font-semibold text-[rgb(var(--color-text-primary))] mb-2">{t('data.legalTitle')}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {([['legalNotice', 'data.legalNotice'], ['terms', 'data.legalTerms'], ['privacy', 'data.legalPrivacy']] as const).map(([route, label]) => (
            <li key={route}>
              <Link
                to={localizedPath(route)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center underline underline-offset-2 text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]"
              >
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </motion.div>
  );
}
