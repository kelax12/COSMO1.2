// ═══════════════════════════════════════════════════════════════════
// TEAM-OKRS MODULE - Supabase Repository
// ═══════════════════════════════════════════════════════════════════

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { warnIfTruncated } from '@/lib/pagination.warning';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { getCurrentUserId } from '@/lib/auth-user';
import { makeApiError, normalizeApiError } from '@/lib/normalizeApiError';
import { ITeamOKRsRepository } from './repository';
import { normalizeTeamKR, teamKREstimatedTime, teamKRWeight, type NormalizedTeamKR } from './kr-rules';
import {
  TeamOKR,
  TeamOKRAudience,
  TeamKeyResult,
  CreateTeamOKRInput,
  EditTeamOKRInput,
  UpdateTeamKRInput,
  TrashedTeamOKR,
} from './types';
import type { ProjectHealth } from './execution.types';
import type { DbPatch } from '@/lib/db-contract';

interface OkrRow {
  id: string;
  org_id: string;
  title: string;
  description: string | null;
  category_id: string | null;
  start_date: string | null;
  end_date: string | null;
  created_by: string;
  created_at: string;
  parent_okr_id?: string | null;
  /** Mig. 205. */
  audience?: string | null;
  health?: string | null;
  health_updated_at?: string | null;
}

interface KrRow {
  id: string;
  okr_id: string;
  org_id: string;
  title: string;
  current_value: number;
  target_value: number;
  unit: string | null;
  assignee_id: string | null;
  completed: boolean;
  completed_at: string | null;
  weight: number | null;
  estimated_time: number | null;
  progress_mode?: string | null;
  contributor_ids?: string[] | null;
  health?: string | null;
  health_updated_at?: string | null;
}

// Coefficient effectif : entier borné [1, 10], défaut 1 (rétrocompat).
const clampWeight = (w: unknown): number => teamKRWeight(Number(w));

/** Colonnes d'un KR normalisé (`kr-rules.ts`, règles partagées avec la démo). */
const krFieldsToDb = (n: NormalizedTeamKR) => ({
  title: n.title,
  current_value: n.currentValue,
  target_value: n.targetValue,
  unit: n.unit,
  assignee_id: n.assigneeId,
  weight: n.weight,
  estimated_time: n.estimatedTime,
  progress_mode: n.progressMode,
  contributor_ids: n.contributorIds,
});

/** Équipes et personnes d'un OKR, sans doublon et bornées comme en base. */
const uniqueIds = (ids: string[], max: number): string[] => Array.from(new Set(ids)).slice(0, max);

/** Mig. 296. Client sans schéma : `null` = ne pas toucher, que le type généré refuse. */
const callRpc = (fn: 'create_team_okr' | 'update_team_okr', args: Record<string, unknown>) =>
  (supabase as unknown as SupabaseClient).rpc(fn, args);

const toHealth = (raw: string | null | undefined): ProjectHealth | null =>
  raw === 'on_track' || raw === 'at_risk' || raw === 'off_track' ? raw : null;

const mapKr = (r: KrRow): TeamKeyResult => ({
  id: r.id,
  okrId: r.okr_id,
  orgId: r.org_id,
  title: r.title,
  currentValue: Number(r.current_value),
  // Garde B17 : target_value a CHECK > 0 en DB, on reste défensif à la lecture.
  targetValue: Number(r.target_value) > 0 ? Number(r.target_value) : 1,
  unit: r.unit ?? undefined,
  assigneeId: r.assignee_id,
  completed: r.completed,
  completedAt: r.completed_at,
  weight: clampWeight(r.weight),
  estimatedTime: Number(r.estimated_time) > 0 ? Number(r.estimated_time) : 30,
  progressMode: r.progress_mode === 'tasks' ? 'tasks' : 'manual',
  contributorIds: r.contributor_ids ?? [],
  health: toHealth(r.health),
  healthUpdatedAt: r.health_updated_at ?? null,
});

/** Colonne absente (ligne d'avant la mig. 205) : on la déduit des liens. */
const toAudience = (raw: string | null | undefined, hasTeams: boolean): TeamOKRAudience =>
  raw === 'teams' || raw === 'custom' || raw === 'org' ? raw : hasTeams ? 'teams' : 'org';

export class SupabaseTeamOKRsRepository implements ITeamOKRsRepository {
  async getAll(orgId: string): Promise<TeamOKR[]> {
    if (!supabase) throw new Error('Supabase not configured');
    // M1 : plus de plafond silencieux à 200 objectifs.
    const db = supabase;
    const okrRows = await fetchAllPages<OkrRow>(async (from, to) => {
      const { data, error } = await db
        .from('team_okrs')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return (data ?? []) as OkrRow[];
    }, 1000, 5000);
    const okrs = warnIfTruncated(okrRows, 5000, 'team_okrs');
    if (okrs.length === 0) return [];

    // Sans `.range`, PostgREST plafonne en silence à son `max-rows` (1 000 sur
    // Supabase) : une organisation à 300 OKR de 4 KR perdait des KR sans erreur.
    const krRows = await fetchAllPages<KrRow>(async (from, to) => {
      const { data, error: krErr } = await db
        .from('team_key_results')
        .select('*')
        .eq('org_id', orgId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to);
      if (krErr) throw normalizeApiError(krErr);
      return (data ?? []) as KrRow[];
    }, 1000, 50000);
    // PER-01 : le plafond des KR se signale comme celui des objectifs.
    warnIfTruncated(krRows, 50000, 'team_key_results');
    const krsByOkr = new Map<string, TeamKeyResult[]>();
    for (const kr of krRows) {
      const arr = krsByOkr.get(kr.okr_id) ?? [];
      arr.push(mapKr(kr));
      krsByOkr.set(kr.okr_id, arr);
    }

    // Rattachements d'équipes (cloisonnement) — RLS ne renvoie que les OKR
    // accessibles, donc les liens lus sont cohérents avec `okrs`.
    const linkRows = await fetchAllPages<{ okr_id: string; team_id: string }>(async (from, to) => {
      const { data, error } = await db
        .from('team_okr_teams')
        .select('okr_id, team_id')
        .eq('org_id', orgId)
        .order('okr_id', { ascending: true })
        .order('team_id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return data ?? [];
    }, 1000, 50000);
    warnIfTruncated(linkRows, 50000, 'team_okr_teams');
    const teamsByOkr = new Map<string, string[]>();
    for (const l of linkRows) {
      const arr = teamsByOkr.get(l.okr_id) ?? [];
      arr.push(l.team_id);
      teamsByOkr.set(l.okr_id, arr);
    }

    // Personnes nommées (mig. 205). La policy ne rend que les liens des OKR
    // que l'appelant voit : la liste d'un OKR confidentiel ne fuit pas.
    const memberRows = await fetchAllPages<{ okr_id: string; user_id: string }>(async (from, to) => {
      const { data, error } = await db
        .from('team_okr_members')
        .select('okr_id, user_id')
        .eq('org_id', orgId)
        .order('okr_id', { ascending: true })
        .order('user_id', { ascending: true })
        .range(from, to);
      if (error) throw normalizeApiError(error);
      return data ?? [];
    }, 1000, 50000);
    warnIfTruncated(memberRows, 50000, 'team_okr_members');
    const membersByOkr = new Map<string, string[]>();
    for (const m of memberRows) {
      const arr = membersByOkr.get(m.okr_id) ?? [];
      arr.push(m.user_id);
      membersByOkr.set(m.okr_id, arr);
    }

    return okrs.map((o) => ({
      id: o.id,
      orgId: o.org_id,
      title: o.title,
      description: o.description ?? undefined,
      categoryId: o.category_id,
      startDate: o.start_date ?? undefined,
      endDate: o.end_date ?? undefined,
      createdBy: o.created_by,
      createdAt: o.created_at,
      teamIds: teamsByOkr.get(o.id) ?? [],
      audience: toAudience(o.audience, teamsByOkr.has(o.id)),
      memberIds: membersByOkr.get(o.id) ?? [],
      keyResults: krsByOkr.get(o.id) ?? [],
      parentOkrId: o.parent_okr_id ?? null,
      // « Colonne absente » et « santé non déclarée » sont deux choses.
      ...(o.health !== undefined ? { health: toHealth(o.health), healthUpdatedAt: o.health_updated_at ?? null } : {}),
    }));
  }

  async create(orgId: string, input: CreateTeamOKRInput): Promise<TeamOKR> {
    if (!supabase) throw new Error('Supabase not configured');
    const uid = await getCurrentUserId();
    if (!uid) throw makeApiError('not_authenticated');

    const teamIds = uniqueIds(input.teamIds ?? [], 20);
    const audience = input.audience ?? (teamIds.length > 0 ? 'teams' : 'org');
    const memberIds = audience === 'custom' ? uniqueIds(input.memberIds ?? [], 50) : [];
    const krs = input.keyResults.slice(0, 10).map(normalizeTeamKR);
    // La fonction rend les identifiants, pas la ligne : la relire échouerait
    // pour qui crée un OKR réservé à une équipe dont il n'est pas (bug #9).
    const { data, error } = await callRpc('create_team_okr', {
      p_org: orgId,
      p_okr: {
        title: input.title,
        description: input.description ?? null,
        category_id: input.categoryId ?? null,
        start_date: input.startDate || null,
        end_date: input.endDate || null,
        audience,
        parent_okr_id: input.parentOkrId ?? null,
      },
      p_team_ids: teamIds,
      p_member_ids: memberIds,
      p_key_results: krs.map(krFieldsToDb),
    });
    if (error) throw normalizeApiError(error);
    const created = data as { id: string; created_at: string; key_result_ids: string[] };

    return {
      id: created.id,
      orgId,
      title: input.title,
      description: input.description || undefined,
      categoryId: input.categoryId ?? undefined,
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
      createdBy: uid,
      createdAt: created.created_at,
      teamIds,
      audience,
      memberIds,
      // Rendus dans l'ordre de saisie : la fiche y accroche les projets reliés.
      keyResults: krs.map((kr, index) => ({
        ...kr,
        id: created.key_result_ids[index],
        okrId: created.id,
        orgId,
        unit: kr.unit ?? undefined,
        completedAt: kr.completed ? created.created_at : null,
      })),
      parentOkrId: input.parentOkrId ?? null,
    };
  }

  async update(okrId: string, input: EditTeamOKRInput): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const patch: DbPatch<'team_okrs'> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description || null;
    if (input.categoryId !== undefined) patch.category_id = input.categoryId;
    if (input.startDate !== undefined) patch.start_date = input.startDate || null;
    if (input.endDate !== undefined) patch.end_date = input.endDate || null;
    if (input.parentOkrId !== undefined) patch.parent_okr_id = input.parentOkrId;
    if (input.audience !== undefined) patch.audience = input.audience;
    const { teamIds, memberIds, keyResults } = input;
    if (Object.keys(patch).length === 0 && !teamIds && !memberIds && !keyResults) return;

    // `null` = ne pas toucher à cette liste.
    const { error } = await callRpc('update_team_okr', {
      p_okr: okrId,
      p_patch: patch,
      p_team_ids: teamIds ? uniqueIds(teamIds, 20) : null,
      p_member_ids: memberIds ? (input.audience === 'custom' ? uniqueIds(memberIds, 50) : []) : null,
      p_key_results: keyResults?.slice(0, 10).map((kr) => ({ id: kr.id ?? null, ...krFieldsToDb(normalizeTeamKR(kr)) })) ?? null,
      p_opened: input.openedKrValues ?? null,
    });
    if (error) throw normalizeApiError(error);
  }

  async setHealth(okrId: string, health: ProjectHealth): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase
      .from('team_okrs').update({ health }).eq('id', okrId).select('id');
    if (error) throw normalizeApiError(error);
    // Sous RLS, une écriture refusée touche 0 ligne SANS erreur.
    if (!data || data.length === 0) throw makeApiError('not_allowed');
  }

  async remove(okrId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    // Corbeille (mig. 193) : la policy DELETE est désormais réservée à
    // l'admin, et un DELETE direct effacerait KR et points d'étape sans retour.
    const { error } = await supabase.rpc('trash_team_okr', { p_okr: okrId });
    if (error) throw normalizeApiError(error);
  }

  async getTrash(orgId: string): Promise<TrashedTeamOKR[]> {
    if (!supabase) throw new Error('Supabase not configured');
    const { data, error } = await supabase.rpc('get_team_okr_trash', { p_org: orgId });
    if (error) throw normalizeApiError(error);
    return ((data ?? []) as { id: string; title: string; deleted_at: string; deleted_by: string | null; created_by: string | null }[])
      .map((r) => ({ id: r.id, title: r.title, deletedAt: r.deleted_at, deletedBy: r.deleted_by, createdBy: r.created_by }));
  }

  async restore(okrId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase.rpc('restore_team_okr', { p_okr: okrId });
    if (error) throw normalizeApiError(error);
  }

  async purge(okrId: string): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const { error } = await supabase.rpc('purge_team_okr', { p_okr: okrId });
    if (error) throw normalizeApiError(error);
  }

  async updateKeyResult(krId: string, input: UpdateTeamKRInput, seenValue?: number): Promise<void> {
    if (!supabase) throw new Error('Supabase not configured');
    const patch: DbPatch<'team_key_results'> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.currentValue !== undefined) patch.current_value = input.currentValue;
    if (input.targetValue !== undefined && input.targetValue > 0) patch.target_value = input.targetValue;
    if (input.unit !== undefined) patch.unit = input.unit || null;
    if (input.assigneeId !== undefined) patch.assignee_id = input.assigneeId;
    if (input.weight !== undefined) patch.weight = teamKRWeight(input.weight);
    if (input.estimatedTime !== undefined) patch.estimated_time = teamKREstimatedTime(input.estimatedTime);
    if (input.progressMode !== undefined) patch.progress_mode = input.progressMode;
    if (input.contributorIds !== undefined) patch.contributor_ids = input.contributorIds;
    if (input.completed !== undefined) {
      patch.completed = input.completed;
      patch.completed_at = input.completed ? new Date().toISOString() : null;
    }
    // Comparer et écrire dans la même instruction : deux saisies simultanées ne
    // peuvent pas toutes deux trouver la valeur qu'elles ont vue.
    const write = supabase.from('team_key_results').update(patch).eq('id', krId);
    const { data, error } = await (seenValue === undefined ? write : write.eq('current_value', seenValue)).select('id');
    if (error) throw normalizeApiError(error);
    if (data && data.length > 0) return;
    if (seenValue === undefined) throw makeApiError('not_allowed');

    // Zéro ligne : valeur changée entre-temps, ou écriture refusée par la RLS.
    const { data: now, error: readErr } = await supabase
      .from('team_key_results').select('current_value').eq('id', krId).maybeSingle();
    if (readErr) throw normalizeApiError(readErr);
    throw makeApiError(now && Number(now.current_value) !== seenValue ? 'kr_value_changed' : 'not_allowed');
  }
}
