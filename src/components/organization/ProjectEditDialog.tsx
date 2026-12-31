// ═══════════════════════════════════════════════════════════════════
// Formulaire de projet — LE SEUL, en création comme en modification
//
// (décision d'Axel) : la modale de création (`NewTeamProjectModal`)
// est supprimée. Elle proposait des options que la modification n'avait pas
// (modèles, tâches initiales, couleur) ; il n'en reste qu'une, celle-ci.
//
//   • plus de choix de COULEUR : le projet prend celle de sa catégorie (la plus
//     proche de la palette fixe, `projectColorFromCategory`) ;
//   • l'ÉQUIPE fixe QUI LIT le projet (M5). À la création, l'audience est dite
//     sous le champ ; en modification, la changer passe d'abord par
//     `ConfirmProjectAudienceDialog`, qui nomme la nouvelle audience.
//
// Le responsable n'est modifiable qu'avec `project.edit` : le trigger
// `enforce_team_project_edit_scope` refuse qu'un responsable se remplace.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { OrgMember } from '@/modules/organizations';
import {
  useRemoveProjectMember, useSetProjectMember, useTeamProjectMembers,
  type CreateTeamProjectInput, type TeamProject, type TeamProjectMember, type TeamProjectStatus, type UpdateTeamProjectInput,
} from '@/modules/team-projects';
import { useOrgTeamMembers, type OrgTeam } from '@/modules/org-teams';
import { useOrgSettings } from '@/modules/org-config';
import { useTeamCategories } from '@/modules/team-categories';
import ConfirmProjectAudienceDialog from './ConfirmProjectAudienceDialog';
import { projectColorFromCategory } from './team-projects.helpers';
import { SHEET_GRID, SHEET_SIDE, SheetDescriptionField, SheetTitleField } from '@/components/sheet-fields';
import ProjectEditProperties from './ProjectEditProperties';
import { useT } from '@/i18n/useT';
import { useDiscardGuard } from './use-discard-guard';
import { useModalA11y } from '@/hooks/use-modal-a11y';

interface ProjectEditDialogProps {
  /** Projet modifié ; absent = création. */
  project?: TeamProject;
  /** Organisation : celle du projet en modification, requise en création. */
  orgId?: string;
  members: OrgMember[];
  teams?: OrgTeam[];
  /** `project.edit` : autorise aussi le changement de responsable et d'équipe. */
  canChangeOwner: boolean;
  /** Création : responsable proposé (celui qui crée en répond). */
  currentUserId?: string;
  /** Création : équipe présélectionnée (filtre courant) — '' = toute l'entreprise. */
  defaultTeamId?: string;
  onSubmit?: (input: UpdateTeamProjectInput) => Promise<unknown>;
  /**
   * Création : crée le projet ; `coLeadIds` deviennent co-responsables (mig. 190),
   * `memberIds` des contributeurs ajoutés un par un.
   */
  onCreate?: (input: CreateTeamProjectInput, coLeadIds: string[], memberIds: string[]) => Promise<unknown>;
  onClose: () => void;
}

const NO_IDS: string[] = [];

const membersAs = (project: TeamProject, members: TeamProjectMember[] | undefined, role: TeamProjectMember['role']) =>
  (members ?? []).filter((pm) => pm.projectId === project.id && pm.role === role).map((pm) => pm.userId);

const contributorsOf = (project: TeamProject | undefined, members: TeamProjectMember[] | undefined) =>
  (project ? membersAs(project, members, 'contributor') : NO_IDS);

const ownersOf = (project: TeamProject | undefined, members: TeamProjectMember[] | undefined, currentUserId?: string) => {
  if (!project) return currentUserId ? [currentUserId] : NO_IDS;
  const leads = membersAs(project, members, 'lead').filter((id) => id !== project.ownerId);
  return project.ownerId ? [project.ownerId, ...leads] : leads;
};

interface ProjectDraft { name: string; description: string; categoryId: string | null; teamId: string; status: TeamProjectStatus; dueDate: string; peopleTouched: boolean[] }

/** En création, seul le texte compte : l'équipe et la catégorie peuvent être proposées d'office. */
const isEdited = (project: TeamProject | undefined, draft: ProjectDraft) => {
  if (draft.peopleTouched.includes(true)) return true;
  if (!project) return draft.name !== '' || draft.description !== '';
  return draft.name !== project.name || draft.description !== (project.description ?? '')
    || draft.categoryId !== (project.categoryId ?? null) || (draft.teamId || null) !== (project.teamId ?? null)
    || draft.status !== (project.status ?? 'active') || draft.dueDate !== (project.dueDate ?? '');
};

const ProjectEditDialog = ({
  project, orgId: orgIdProp, members, teams = [], canChangeOwner, currentUserId, defaultTeamId = '',
  onSubmit, onCreate, onClose,
}: ProjectEditDialogProps) => {
  const { t } = useT('org');
  const creating = !project;
  const orgId = project?.orgId ?? orgIdProp ?? '';
  const { t: pf } = useT('portfolio');
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(project?.categoryId ?? null);
  const { data: categories = [] } = useTeamCategories(orgId);
  const [teamId, setTeamId] = useState(project?.teamId ?? defaultTeamId);
  // Changement d'équipe en modification : confirmé avant d'écrire (M5).
  const [confirmAudience, setConfirmAudience] = useState(false);
  const { data: teamMembers = [] } = useOrgTeamMembers(orgId);
  // Audience PROPOSÉE (mig. 195) : « une équipe » présélectionne la première
  // équipe du créateur, une seule fois, sans écraser un choix ni une équipe imposée.
  const { data: orgSettings } = useOrgSettings(orgId);
  useEffect(() => {
    if (!creating || teamId || defaultTeamId) return;
    if (orgSettings?.defaultProjectAudience !== 'team') return;
    const mine = teamMembers.find((tm) => tm.userId === currentUserId);
    if (mine) setTeamId(mine.teamId);
  }, [creating, orgSettings?.defaultProjectAudience, teamMembers, currentUserId, teamId, defaultTeamId]);

  // Responsables : `owner_id` en tête, puis les membres du projet au rôle `lead` (mig. 190).
  const { data: projectMembers } = useTeamProjectMembers(orgId);
  const setProjectMember = useSetProjectMember(orgId);
  const removeProjectMember = useRemoveProjectMember(orgId);
  // Membres ajoutés individuellement (rôle `contributor`), hors responsables.
  const initialMembers = useMemo(() => contributorsOf(project, projectMembers), [projectMembers, project]);
  const [memberIds, setMemberIds] = useState<string[]>(initialMembers);
  const [membersTouched, setMembersTouched] = useState(false);
  useEffect(() => { if (!membersTouched) setMemberIds(initialMembers); }, [initialMembers, membersTouched]);
  const initialOwners = useMemo(() => ownersOf(project, projectMembers, currentUserId), [projectMembers, project, currentUserId]);
  const [ownerIds, setOwnerIds] = useState<string[]>(initialOwners);
  const [ownersTouched, setOwnersTouched] = useState(false);
  // Les membres arrivent après l'ouverture : on suit tant que rien n'est coché à la main.
  useEffect(() => { if (!ownersTouched) setOwnerIds(initialOwners); }, [initialOwners, ownersTouched]);
  const ownerId = ownerIds[0] ?? '';
  const [status, setStatus] = useState<TeamProjectStatus>(project?.status ?? 'active');
  const [dueDate, setDueDate] = useState(project?.dueDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);

  const dirty = isEdited(project, { name, description, categoryId, teamId, status, dueDate, peopleTouched: [membersTouched, ownersTouched] });
  const { requestClose, discardDialog } = useDiscardGuard(dirty, onClose);

  // Échap ou un clic dehors replie d'abord la ligne dépliée.
  const dismiss = () => {
    if (openRow) setOpenRow(null);
    else if (!pending) requestClose();
  };
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({
    open: true, onClose: dismiss,
    label: project ? pf('edit.aria', { name: project.name }) : t('project.newAria'),
  });

  /** Couleur du projet = celle de sa catégorie ; sans catégorie, on garde l'actuelle. */
  const colorFor = (catId: string | null) => {
    const hex = categories.find((c) => c.id === catId)?.color;
    return hex ? projectColorFromCategory(hex) : project?.color ?? 'blue';
  };

  const create = async () => {
    setPending(true);
    setError(null);
    try {
      await onCreate?.(
        {
          name: name.trim(),
          color: colorFor(categoryId),
          teamId: teamId || null,
          categoryId,
          ownerId: ownerIds[0] ?? null,
          description: description.trim() || null,
          status,
          startDate: null,
          dueDate: dueDate || null,
        },
        ownerIds.slice(1),
        memberIds.filter((id) => !ownerIds.includes(id)),
      );
      onClose();
    } catch {
      setPending(false); // déjà notifié par le hook (toast) : rien n'a été créé
    }
  };

  const submit = async (audienceConfirmed = false) => {
    if (pending) return;
    if (!name.trim()) { setError(t('project.nameRequired')); return; }
    if (!project) { await create(); return; }
    const teamChanged = canChangeOwner && (teamId || null) !== (project.teamId ?? null);
    if (teamChanged && !audienceConfirmed) { setConfirmAudience(true); return; }
    // N'envoie QUE ce qui a changé : un responsable qui renvoie `ownerId`
    // inchangé passerait, mais un patch minimal ne dépend d'aucune garde.
    const patch: UpdateTeamProjectInput = {};
    if (name.trim() !== project.name) patch.name = name.trim();
    if (description !== (project.description ?? '')) patch.description = description.trim() || null;
    if (categoryId !== (project.categoryId ?? null)) {
      patch.categoryId = categoryId;
      const nextColor = colorFor(categoryId);
      if (nextColor !== project.color) patch.color = nextColor;
    }
    if (teamChanged) patch.teamId = teamId || null;
    if (canChangeOwner && ownerId !== (project.ownerId ?? '')) patch.ownerId = ownerId || null;
    if (status !== (project.status ?? 'active')) patch.status = status;
    // Plus de saisie du début : un ancien début devenu postérieur à l'échéance est effacé (CHECK de dates).
    if (project.startDate && dueDate && project.startDate > dueDate) patch.startDate = null;
    if (dueDate !== (project.dueDate ?? '')) patch.dueDate = dueDate || null;
    // Co-responsables : un coché devient `lead`, un décoché redevient contributeur
    // (il garde l'accès au projet ; on le retire depuis Membres du projet).
    const leadsBefore = initialOwners.filter((id) => id !== (project.ownerId ?? ''));
    const leadsAfter = ownerIds.slice(1);
    const memberChanges = canChangeOwner
      ? [
          ...leadsAfter.filter((id) => !leadsBefore.includes(id)).map((userId) => ({ userId, role: 'lead' as const })),
          ...leadsBefore
            .filter((id) => !leadsAfter.includes(id) && id !== ownerId)
            .map((userId) => ({ userId, role: 'contributor' as const })),
          ...memberIds
            .filter((id) => !initialMembers.includes(id) && !ownerIds.includes(id))
            .map((userId) => ({ userId, role: 'contributor' as const })),
        ]
      : [];
    const memberRemovals = canChangeOwner
      ? initialMembers.filter((id) => !memberIds.includes(id) && !ownerIds.includes(id))
      : [];
    if (Object.keys(patch).length === 0 && memberChanges.length === 0 && memberRemovals.length === 0) { onClose(); return; }
    setPending(true);
    setError(null);
    try {
      if (Object.keys(patch).length > 0) await onSubmit?.(patch);
      await Promise.all(
        memberChanges.map(({ userId, role }) => setProjectMember.mutateAsync({ projectId: project.id, userId, role })),
      );
      await Promise.all(memberRemovals.map((userId) => removeProjectMember.mutateAsync({ projectId: project.id, userId })));
      onClose();
    } catch {
      setPending(false); // déjà notifié par le hook (toast)
    }
  };

  return createPortal(
    <>
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm sm:p-4"
      onClick={dismiss}
    >
      <div
        ref={ref}
        {...dialogProps} data-tone="org"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[rgb(var(--color-surface))] max-md:bg-[rgb(var(--tone))] pt-[env(safe-area-inset-top)] sm:h-[min(620px,88vh)] sm:max-w-[840px] sm:rounded-2xl sm:pt-0 sm:shadow-2xl"
      >
        <div className="m-on-tone flex shrink-0 items-center gap-2 px-4 pt-2 md:pl-6 md:pr-3 md:pt-3">
          <h2 className="min-w-0 flex-1 truncate text-label text-[rgb(var(--color-text-muted))]">
            {creating ? t('common.newProject') : pf('edit.title')}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            disabled={pending}
            aria-label={pf('edit.close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] disabled:opacity-50"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form className={SHEET_GRID} onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="m-on-tone space-y-4 px-4 pt-2 pb-5 md:pb-4 md:px-6">
            {error && (
              <div role="alert" className="p-3 rounded-lg text-sm font-medium bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
            <div data-guide-id="project-form-name">
              <SheetTitleField
                id="project-edit-name"
                label={t('project.name')}
                value={name}
                onChange={(v) => { setName(v); setError(null); }}
                maxLength={120}
                placeholder={t('project.namePlaceholder')}
                autoFocus={creating}
                onSubmit={() => void submit()}
              />
            </div>
            <SheetDescriptionField
              id="project-edit-description"
              label={pf('edit.description')}
              value={description}
              onChange={(v) => setDescription(v.slice(0, 5000))}
              placeholder={pf('edit.descriptionPlaceholder')}
            />
            {!creating && <p className="text-xs text-[rgb(var(--color-text-muted))]">{pf('edit.ownerHint')}</p>}
          </div>

          <div className={`m-paper max-md:min-h-full max-md:rounded-t-[1.75rem] max-md:pt-3 ${SHEET_SIDE}`}>
            <ProjectEditProperties
              orgId={orgId}
              members={members}
              categories={categories}
              canChangeOwner={canChangeOwner}
              open={openRow}
              setOpen={setOpenRow}
              status={status}
              onStatus={setStatus}
              categoryId={categoryId}
              onCategory={setCategoryId}
              dueDate={dueDate}
              onDueDate={(v) => { setDueDate(v); setError(null); }}
              ownerIds={canChangeOwner ? ownerIds : initialOwners}
              onOwners={(ids) => { setOwnersTouched(true); setOwnerIds(ids); }}
              memberIds={memberIds}
              onMembers={(ids) => { setMembersTouched(true); setMemberIds(ids); }}
            />
          </div>
          {/* Soumission au clavier (Entrée dans un champ) : un bouton submit invisible. */}
          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
        </form>

        <div
          className="flex shrink-0 justify-end gap-2 border-t border-[rgb(var(--color-border))] px-4 pt-3 md:px-6"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}
        >
          <Button type="button" variant="ghost" size="lg" onClick={onClose} disabled={pending} className="min-h-11">
            {pf('edit.cancel')}
          </Button>
          <Button
            type="button"
            size="lg"
            onClick={() => void submit()}
            disabled={pending || !name.trim()}
            className="min-h-11 bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] !text-[rgb(var(--color-accent-solid-foreground))] !border-0 disabled:opacity-40"
          >
            {pending
              ? (<><Loader2 size={16} className="animate-spin" aria-hidden="true" /> {creating ? t('project.creating') : pf('edit.saving')}</>)
              : creating ? t('project.create') : pf('edit.save')}
          </Button>
        </div>
      </div>
      {confirmAudience && project && (
        <ConfirmProjectAudienceDialog
          projectName={project.name}
          targetTeamName={teamId ? teams.find((team) => team.id === teamId)?.name ?? null : null}
          orgMemberCount={members.length}
          onConfirm={() => { setConfirmAudience(false); void submit(true); }}
          onCancel={() => setConfirmAudience(false)}
        />
      )}
    </div>
    {discardDialog}
    </>,
    document.body,
  );
};

export default ProjectEditDialog;
