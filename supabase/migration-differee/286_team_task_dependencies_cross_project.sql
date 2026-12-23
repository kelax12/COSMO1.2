-- ═══════════════════════════════════════════════════════════════════
-- Migration 286 : dépendances entre tâches de PROJETS DIFFÉRENTS
--
-- DIFFÉRÉE : écrite, pas appliquée. À appliquer AVANT le front qui propose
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
-- L'anti-cycle et la policy INSERT (voir les deux tâches) ne changent pas.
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

COMMIT;
