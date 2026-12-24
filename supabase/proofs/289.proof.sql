-- Preuve de la mig. 289 (un membre suspendu ou expiré n'a plus de droit), acteur par acteur.
--
-- Même forme que `286.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A admin · G responsable de M · M membre · S responsable de W, suspendu · E responsable de Q, accès expiré · H membre hors équipe.
--
-- Chaque cas s'exécute sous l'identité de l'acteur (NULL : hors session) et
-- annonce son issue : un nombre de lignes, ou le début du refus. Il est annulé
-- aussitôt, sauf « garder ». Un cas sans libellé prépare le suivant.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0289';
  G   constant uuid := '00000000-0000-0000-0000-0000000b0289';
  M   constant uuid := '00000000-0000-0000-0000-0000000c0289';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0289';
  W   constant uuid := '00000000-0000-0000-0000-0000000e0289';
  E   constant uuid := '00000000-0000-0000-0000-0000000f0289';
  Q   constant uuid := '00000000-0000-0000-0000-000000010289';
  H   constant uuid := '00000000-0000-0000-0000-000000020289';
  O   constant uuid := '10000000-0000-0000-0000-000000001289';
  EQ  constant uuid := '10000000-0000-0000-0000-000000002289';
  P1  constant uuid := '10000000-0000-0000-0000-000000003289';
  P2  constant uuid := '10000000-0000-0000-0000-000000004289';
  P3  constant uuid := '10000000-0000-0000-0000-000000005289';
  K1  constant uuid := '10000000-0000-0000-0000-000000006289';
  K2  constant uuid := '10000000-0000-0000-0000-000000007289';
  R1  constant uuid := '10000000-0000-0000-0000-000000008289';
  r   record;
  v_got text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 289 · Un membre suspendu ou expiré n'a plus aucun droit d'organisation
-- ═══════════════════════════════════════════════════════════════════
--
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
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p289.invalid' FROM unnest(ARRAY[A,G,M,S,W,E,Q,H]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p289.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P289','P289J',A);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES (O,A,'admin',NULL)
    ON CONFLICT (org_id,user_id) DO UPDATE SET role='admin';
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES (O,G,'member',A),(O,S,'member',A),(O,E,'member',A),(O,H,'member',A);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES (O,M,'member',G),(O,W,'member',S),(O,Q,'member',E);
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,S),(EQ,O,G);
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.org_member_permissions(org_id,user_id,can_create_task,can_create_okr) SELECT O,u,true,true FROM unnest(ARRAY[G,S,H]) u
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_create_task=true, can_create_okr=true;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by) VALUES (P1,O,'P1',NULL,A),(P2,O,'P2',EQ,A),(P3,O,'P3',EQ,H);
  INSERT INTO public.team_okrs(id,org_id,title,created_by,start_date,end_date) VALUES (K1,O,'K1',A,current_date,current_date+30),(K2,O,'K2',H,current_date,current_date+30);
  INSERT INTO public.team_okr_teams(okr_id,org_id,team_id) VALUES (K1,O,EQ),(K2,O,EQ);
  INSERT INTO public.team_key_results(id,okr_id,org_id,title,target_value) VALUES (R1,K1,O,'R1',10);
  INSERT INTO public.events(user_id,title,start_time,end_time) SELECT u,'RDV',now(),now()+interval '1 hour' FROM unnest(ARRAY[M,W,Q]) u;
  UPDATE public.organization_members SET suspended_at=now() WHERE org_id=O AND user_id=S;
  UPDATE public.organization_members SET access_expires_at=now()-interval '1 day' WHERE org_id=O AND user_id=E;

  FOR r IN SELECT * FROM (VALUES
    (1, 'agenda : le responsable actif lit son membre', G, $q$SELECT 1 FROM public.events$q$, '1', false),
    (2, 'agenda : le responsable suspendu, rien', S, $q$SELECT 1 FROM public.events$q$, '0', false),
    (3, 'agenda : le responsable expire, rien', E, $q$SELECT 1 FROM public.events$q$, '0', false),
    (4, 'agenda : ecrire chez son membre, suspendu', S, $q$INSERT INTO public.events(user_id,title,start_time,end_time) VALUES (%5$L::uuid,'x',now(),now()+interval '1 hour')$q$, '42501', false),
    (5, 'profils : l admin voit tout le monde, suspendus compris', A, $q$SELECT 1 FROM public.profiles$q$, '8', false),
    (6, 'profils : le suspendu ne voit que le sien', S, $q$SELECT 1 FROM public.profiles$q$, '1', false),
    (7, 'hierarchie : le responsable actif deplace son membre', G, $q$SELECT public.set_member_manager(%9$L::uuid,%3$L::uuid,%2$L::uuid)$q$, '1', false),
    (8, 'hierarchie : le suspendu ne deplace personne', S, $q$SELECT public.set_member_manager(%9$L::uuid,%5$L::uuid,%4$L::uuid)$q$, 'You can only move members below you', false),
    (9, 'hierarchie : reponses du suspendu', S, $q$SELECT 1 WHERE public.i_have_subordinates(%9$L::uuid) OR public.is_org_manager(%9$L::uuid) OR public.is_above(%9$L::uuid,%5$L::uuid)$q$, '0', false),
    (10, 'hierarchie : reponses de l actif', G, $q$SELECT 1 WHERE public.i_have_subordinates(%9$L::uuid) AND public.is_org_manager(%9$L::uuid) AND public.is_above(%9$L::uuid,%3$L::uuid)$q$, '1', false),
    (11, 'objectif : l equipe le lit', G, $q$SELECT 1 FROM public.team_okrs WHERE id=%14$L::uuid$q$, '1', false),
    (12, 'objectif : le suspendu de l equipe, non', S, $q$SELECT 1 FROM public.team_okrs$q$, '0', false),
    (13, 'objectif : le suspendu ne modifie pas le resultat', S, $q$UPDATE public.team_key_results SET current_value=9 WHERE id=%16$L::uuid$q$, '0', false),
    (14, 'resultat cle : objectif visible', G, $q$INSERT INTO public.team_key_results(okr_id,org_id,title,target_value) VALUES (%14$L::uuid,%9$L::uuid,'x',5)$q$, '1', false),
    (15, 'resultat cle : objectif cache', H, $q$INSERT INTO public.team_key_results(okr_id,org_id,title,target_value) VALUES (%14$L::uuid,%9$L::uuid,'x',5)$q$, '42501', false),
    (16, 'resultat cle : objectif cree pour une autre equipe', H, $q$INSERT INTO public.team_key_results(okr_id,org_id,title,target_value) VALUES (%15$L::uuid,%9$L::uuid,'x',5)$q$, '1', false),
    (17, 'tache : projet ouvert', H, $q$INSERT INTO public.team_tasks(org_id,project_id,name,created_by) VALUES (%9$L::uuid,%11$L::uuid,'x',%8$L::uuid)$q$, '1', false),
    (18, 'tache : projet cache', H, $q$INSERT INTO public.team_tasks(org_id,project_id,name,created_by) VALUES (%9$L::uuid,%12$L::uuid,'x',%8$L::uuid)$q$, '42501', false),
    (19, 'tache : projet cree pour une autre equipe', H, $q$INSERT INTO public.team_tasks(org_id,project_id,name,created_by) VALUES (%9$L::uuid,%13$L::uuid,'x',%8$L::uuid)$q$, '1', false),
    (20, 'cycle : muet sur un projet cache', H, $q$SELECT 1 WHERE public.team_project_dependency_would_cycle(%12$L::uuid,%12$L::uuid)$q$, '0', false),
    (21, 'cycle : repond sur un projet visible', G, $q$SELECT 1 WHERE public.team_project_dependency_would_cycle(%12$L::uuid,%12$L::uuid)$q$, '1', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, G, M, S, W, E, Q, H, O, EQ, P1, P2, P3, K1, K2, R1);
      GET DIAGNOSTICS n = ROW_COUNT;
      v_got := n::text;
      IF NOT r.garder THEN RAISE EXCEPTION 'ANNULE'; END IF;
    EXCEPTION
      WHEN insufficient_privilege THEN v_got := CASE WHEN SQLERRM LIKE '%row-level security%' THEN '42501' ELSE SQLERRM END;
      WHEN OTHERS THEN IF SQLERRM <> 'ANNULE' THEN v_got := SQLERRM; END IF;
    END;
    EXECUTE 'RESET ROLE';
    IF v_got = r.attendu OR (r.attendu !~ '^\d+$' AND starts_with(v_got, r.attendu)) THEN
      IF r.cas IS NOT NULL THEN res := res || format('ok %s %s', lpad(r.rang::text, 2, '0'), r.cas); END IF;
    ELSE
      ko := ko + 1;
      res := res || format('ECHEC %s %s : %s', lpad(r.rang::text, 2, '0'), COALESCE(r.cas, 'preparation'), v_got);
    END IF;
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
