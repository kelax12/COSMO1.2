-- ═══════════════════════════════════════════════════════════════════
-- 289 · Un membre suspendu ou expiré n'a plus aucun droit d'organisation
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020325), relue au catalogue.
-- Preuve : `supabase/proofs/289.proof.sql`.
--
-- `is_org_member` et `is_org_admin` disent qui est actif (`suspended_at`,
-- `access_expires_at`). Les helpers de hiérarchie, de profil et d'objectifs
-- appliquent désormais la même règle à l'APPELANT. La personne visée, elle,
-- peut être suspendue : un admin doit continuer de la voir et de la gérer.
--
--   · Écrire dans un projet ou un objectif suppose d'y avoir accès : création
--     d'une tâche (créateur du projet compris, qui peut le confier à une équipe
--     dont il n'est pas) et d'un résultat clé.
--   · Le test de cycle entre projets ne répond que pour deux projets visibles,
--     comme celui entre tâches (mig. 286).
--
-- `CREATE OR REPLACE` garde les droits d'exécution existants.
-- Ordre : libre, aucun changement de front. Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.my_managed_user_ids()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE(ARRAY(
    SELECT DISTINCT target.user_id
    FROM public.organization_members me
    JOIN public.organization_members target
      ON target.org_id = me.org_id
    WHERE me.user_id = auth.uid()
      AND me.suspended_at IS NULL
      AND (me.access_expires_at IS NULL OR me.access_expires_at > now())
      AND target.user_id IS NOT NULL
      AND target.user_id <> auth.uid()
      AND (
        me.role = 'admin'
        OR target.user_id IN (SELECT public.get_subtree(me.org_id, auth.uid()))
      )
  ), '{}'::uuid[]);
$function$;

CREATE OR REPLACE FUNCTION public.shares_org_with(p_target uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members mine
    JOIN public.organization_members theirs
      ON theirs.org_id = mine.org_id
    WHERE mine.user_id = auth.uid()
      AND mine.suspended_at IS NULL
      AND (mine.access_expires_at IS NULL OR mine.access_expires_at > now())
      AND theirs.user_id = p_target
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_above(p_org uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.is_org_member(p_org)
     AND p_user IN (SELECT public.get_subtree(p_org, auth.uid()));
$function$;

CREATE OR REPLACE FUNCTION public.i_have_subordinates(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.is_org_member(p_org) AND EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE org_id = p_org AND manager_id = (SELECT auth.uid())
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_org_manager(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.is_org_admin(p_org) OR public.i_have_subordinates(p_org);
$function$;

CREATE OR REPLACE FUNCTION public.can_access_team_okr(p_okr uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.team_okrs o
    WHERE o.id = p_okr
      AND o.deleted_at IS NULL
      AND public.is_org_member(o.org_id)
      AND (
        public.is_org_admin(o.org_id)
        OR (
          o.audience = 'org'
          AND NOT EXISTS (SELECT 1 FROM public.team_okr_teams l WHERE l.okr_id = o.id)
          AND NOT EXISTS (SELECT 1 FROM public.team_okr_members m WHERE m.okr_id = o.id)
        )
        OR EXISTS (
          SELECT 1 FROM public.team_okr_teams l
          JOIN public.org_team_members tm ON tm.team_id = l.team_id
          WHERE l.okr_id = o.id
            AND (
              tm.user_id = auth.uid()
              OR tm.user_id IN (SELECT public.get_subtree(o.org_id, auth.uid()))
            )
        )
        OR (
          o.audience = 'custom'
          AND EXISTS (
            SELECT 1 FROM public.team_okr_members m
            WHERE m.okr_id = o.id
              AND (
                m.user_id = auth.uid()
                OR m.user_id IN (SELECT public.get_subtree(o.org_id, auth.uid()))
              )
          )
        )
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.team_project_dependency_would_cycle(p_project uuid, p_depends_on uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.can_access_team_project(p_project)
     AND public.can_access_team_project(p_depends_on)
     AND EXISTS (
    WITH RECURSIVE upstream(id) AS (
      SELECT p_depends_on
      UNION
      SELECT d.depends_on_id
        FROM public.team_project_dependencies d
        JOIN upstream u ON d.project_id = u.id
    )
    SELECT 1 FROM upstream WHERE id = p_project
  );
$function$;

-- ── Création d'une tâche et d'un résultat clé ───────────────────────
CREATE OR REPLACE FUNCTION public.can_add_team_task(p_project uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT public.can_access_team_project(p_project) OR EXISTS (
    SELECT 1 FROM public.team_projects p
     WHERE p.id = p_project
       AND p.created_by = (SELECT auth.uid())
       AND public.is_org_member(p.org_id)
  );
$function$;

REVOKE ALL ON FUNCTION public.can_add_team_task(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_add_team_task(uuid) TO authenticated;

DROP POLICY IF EXISTS "team_tasks_insert" ON public.team_tasks;
CREATE POLICY "team_tasks_insert" ON public.team_tasks FOR INSERT
  WITH CHECK (
    created_by = (SELECT auth.uid())
    AND (public.my_org_perm(org_id, 'task.create')
      OR public.my_project_role(project_id) IN ('lead', 'contributor'))
    AND public.can_add_team_task(project_id)
  );

DROP POLICY IF EXISTS "team_krs_insert" ON public.team_key_results;
CREATE POLICY "team_krs_insert" ON public.team_key_results FOR INSERT
  WITH CHECK (public.my_org_perm(org_id, 'okr.create') AND public.can_manage_team_okr_audience(okr_id));

COMMIT;
