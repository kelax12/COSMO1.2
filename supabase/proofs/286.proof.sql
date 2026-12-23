-- Preuve de la mig. 286 (dépendances entre projets), acteur par acteur.
--
-- Même forme que `275.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
--
-- Acteurs de O : A admin · M membre sans `task.editAny`, assigné à T1 et T5 ·
--   V lecteur de P1 · X admin d'une AUTRE organisation · anon.
-- P1 et P3 ouverts ; P2 réservé à l'équipe EQ (vide) : M ne le voit pas.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0286';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0286';
  V   constant uuid := '00000000-0000-0000-0000-0000000c0286';
  X   constant uuid := '00000000-0000-0000-0000-0000000d0286';
  O   constant uuid := '10000000-0000-0000-0000-000000000286';
  O2  constant uuid := '10000000-0000-0000-0000-000000001286';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000286';
  P1  constant uuid := '30000000-0000-0000-0000-000000000286';
  P2  constant uuid := '30000000-0000-0000-0000-000000001286';
  P3  constant uuid := '30000000-0000-0000-0000-000000002286';
  PX  constant uuid := '30000000-0000-0000-0000-000000003286';
  T1  constant uuid := '40000000-0000-0000-0000-000000000286';
  T2  constant uuid := '40000000-0000-0000-0000-000000001286';
  T3  constant uuid := '40000000-0000-0000-0000-000000002286';
  T4  constant uuid := '40000000-0000-0000-0000-000000003286';
  T5  constant uuid := '40000000-0000-0000-0000-000000004286';
  TX  constant uuid := '40000000-0000-0000-0000-000000005286';
  r   record;
  v_err text;
  n   int;
BEGIN
  EXECUTE $mig$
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

$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p286.invalid' FROM unnest(ARRAY[A,M,V,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p286.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P286','P286J',A),(O2,'P286B','P286K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,M,'member',A),(O,V,'member',A),(O2,X,'admin',NULL)
    ON CONFLICT DO NOTHING;
  INSERT INTO public.org_member_permissions(org_id,user_id,can_edit_any_task)
    SELECT O, u, false FROM unnest(ARRAY[M,V]) u
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_edit_any_task = false;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by,owner_id) VALUES
    (P1,O,'P1',NULL,A,A),(P2,O,'P2',EQ,A,A),(P3,O,'P3',NULL,A,A),(PX,O2,'PX',NULL,X,X);
  INSERT INTO public.team_project_members(project_id,org_id,user_id,role) VALUES (P1,O,V,'viewer')
    ON CONFLICT (project_id,user_id) DO UPDATE SET role = EXCLUDED.role;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,priority,deadline)
    SELECT t, O, p, 'Tache', A, w, 3, DATE '2027-01-15'
      FROM (VALUES (T1,P1,ARRAY[M]),(T2,P3,ARRAY[A]),(T3,P2,ARRAY[A]),(T4,P3,ARRAY[A]),(T5,P1,ARRAY[M])) x(t,p,w);
  PERFORM set_config('request.jwt.claim.sub', X::text, true);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,priority,deadline)
    VALUES (TX,O2,PX,'Tache',X,ARRAY[X],3,DATE '2027-01-15');

  -- Chaîne posée par l'admin, qui passe par la tâche cachée T3 : T2 → T3 → T5.
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.team_task_dependencies(task_id,depends_on_id,org_id) VALUES (T2,T3,O),(T3,T5,O);
  EXECUTE 'RESET ROLE';

  -- 01 · poser un lien : qui, vers quoi, avec quelle issue
  FOR r IN SELECT * FROM (VALUES
    (1, 'entre deux projets, assigne',  M, T1, T4, 'accepte'),
    (2, 'tache que je ne modifie pas',  M, T4, T5, '42501'),
    (3, 'lecteur du projet',            V, T5, T4, '42501'),
    (4, 'bloquante invisible',          M, T1, T3, 'dependency_task_missing'),
    (5, 'autre organisation',           A, T1, TX, 'dependency_task_missing'),
    (6, 'cycle par une tache cachee',   M, T5, T2, 'dependency_cycle')
  ) c(rang, cas, qui, tache, bloquante, attendu) ORDER BY rang LOOP
    v_err := 'accepte';
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', r.qui::text, true);
    BEGIN
      INSERT INTO public.team_task_dependencies(task_id,depends_on_id,org_id) VALUES (r.tache,r.bloquante,O);
    EXCEPTION WHEN insufficient_privilege THEN v_err := '42501'; WHEN OTHERS THEN v_err := SQLERRM;
    END;
    EXECUTE 'RESET ROLE';
    IF v_err = r.attendu THEN res := res || ('ok 01 ' || r.cas);
    ELSE ko := ko+1; res := res || format('ECHEC 01 %s : %s', r.cas, v_err); END IF;
  END LOOP;

  -- 02 · lecture : l'admin voit tout, M aucun lien qui cite T3
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  SELECT count(*) INTO n FROM public.get_my_team_task_dependencies(O);
  IF n = 3 THEN res := res || 'ok 02 admin lit les trois'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 admin ' || n); END IF;
  PERFORM set_config('request.jwt.claim.sub', M::text, true);
  SELECT count(*) INTO n FROM public.get_my_team_task_dependencies(O);
  IF n = 1 AND NOT EXISTS (SELECT 1 FROM public.team_task_dependencies WHERE T3 IN (task_id, depends_on_id))
  THEN res := res || 'ok 02 M ne lit pas la tache cachee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 M ' || n); END IF;

  -- 03 · la fonction de cycle ne répond pas sur une tâche invisible
  IF public.team_task_dependency_would_cycle(T5, T2) AND NOT public.team_task_dependency_would_cycle(T5, T3)
  THEN res := res || 'ok 03 muette sur l invisible'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 03'::text; END IF;

  -- 04 · retirer : le lecteur non, l'assigné oui
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  DELETE FROM public.team_task_dependencies WHERE task_id = T1;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN res := res || 'ok 04 lecteur ne retire pas'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 04 lecteur'::text; END IF;
  PERFORM set_config('request.jwt.claim.sub', M::text, true);
  DELETE FROM public.team_task_dependencies WHERE task_id = T1;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 1 THEN res := res || 'ok 04 assigne retire'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 assigne ' || n); END IF;
  EXECUTE 'RESET ROLE';

  IF NOT has_function_privilege('anon', 'public.team_task_dependency_would_cycle(uuid,uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.get_my_team_task_dependencies(uuid)', 'EXECUTE')
  THEN res := res || 'ok 05 anon ferme'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 05'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
