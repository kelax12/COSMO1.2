-- Preuve de la mig. 299 (assignés : écart appliqué à la liste du moment).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A propriétaire · M et N membres sans droit d'assigner · X hors organisation.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0299';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0299';
  N   constant uuid := '00000000-0000-0000-0000-0000000c0299';
  X   constant uuid := '00000000-0000-0000-0000-0000000d0299';
  O   constant uuid := '10000000-0000-0000-0000-000000000299';
  P   constant uuid := '30000000-0000-0000-0000-000000000299';
  T   constant uuid := '40000000-0000-0000-0000-000000000299';
  r   record;
  v_got text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (X, 'x@p299.invalid');
  INSERT INTO auth.users (id, email) SELECT u, 'u' || right(u::text, 8) || '@p299.invalid' FROM unnest(ARRAY[A, M, N]) u;
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 299', A, 'PRF299AA');
  INSERT INTO public.organization_members (org_id, user_id, role, manager_id, joined_at)
    SELECT O, u, CASE WHEN u = A THEN 'admin' ELSE 'member' END, CASE WHEN u = A THEN NULL ELSE A END, now() - interval '1 day' FROM unnest(ARRAY[A, M, N]) u
    ON CONFLICT DO NOTHING;
  INSERT INTO public.org_member_permissions (org_id, user_id, can_edit_any_task) VALUES (O, N, false)
    ON CONFLICT (org_id, user_id) DO UPDATE SET can_edit_any_task = false;
  INSERT INTO public.team_projects (id, org_id, name, created_by, owner_id) VALUES (P, O, 'P', A, A);
  INSERT INTO public.team_tasks (id, org_id, project_id, name, created_by, assignee_ids) VALUES (T, O, P, 'T', A, '{}');
  EXECUTE $mig$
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
$mig$;


  FOR r IN SELECT * FROM (VALUES
    (1, 'premiere fenetre : ajouter M', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%2$L]::uuid[], '{}')).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '1', true),
    (2, 'seconde fenetre, restee sur la liste vide : ajouter N', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%3$L]::uuid[], '{}')).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '2', true),
    (3, 'les deux assignes restent', NULL::uuid, $q$SELECT string_agg(CASE u WHEN %1$L THEN 'A' WHEN %2$L THEN 'M' WHEN %3$L THEN 'N' END, '' ORDER BY o) FROM public.team_tasks, unnest(assignee_ids) WITH ORDINALITY x(u, o) WHERE id = %6$L$q$, 'MN', false),
    (4, 'rejouer ne change rien', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%3$L]::uuid[], '{}')).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '2', false),
    (5, 'remplacer M par A garde N', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%1$L]::uuid[], ARRAY[%2$L]::uuid[])).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '2', true),
    (6, 'ordre stable', NULL::uuid, $q$SELECT string_agg(CASE u WHEN %1$L THEN 'A' WHEN %2$L THEN 'M' WHEN %3$L THEN 'N' END, '' ORDER BY o) FROM public.team_tasks, unnest(assignee_ids) WITH ORDINALITY x(u, o) WHERE id = %6$L$q$, 'NA', false),
    (7, 'listes NULL sans effet', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, NULL, NULL)).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '2', false),
    (8, 'hors organisation : introuvable', X, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%4$L]::uuid[], '{}')).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, 'not_found', false),
    (9, 'assigner quelqu un hors organisation', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, ARRAY[%4$L]::uuid[], '{}')).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, 'team_tasks: ', false),
    (10, 'tache inconnue', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%5$L, NULL, NULL)).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, 'not_found', false),
    (11, 'tout retirer', A, $q$SELECT array_length(COALESCE((public.change_team_task_assignees(%6$L, '{}', ARRAY[%1$L, %3$L]::uuid[])).assignee_ids, '{}') || %1$L::uuid, 1) - 1$q$, '0', false),
    (12, 'anon ferme', NULL::uuid, $q$SELECT has_function_privilege('anon', 'public.change_team_task_assignees(uuid,uuid[],uuid[])', 'EXECUTE')$q$, 'false', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, M, N, X, O, T) INTO v_got;
      IF NOT r.garder THEN RAISE EXCEPTION 'ANNULE'; END IF;
    EXCEPTION
      WHEN OTHERS THEN IF SQLERRM <> 'ANNULE' THEN v_got := SQLERRM; END IF;
    END;
    EXECUTE 'RESET ROLE';
    IF COALESCE(v_got, 'NUL') = r.attendu OR (length(r.attendu) > 5 AND starts_with(v_got, r.attendu)) THEN
      IF r.cas IS NOT NULL THEN res := res || format('ok %s %s', lpad(r.rang::text, 2, '0'), r.cas); END IF;
    ELSE
      ko := ko + 1;
      res := res || format('ECHEC %s %s : %s', lpad(r.rang::text, 2, '0'), COALESCE(r.cas, 'preparation'), COALESCE(v_got, 'NUL'));
    END IF;
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
