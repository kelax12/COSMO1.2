-- Preuve de la mig. 282 (le validateur désigné valide ou renvoie), acteur par
-- acteur.
--
-- Même forme que `274.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée, à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, tout échoue (fonction absente).
--
-- Acteurs de O : A admin et créateur · V validateur, simple LECTEUR du projet,
--   sans `task.editAny` · W assigné · M membre lecteur, non validateur · S
--   validateur suspendu · L validateur parti · H validateur hors de l'équipe
--   qui voit P2 · X admin d'une AUTRE organisation · anon.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0282';
  V   constant uuid := '00000000-0000-0000-0000-0000000b0282';
  W   constant uuid := '00000000-0000-0000-0000-0000000c0282';
  M   constant uuid := '00000000-0000-0000-0000-0000000d0282';
  S   constant uuid := '00000000-0000-0000-0000-0000000e0282';
  L   constant uuid := '00000000-0000-0000-0000-0000000f0282';
  H   constant uuid := '00000000-0000-0000-0000-000000100282';
  X   constant uuid := '00000000-0000-0000-0000-000000110282';
  O   constant uuid := '10000000-0000-0000-0000-000000000282';
  O2  constant uuid := '10000000-0000-0000-0000-000000001282';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000282';
  P1  constant uuid := '30000000-0000-0000-0000-000000000282';
  P2  constant uuid := '30000000-0000-0000-0000-000000001282';
  T1  constant uuid := '40000000-0000-0000-0000-000000000282';
  T2  constant uuid := '40000000-0000-0000-0000-000000001282';
  T3  constant uuid := '40000000-0000-0000-0000-000000002282';
  T4  constant uuid := '40000000-0000-0000-0000-000000003282';
  T5  constant uuid := '40000000-0000-0000-0000-000000004282';
  T6  constant uuid := '40000000-0000-0000-0000-000000005282';
  T7  constant uuid := '40000000-0000-0000-0000-000000006282';
  T8  constant uuid := '40000000-0000-0000-0000-000000007282';
  r   record;
  v_before jsonb;
  v_after  jsonb;
  v_sql text;
  v_err text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 282 · Le validateur désigné valide ou renvoie la tâche, et rien d'autre
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175323), relue au catalogue.
--
-- Preuve : `supabase/proofs/282.proof.sql`.
--
-- Avant : `team_tasks_update` (mig. 190) ne cite pas `validator_id`, et
-- `enforce_team_task_project_role` arrête le lecteur d'un projet. Désigné sans
-- autre droit, le validateur reçoit la tâche en `review` et ne peut rien en faire.
--
--   · Une RPC, pas une policy élargie : une policy juge une LIGNE, pas des
--     colonnes ; elle ouvrirait titre, échéance, assignés et projet.
--   · Elle n'écrit que `status`. `completed` et `completed_at` suivent par
--     `sync_team_task_status` ; historique, notifications, automatisations et
--     webhooks partent des triggers existants, l'auteur restant `auth.uid()`.
--   · Refus : `not_found` (inconnue, supprimée ou invisible : une seule réponse,
--     pas d'oracle), `forbidden` (je n'en suis pas le validateur),
--     `review_not_pending` (elle n'attend pas de validation).
--   · `p_task` NULL : rend `false` sans rien lire ni écrire. L'écran sait ainsi
--     que la fonction existe, et garde « Voir la fiche » tant qu'elle manque.
--
-- Ordre : indifférent par rapport au front. Idempotente.

CREATE OR REPLACE FUNCTION public.decide_team_task_review(p_task uuid, p_accept boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_task record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_task IS NULL THEN
    RETURN false;
  END IF;
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;

  -- Verrou : deux décisions simultanées ne passent pas toutes les deux.
  SELECT t.org_id, t.project_id, t.validator_id, t.status, t.completed
    INTO v_task
    FROM public.team_tasks t
   WHERE t.id = p_task AND t.deleted_at IS NULL
   FOR UPDATE;

  -- `is_org_member` : ni ancien membre, ni suspendu, ni accès expiré.
  IF NOT FOUND
     OR NOT public.is_org_member(v_task.org_id)
     OR NOT public.can_access_team_project(v_task.project_id) THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_task.validator_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_task.status <> 'review' OR v_task.completed THEN
    RAISE EXCEPTION 'review_not_pending' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.team_tasks
     SET status = CASE WHEN p_accept THEN 'done' ELSE 'in_progress' END
   WHERE id = p_task;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.decide_team_task_review(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_team_task_review(uuid, boolean) TO authenticated;
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p282.invalid' FROM unnest(ARRAY[A,V,W,M,S,L,H,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p282.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P282','P282J',A),(O2,'P282B','P282K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,V,'member',A),(O,W,'member',A),(O,M,'member',A),
    (O,S,'member',A),(O,L,'member',A),(O,H,'member',A),(O2,X,'admin',NULL)
    ON CONFLICT DO NOTHING;
  INSERT INTO public.org_member_permissions(org_id,user_id,can_edit_any_task)
    SELECT O, u, false FROM unnest(ARRAY[V,W,M,S,L,H]) u
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_edit_any_task = false;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by,owner_id) VALUES
    (P1,O,'P1',NULL,A,A),(P2,O,'P2',EQ,A,A);
  INSERT INTO public.team_project_members(project_id,org_id,user_id,role) VALUES
    (P1,O,V,'viewer'),(P1,O,M,'viewer')
    ON CONFLICT (project_id,user_id) DO UPDATE SET role = EXCLUDED.role;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,validator_id,priority,deadline)
    SELECT t, O, p, 'Tache', A, ARRAY[W], val, 3, DATE '2027-01-15'
      FROM (VALUES (T1,P1,V),(T2,P1,V),(T3,P1,V),(T4,P1,V),(T5,P1,S),(T6,P1,L),(T7,P2,H),(T8,P1,V)) x(t,p,val);
  -- T3 reste à faire ; T4 part à la corbeille.
  UPDATE public.team_tasks SET status = 'review' WHERE id IN (T1,T2,T4,T5,T6,T7,T8);
  PERFORM public.trash_team_task(T4);
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = L;
  DELETE FROM public.org_notifications WHERE org_id = O;
  DELETE FROM public.team_task_activity WHERE org_id = O;

  -- 01 · le refus d'origine existe bien : V ne passe pas par la table
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  BEGIN
    UPDATE public.team_tasks SET status = 'done' WHERE id = T1;
    GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN n := 0;
  END;
  IF n = 0 THEN res := res || 'ok 01 le validateur n ecrit pas la table'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 01 la table accepte deja'::text; END IF;

  -- 02 · chaque refus, avec SA raison ; aucune tâche ne bouge
  EXECUTE 'RESET ROLE';
  SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) INTO v_before FROM public.team_tasks t WHERE t.org_id = O;
  FOR r IN SELECT * FROM (VALUES
    ('autre membre',        M, T1, 'forbidden'),
    ('assigne',             W, T1, 'forbidden'),
    ('admin non validateur',A, T1, 'forbidden'),
    ('autre organisation',  X, T1, 'not_found'),
    ('validateur suspendu', S, T5, 'not_found'),
    ('ancien membre',       L, T6, 'not_found'),
    ('projet invisible',    H, T7, 'not_found'),
    ('tache supprimee',     V, T4, 'not_found'),
    ('sans validation',     V, T3, 'review_not_pending')
  ) c(cas, qui, tache, attendu) LOOP
    v_err := 'accepte';
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', r.qui::text, true);
    BEGIN
      PERFORM public.decide_team_task_review(r.tache, true);
    EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
    END;
    EXECUTE 'RESET ROLE';
    IF v_err = r.attendu THEN res := res || ('ok 02 refuse : ' || r.cas);
    ELSE ko := ko+1; res := res || format('ECHEC 02 %s : %s', r.cas, v_err); END IF;
  END LOOP;
  SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) INTO v_after FROM public.team_tasks t WHERE t.org_id = O;
  IF v_after = v_before THEN res := res || 'ok 02b aucun refus n a ecrit'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 02b'::text; END IF;

  -- 03 · V valide : terminée, datée, et RIEN d'autre n'a changé
  SELECT to_jsonb(t) INTO v_before FROM public.team_tasks t WHERE t.id = T1;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  PERFORM public.decide_team_task_review(T1, true);
  EXECUTE 'RESET ROLE';
  SELECT to_jsonb(t) INTO v_after FROM public.team_tasks t WHERE t.id = T1;
  IF v_after->>'status' = 'done' AND (v_after->>'completed')::boolean AND v_after->>'completed_at' IS NOT NULL
     AND v_after - ARRAY['status','completed','completed_at','updated_at']
       = v_before - ARRAY['status','completed','completed_at','updated_at']
  THEN res := res || 'ok 03 validee, seuls statut et completion ecrits'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || (v_after->>'status')); END IF;

  -- 04 · V renvoie : en cours, non terminée, RIEN d'autre
  SELECT to_jsonb(t) INTO v_before FROM public.team_tasks t WHERE t.id = T2;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.decide_team_task_review(T2, false);
  EXECUTE 'RESET ROLE';
  SELECT to_jsonb(t) INTO v_after FROM public.team_tasks t WHERE t.id = T2;
  IF v_after->>'status' = 'in_progress' AND NOT (v_after->>'completed')::boolean
     AND v_after - ARRAY['status','completed','completed_at','updated_at']
       = v_before - ARRAY['status','completed','completed_at','updated_at']
  THEN res := res || 'ok 04 renvoyee en cours'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || (v_after->>'status')); END IF;

  -- 05 · historique : une ligne de statut par geste, au nom de V
  SELECT count(*) INTO n FROM public.team_task_activity
   WHERE task_id IN (T1,T2) AND field = 'status' AND actor_id = V AND old_value = 'review'
     AND new_value = CASE WHEN task_id = T1 THEN 'done' ELSE 'in_progress' END;
  IF n = 2 AND (SELECT count(*) FROM public.team_task_activity WHERE org_id = O) = 2
  THEN res := res || 'ok 05 historique au nom du validateur'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || n); END IF;

  -- 06 · notifications : créateur et assigné, de la part de V, jamais V
  SELECT count(*) INTO n FROM public.org_notifications
   WHERE task_id IN (T1,T2) AND kind = 'status_changed' AND actor_id = V AND user_id IN (A,W);
  IF n = 4 AND NOT EXISTS (SELECT 1 FROM public.org_notifications WHERE org_id = O AND user_id = V)
  THEN res := res || 'ok 06 notifications ordinaires'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 06 ' || n); END IF;

  -- 07 · une décision déjà prise ne se reprend pas
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_err := 'accepte';
  BEGIN
    PERFORM public.decide_team_task_review(T1, false);
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF v_err = 'review_not_pending' THEN res := res || 'ok 07 deja validee : refusee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 07 ' || v_err); END IF;

  -- 08 · le validateur ne change rien d'autre, tâche encore en validation
  FOREACH v_sql IN ARRAY ARRAY[
    'name = ''Autre''', 'deadline = ''2028-01-01''',
    format('assignee_ids = ARRAY[%L]::uuid[]', V), format('project_id = %L', P2)] LOOP
    BEGIN
      EXECUTE format('UPDATE public.team_tasks SET %s WHERE id = %L', v_sql, T8);
      GET DIAGNOSTICS n = ROW_COUNT;
    EXCEPTION WHEN OTHERS THEN n := 0;
    END;
    IF n = 0 THEN res := res || ('ok 08 refuse : ' || split_part(v_sql, ' ', 1));
    ELSE ko := ko+1; res := res || ('ECHEC 08 accepte : ' || split_part(v_sql, ' ', 1)); END IF;
  END LOOP;

  -- 09 · sonde de l'écran : `false`, aucune écriture ; décision absente refusée
  v_err := 'accepte';
  BEGIN
    PERFORM public.decide_team_task_review(T8, NULL);
  EXCEPTION WHEN OTHERS THEN v_err := SQLERRM;
  END;
  IF public.decide_team_task_review(NULL, NULL) IS FALSE AND v_err = 'invalid_input'
     AND EXISTS (SELECT 1 FROM public.team_tasks WHERE id = T8 AND status = 'review')
  THEN res := res || 'ok 09 sonde sans effet'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 09 ' || v_err); END IF;

  -- 10 · anon n'a rien ; authenticated appelle
  EXECUTE 'RESET ROLE';
  IF NOT has_function_privilege('anon', 'public.decide_team_task_review(uuid,boolean)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.decide_team_task_review(uuid,boolean)', 'EXECUTE')
  THEN res := res || 'ok 10 anon ferme'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 10'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
