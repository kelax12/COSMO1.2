-- ═══════════════════════════════════════════════════════════════════
-- Migration 286 : dépendances entre tâches de PROJETS DIFFÉRENTS
--
-- Preuve : `supabase/proofs/286.proof.sql`. Ordre : AVANT le front qui propose
-- les tâches d'autres projets, sinon l'ajout est refusé
-- (`dependency_cross_project`).
--
-- Décision d'Axel : « bloquée par » et « bloque » ne dépendent pas du projet.
--
-- CE QUI REMPLACE L'ANCIENNE RÈGLE « MÊME PROJET » (mig. 108)
--   1. Même ORGANISATION, tenue par le trigger : la règle « même projet »
--      l'impliquait, il faut désormais la dire.
--   2. Cloisonnement : une arête n'est lue que si les DEUX tâches sont
--      visibles. La policy SELECT l'exige déjà (mig. 243) ; la RPC de lecture
--      ne filtrait que la tâche bloquée et révélerait l'identifiant d'une
--      tâche d'un projet cloisonné.
--   3. Anti-cycle : sous RLS, le trigger ne voit pas les arêtes des projets
--      cachés et laisserait fermer un cycle. La marche passe par une fonction
--      DEFINER (pas le trigger lui-même), qui ne répond que pour deux tâches
--      visibles de l'appelant.
--   4. Écriture : lire un projet ne suffit plus. Poser ou retirer un lien
--      exige de pouvoir MODIFIER la tâche bloquée (même règle que
--      `team_tasks_update`) ; l'insertion exige en plus de voir la bloquante.
--
-- `CREATE OR REPLACE` garde les droits d'exécution existants.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.validate_team_task_dependency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
DECLARE
  v_task_org    UUID;
  v_depends_org UUID;
BEGIN
  SELECT org_id INTO v_task_org
    FROM public.team_tasks WHERE id = NEW.task_id;
  SELECT org_id INTO v_depends_org
    FROM public.team_tasks WHERE id = NEW.depends_on_id;

  -- Une tâche d'une autre organisation se refuse comme une tâche absente.
  IF v_task_org IS NULL OR v_depends_org IS NULL OR v_task_org <> v_depends_org THEN
    RAISE EXCEPTION 'dependency_task_missing';
  END IF;

  -- `org_id` n'est jamais pris depuis l'input : il est redérivé de la tâche.
  NEW.org_id := v_task_org;
  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION public.get_my_team_task_dependencies(p_org uuid)
RETURNS SETOF public.team_task_dependencies
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT d.*
  FROM public.team_task_dependencies d
  JOIN public.team_tasks t ON t.id = d.task_id
  JOIN public.team_tasks b ON b.id = d.depends_on_id
  WHERE d.org_id = p_org
    AND t.deleted_at IS NULL
    AND b.deleted_at IS NULL
    AND t.project_id IN (SELECT public.my_team_project_ids(p_org))
    AND b.project_id IN (SELECT public.my_team_project_ids(p_org));
$function$;

CREATE OR REPLACE FUNCTION public.team_task_dependency_would_cycle(p_task uuid, p_depends_on uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH RECURSIVE ends AS (
    SELECT 1
     WHERE (SELECT count(*) FROM public.team_tasks t
             WHERE t.id IN (p_task, p_depends_on)
               AND public.can_access_team_project(t.project_id)) = 2
  ),
  -- UNION (sans ALL) : la marche s'arrête aussi sur un cycle déjà présent.
  upstream(id) AS (
    SELECT p_depends_on FROM ends
    UNION
    SELECT d.depends_on_id
      FROM public.team_task_dependencies d
      JOIN upstream u ON d.task_id = u.id
  )
  SELECT EXISTS (SELECT 1 FROM upstream WHERE id = p_task);
$function$;

REVOKE ALL ON FUNCTION public.team_task_dependency_would_cycle(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_task_dependency_would_cycle(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.prevent_team_task_dependency_cycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $fn$
BEGIN
  IF public.team_task_dependency_would_cycle(NEW.task_id, NEW.depends_on_id) THEN
    RAISE EXCEPTION 'dependency_cycle';
  END IF;
  RETURN NEW;
END;
$fn$;

DROP POLICY IF EXISTS "team_task_dependencies_insert" ON public.team_task_dependencies;
CREATE POLICY "team_task_dependencies_insert"
  ON public.team_task_dependencies FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.team_tasks t
       WHERE t.id = task_id
         AND (public.my_org_perm(t.org_id, 'task.editAny')
              OR t.created_by = (SELECT auth.uid())
              OR (SELECT auth.uid()) = ANY (t.assignee_ids)
              OR public.my_project_role(t.project_id) IN ('lead', 'contributor'))
         -- Lecteur du projet : ses seules tâches assignées (même règle que le
         -- trigger `enforce_team_task_project_role`), quel que soit son droit.
         AND (public.is_org_admin(t.org_id)
              OR (SELECT auth.uid()) = ANY (COALESCE(t.assignee_ids, '{}'::uuid[]))
              OR public.my_project_role(t.project_id) IS DISTINCT FROM 'viewer')
    )
    AND EXISTS (SELECT 1 FROM public.team_tasks b WHERE b.id = depends_on_id)
  );

DROP POLICY IF EXISTS "team_task_dependencies_delete" ON public.team_task_dependencies;
CREATE POLICY "team_task_dependencies_delete"
  ON public.team_task_dependencies FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.team_tasks t
       WHERE t.id = task_id
         AND (public.my_org_perm(t.org_id, 'task.editAny')
              OR t.created_by = (SELECT auth.uid())
              OR (SELECT auth.uid()) = ANY (t.assignee_ids)
              OR public.my_project_role(t.project_id) IN ('lead', 'contributor'))
         -- Lecteur du projet : ses seules tâches assignées (même règle que le
         -- trigger `enforce_team_task_project_role`), quel que soit son droit.
         AND (public.is_org_admin(t.org_id)
              OR (SELECT auth.uid()) = ANY (COALESCE(t.assignee_ids, '{}'::uuid[]))
              OR public.my_project_role(t.project_id) IS DISTINCT FROM 'viewer')
    )
  );

COMMIT;
