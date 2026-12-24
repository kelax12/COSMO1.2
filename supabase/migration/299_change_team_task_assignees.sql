-- ═══════════════════════════════════════════════════════════════════
-- 299 · Assignés d'une tâche d'équipe : ajouter et retirer, jamais remplacer
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175339), relue au catalogue.
--
-- Preuve : `supabase/proofs/299.proof.sql`.
--
-- Le client envoyait la liste entière telle qu'il l'avait lue : deux personnes
-- en même temps, et le second enregistrement effaçait le premier. La base reçoit
-- maintenant l'ÉCART et l'applique à la liste du moment, ligne verrouillée.
--
-- INVOKER : `team_tasks_update`, le périmètre d'assignation, l'historique et les
-- notifications restent portés par les policies et triggers existants.
-- Idempotente ; un appel rejoué ne change rien.

CREATE OR REPLACE FUNCTION public.change_team_task_assignees(p_task uuid, p_add uuid[], p_remove uuid[])
RETURNS public.team_tasks
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_now uuid[];
  v_new uuid[];
  v_row public.team_tasks;
BEGIN
  -- Verrou d'abord : la lecture rend la liste laissée par l'écriture précédente.
  SELECT t.assignee_ids INTO v_now FROM public.team_tasks t WHERE t.id = p_task FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(array_agg(x.u ORDER BY x.o), '{}') INTO v_new
    FROM (
      SELECT u, min(o) AS o
        FROM unnest(v_now || COALESCE(p_add, '{}')) WITH ORDINALITY AS l(u, o)
       WHERE u IS NOT NULL
         AND (u <> ALL (COALESCE(p_remove, '{}')) OR u = ANY (COALESCE(p_add, '{}')))
       GROUP BY u
    ) x;

  IF v_new IS DISTINCT FROM v_now THEN
    UPDATE public.team_tasks SET assignee_ids = v_new WHERE id = p_task RETURNING * INTO v_row;
  ELSE
    SELECT * INTO v_row FROM public.team_tasks WHERE id = p_task;
  END IF;
  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  RETURN v_row;
END;
$function$;

REVOKE ALL ON FUNCTION public.change_team_task_assignees(uuid, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.change_team_task_assignees(uuid, uuid[], uuid[]) TO authenticated;
