// ═══════════════════════════════════════════════════════════════════
// Mode « Modifier » du profil (mig. 270, maquettes 390, 405, 410).
//
// Sections dans l'ordre décidé : Identité, Temps travaillé, Habitudes, OKR,
// Tâches, Événements, Catégories. Chaque section porte sa stat, ses éléments
// et sa préférence « par défaut » pour les éléments nouveaux. Un réglage
// s'enregistre au changement ; l'identité, elle, par son bouton.
// ═══════════════════════════════════════════════════════════════════
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import UserAvatar from '@/components/UserAvatar';
import VisibilitySelect from '@/components/profile/VisibilitySelect';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import type { Visibility } from '@/lib/visibility';
import { useAuth } from '@/modules/auth/AuthContext';
import { useCategories, type Category } from '@/modules/categories';
import {
  usernameProblem,
  useSetItemVisibility,
  useSetProfilePreferences,
  useUpdateMyProfile,
  type Profile,
  type ProfilePreferences,
  type SetItemVisibilityInput,
} from '@/modules/profile';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{title}</h2>
    <div className="divide-y divide-[rgb(var(--color-border-muted))]">{children}</div>
  </section>
);

const Row: React.FC<{ label: React.ReactNode; hint?: string; children: React.ReactNode; indent?: number }> = ({
  label,
  hint,
  children,
  indent = 0,
}) => (
  <div className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0" style={indent ? { paddingLeft: indent * 16 } : undefined}>
    <div className="min-w-0 flex-1">
      <div className="text-sm text-[rgb(var(--color-text-primary))] truncate">{label}</div>
      {hint && <p className="text-xs text-[rgb(var(--color-text-muted))]">{hint}</p>}
    </div>
    {children}
  </div>
);

/** Catégories dans l'ordre de l'arbre, avec leur profondeur. */
function flattenTree(categories: readonly Category[]): { cat: Category; depth: number }[] {
  const out: { cat: Category; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    categories
      .filter((c) => (c.parentId ?? null) === parentId)
      .forEach((c) => {
        out.push({ cat: c, depth });
        if (depth < 10) walk(c.id, depth + 1);
      });
  };
  walk(null, 0);
  return out;
}

const Identity: React.FC<{ profile: Profile }> = ({ profile }) => {
  const { t } = useT('profile');
  const { user, isDemo, updateDemoProfile } = useAuth();
  const update = useUpdateMyProfile();
  const [name, setName] = useState(user?.name ?? profile.displayName ?? '');
  const [username, setUsername] = useState(profile.username ?? '');
  useEffect(() => setUsername(profile.username ?? ''), [profile.username]);

  const problem = username ? usernameProblem(username) : 'format';
  const dirty = name.trim() !== (user?.name ?? '') || username !== (profile.username ?? '');

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) { toast.error(t('edit.nameEmpty')); return; }
    if (problem) { toast.error(t(`username.${problem}`)); return; }
    // Démo : le nom vit dans la session démo (AuthContext), relu par le profil.
    if (isDemo && trimmed !== user?.name) updateDemoProfile({ name: trimmed });
    update.mutate(
      {
        username: username !== profile.username ? username : undefined,
        displayName: !isDemo && trimmed !== user?.name ? trimmed : undefined,
      },
      {
        onSuccess: () => toast.success(t('edit.saved')),
        onError: (e) => toast.error(normalizeApiError(e).message),
      },
    );
  };

  return (
    <Section title={t('edit.identity')}>
      <div className="flex items-center gap-3 pb-3">
        <UserAvatar size={48} />
        {/* Photo : même chemin que les Paramètres, qui portent le recadrage. */}
        <Link to="/settings" className="text-sm font-medium text-[rgb(var(--color-accent))]">
          {t('edit.changePhoto')}
        </Link>
      </div>
      <div className="grid gap-3 py-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium text-[rgb(var(--color-text-secondary))]">{t('edit.name')}</span>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="mt-1" />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-[rgb(var(--color-text-secondary))]">{t('edit.username')}</span>
          <div className="mt-1 flex items-center rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-background))] focus-within:ring-2 focus-within:ring-[rgb(var(--color-accent))]">
            <span className="pl-3 text-sm text-[rgb(var(--color-text-muted))]" aria-hidden="true">@</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/^@/, ''))}
              maxLength={20}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-invalid={!!problem}
              className="w-full bg-transparent px-1 py-2 text-sm outline-none"
            />
          </div>
          {problem && username && (
            <span className="mt-1 block text-xs text-[rgb(var(--color-error))]">{t(`username.${problem}`)}</span>
          )}
        </label>
      </div>
      <div className="pt-3 flex justify-end">
        <Button size="sm" onClick={save} disabled={!dirty || update.isPending}>
          {t('edit.save')}
        </Button>
      </div>
    </Section>
  );
};

interface ProfileEditPanelProps {
  profile: Profile;
}

const ProfileEditPanel: React.FC<ProfileEditPanelProps> = ({ profile }) => {
  const { t } = useT('profile');
  const prefs = profile.preferences;
  const setPrefs = useSetProfilePreferences();
  const setItem = useSetItemVisibility();
  const update = useUpdateMyProfile();
  const { data: categories = [] } = useCategories();
  const tree = useMemo(() => flattenTree(categories), [categories]);

  const onError = (e: Error) => toast.error(normalizeApiError(e).message);
  const pref = (key: keyof ProfilePreferences) => (value: Visibility | null) => {
    if (value) setPrefs.mutate({ [key]: value }, { onError });
  };
  const item = (kind: SetItemVisibilityInput['kind'], id: string) => (visibility: Visibility | null) =>
    setItem.mutate({ kind, id, visibility }, { onError });

  if (!prefs) return null;

  return (
    <div className="space-y-4">
      <Identity profile={profile} />

      <Section title={t('edit.publicTitle')}>
        <Row label={t('edit.publicLabel')} hint={t('edit.publicHint')}>
          <button
            type="button"
            role="switch"
            aria-checked={profile.publicProfile}
            aria-label={t('edit.publicLabel')}
            onClick={() => update.mutate({ publicProfile: !profile.publicProfile }, { onError })}
            className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
              profile.publicProfile ? 'bg-[rgb(var(--color-accent-solid))]' : 'bg-[rgb(var(--color-border-strong))]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                profile.publicProfile ? 'translate-x-[22px]' : 'translate-x-0.5'
              }`}
            />
          </button>
        </Row>
      </Section>

      <Section title={t('edit.workTime')}>
        <Row label={t('edit.workTimeLabel')} hint={t('edit.workTimeHint')}>
          <VisibilitySelect value={prefs.worktimeVisibility} onChange={pref('worktimeVisibility')} ariaLabel={t('edit.workTimeLabel')} />
        </Row>
      </Section>

      <Section title={t('habit.title')}>
        <Row label={t('stats.habits')}>
          <VisibilitySelect value={prefs.statsHabitsVisibility} onChange={pref('statsHabitsVisibility')} ariaLabel={t('stats.habits')} />
        </Row>
        {profile.habits.map((h) => (
          <Row key={h.id} label={<><span aria-hidden="true">{h.icon} </span>{h.name}</>}>
            <VisibilitySelect value={h.visibility} onChange={item('habit', h.id)} ariaLabel={t('edit.itemAria', { name: h.name })} />
          </Row>
        ))}
        <Row label={t('edit.default')} hint={t('edit.defaultHint')}>
          <VisibilitySelect value={prefs.defaultVisibilityHabits} onChange={pref('defaultVisibilityHabits')} ariaLabel={t('edit.defaultAria', { section: t('habit.title') })} />
        </Row>
      </Section>

      <Section title={t('okr.title')}>
        <Row label={t('stats.kr')}>
          <VisibilitySelect value={prefs.statsKrVisibility} onChange={pref('statsKrVisibility')} ariaLabel={t('stats.kr')} />
        </Row>
        {profile.okrs.map((o) => (
          <Row key={o.id} label={o.title}>
            <VisibilitySelect value={o.visibility} onChange={item('okr', o.id)} inheritLabel={t('edit.inheritCategory')} ariaLabel={t('edit.itemAria', { name: o.title })} />
          </Row>
        ))}
        <Row label={t('edit.default')} hint={t('edit.defaultOkrHint')}>
          <VisibilitySelect value={prefs.defaultVisibilityOkrs} onChange={pref('defaultVisibilityOkrs')} ariaLabel={t('edit.defaultAria', { section: t('okr.title') })} />
        </Row>
      </Section>

      <Section title={t('task.title')}>
        <Row label={t('stats.tasks')}>
          <VisibilitySelect value={prefs.statsTasksVisibility} onChange={pref('statsTasksVisibility')} ariaLabel={t('stats.tasks')} />
        </Row>
        {profile.tasks.map((tk) => (
          <Row key={tk.id} label={tk.name}>
            <VisibilitySelect value={tk.visibility} onChange={item('task', tk.id)} inheritLabel={t('edit.inheritCategory')} ariaLabel={t('edit.itemAria', { name: tk.name })} />
          </Row>
        ))}
        {profile.tasks.length === 0 && <p className="py-2.5 text-xs text-[rgb(var(--color-text-muted))]">{t('edit.noTask')}</p>}
      </Section>

      <Section title={t('edit.events')}>
        <Row label={t('stats.agenda')}>
          <VisibilitySelect value={prefs.statsAgendaVisibility} onChange={pref('statsAgendaVisibility')} ariaLabel={t('stats.agenda')} />
        </Row>
      </Section>

      {tree.length > 0 && (
        <Section title={t('edit.categories')}>
          <p className="pb-2.5 text-xs text-[rgb(var(--color-text-muted))]">{t('edit.categoriesHint')}</p>
          {tree.map(({ cat, depth }) => (
            <Row key={cat.id} label={cat.name} indent={depth}>
              {/* Racine sans réglage = Privé : « Comme la catégorie parente »
                  n'a de sens que sous une parente. */}
              <VisibilitySelect
                value={depth === 0 ? (cat.visibility ?? 'private') : (cat.visibility ?? null)}
                onChange={item('category', cat.id)}
                inheritLabel={depth > 0 ? t('edit.inheritParent') : undefined}
                ariaLabel={t('edit.itemAria', { name: cat.name })}
              />
            </Row>
          ))}
        </Section>
      )}
    </div>
  );
};

export default ProfileEditPanel;
