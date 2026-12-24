-- Preuve de la mig. 291 (organisation figée, destinataires actifs), acteur par acteur.
--
-- Même forme que `286.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A admin de O et de O2 · M pilote de P1 · S membre suspendu · E membre à l'accès expiré · D compte hors de O.
--
-- Chaque cas s'exécute sous l'identité de l'acteur (NULL : hors session) et
-- annonce son issue : un nombre de lignes, ou le début du refus. Il est annulé
-- aussitôt, sauf « garder ». Un cas sans libellé prépare le suivant.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0291';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0291';
  S   constant uuid := '00000000-0000-0000-0000-0000000c0291';
  E   constant uuid := '00000000-0000-0000-0000-0000000d0291';
  D   constant uuid := '00000000-0000-0000-0000-0000000e0291';
  O   constant uuid := '10000000-0000-0000-0000-000000001291';
  O2  constant uuid := '10000000-0000-0000-0000-000000002291';
  P1  constant uuid := '10000000-0000-0000-0000-000000003291';
  T1  constant uuid := '10000000-0000-0000-0000-000000004291';
  K1  constant uuid := '10000000-0000-0000-0000-000000005291';
  L1  constant uuid := '10000000-0000-0000-0000-000000006291';
  C1  constant uuid := '10000000-0000-0000-0000-000000007291';
  R1  constant uuid := '10000000-0000-0000-0000-000000008291';
  r   record;
  v_got text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 291 · Une donnée d'équipe ne change pas d'organisation, une
--       notification ne va qu'à un membre actif
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/291.proof.sql`.
--
--   · `org_id` est figé après création sur les tables d'équipe modifiables par
--     le client. `team_tasks`, `org_teams` et `team_automations` l'étaient déjà.
--   · Tout insert dans `org_notifications` passe par
--     `drop_muted_org_notification` : la règle du destinataire s'y écrit une
--     fois, pour les triggers comme pour les tâches planifiées. Seul
--     `org_removed` s'adresse à quelqu'un qui est parti.
--
-- Ordre : libre, aucun changement de front. Idempotente.



CREATE OR REPLACE FUNCTION public.prevent_org_id_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.org_id IS DISTINCT FROM OLD.org_id THEN
    RAISE EXCEPTION 'org_id is immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.prevent_org_id_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_projects_org_immutable ON public.team_projects;
CREATE TRIGGER trg_team_projects_org_immutable BEFORE UPDATE OF org_id ON public.team_projects
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_project_members_org_immutable ON public.team_project_members;
CREATE TRIGGER trg_team_project_members_org_immutable BEFORE UPDATE OF org_id ON public.team_project_members
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_project_statuses_org_immutable ON public.team_project_statuses;
CREATE TRIGGER trg_team_project_statuses_org_immutable BEFORE UPDATE OF org_id ON public.team_project_statuses
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_okrs_org_immutable ON public.team_okrs;
CREATE TRIGGER trg_team_okrs_org_immutable BEFORE UPDATE OF org_id ON public.team_okrs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_key_results_org_immutable ON public.team_key_results;
CREATE TRIGGER trg_team_key_results_org_immutable BEFORE UPDATE OF org_id ON public.team_key_results
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_categories_org_immutable ON public.team_categories;
CREATE TRIGGER trg_team_categories_org_immutable BEFORE UPDATE OF org_id ON public.team_categories
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_labels_org_immutable ON public.team_labels;
CREATE TRIGGER trg_team_labels_org_immutable BEFORE UPDATE OF org_id ON public.team_labels
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();
DROP TRIGGER IF EXISTS trg_team_lists_org_immutable ON public.team_lists;
CREATE TRIGGER trg_team_lists_org_immutable BEFORE UPDATE OF org_id ON public.team_lists
  FOR EACH ROW EXECUTE FUNCTION public.prevent_org_id_change();

CREATE OR REPLACE FUNCTION public.drop_muted_org_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.kind = 'org_removed' THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members m
     WHERE m.org_id = NEW.org_id AND m.user_id = NEW.user_id
       AND m.suspended_at IS NULL
       AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
  ) THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.org_notification_settings s
     WHERE s.org_id = NEW.org_id AND s.user_id = NEW.user_id
       AND NEW.kind = ANY (s.muted_kinds)
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$function$;
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p291.invalid' FROM unnest(ARRAY[A,M,S,E,D]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p291.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P291','P291J',A);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES (O,A,'admin',NULL)
    ON CONFLICT (org_id,user_id) DO UPDATE SET role='admin';
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O2,'P291B','P291K',A);
  INSERT INTO public.organization_members(org_id,user_id,role) VALUES (O2,A,'admin'),(O,M,'member'),(O,S,'member'),(O,E,'member');
  UPDATE public.organization_members SET suspended_at=now() WHERE org_id=O AND user_id=S;
  UPDATE public.organization_members SET access_expires_at=now()-interval '1 day' WHERE org_id=O AND user_id=E;
  INSERT INTO public.team_projects(id,org_id,name,created_by) VALUES (P1,O,'P1',A);
  INSERT INTO public.team_project_members(project_id,org_id,user_id,role) VALUES (P1,O,M,'lead');
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by) VALUES (T1,O,P1,'T1',A);
  INSERT INTO public.team_okrs(id,org_id,title,created_by,start_date,end_date) VALUES (K1,O,'K1',D,current_date,current_date+3);
  INSERT INTO public.team_key_results(id,okr_id,org_id,title,target_value,assignee_id) VALUES (R1,K1,O,'R1',10,M);
  INSERT INTO public.team_labels(id,org_id,name,created_by) VALUES (L1,O,'L1',A);
  INSERT INTO public.team_lists(id,org_id,name,created_by) VALUES (C1,O,'C1',A);
  DELETE FROM public.org_notifications WHERE org_id=O;

  FOR r IN SELECT * FROM (VALUES
    (1, 'projet : le pilote le renomme', M, $q$UPDATE public.team_projects SET name='P1b' WHERE id=%8$L::uuid$q$, '1', false),
    (2, 'projet : reecriture avec la meme organisation', M, $q$UPDATE public.team_projects SET org_id=%6$L::uuid, name='P1c' WHERE id=%8$L::uuid$q$, '1', false),
    (3, 'projet : le pilote l envoie ailleurs', M, $q$UPDATE public.team_projects SET org_id=%7$L::uuid WHERE id=%8$L::uuid$q$, 'org_id is immutable', false),
    (4, 'objectif : admin des deux', A, $q$UPDATE public.team_okrs SET org_id=%7$L::uuid WHERE id=%10$L::uuid$q$, 'org_id is immutable', false),
    (5, 'etiquette : admin des deux', A, $q$UPDATE public.team_labels SET org_id=%7$L::uuid WHERE id=%11$L::uuid$q$, 'org_id is immutable', false),
    (6, 'liste : admin des deux', A, $q$UPDATE public.team_lists SET org_id=%7$L::uuid WHERE id=%12$L::uuid$q$, 'org_id is immutable', false),
    (7, 'mention : un membre et trois absents', A, $q$INSERT INTO public.team_task_comments(task_id,author_id,body,mentions) VALUES (%9$L::uuid,%1$L::uuid,'x',ARRAY[%2$L::uuid,%3$L::uuid,%4$L::uuid,%5$L::uuid]::uuid[])$q$, '1', true),
    (8, 'mention : seul le membre actif est prevenu', NULL::uuid, $q$SELECT 1 FROM public.org_notifications WHERE org_id=%6$L::uuid AND kind='mention'$q$, '1', false),
    (9, 'mention : c est bien lui', M, $q$SELECT 1 FROM public.org_notifications WHERE kind='mention'$q$, '1', false),
    (10, 'echeance : la tache planifiee passe', NULL::uuid, $q$SELECT public.notify_kr_due()$q$, '1', true),
    (11, 'echeance : le createur parti n est pas prevenu', NULL::uuid, $q$SELECT 1 FROM public.org_notifications WHERE org_id=%6$L::uuid AND kind='kr_due' AND user_id=%5$L::uuid$q$, '0', false),
    (12, 'echeance : le responsable l est', NULL::uuid, $q$SELECT 1 FROM public.org_notifications WHERE org_id=%6$L::uuid AND kind='kr_due' AND user_id=%2$L::uuid$q$, '1', false),
    (13, 'retrait : la personne retiree est prevenue', A, $q$SELECT public.remove_member(%6$L::uuid,%2$L::uuid)$q$, '1', true),
    (14, 'retrait : elle le lit', M, $q$SELECT 1 FROM public.org_notifications WHERE kind='org_removed'$q$, '1', false),
    (15, NULL, A, $q$INSERT INTO public.org_notification_settings(org_id,user_id,muted_kinds) VALUES (%6$L::uuid,%1$L::uuid,ARRAY['mention'])$q$, '1', true),
    (16, NULL, NULL::uuid, $q$INSERT INTO public.org_notifications(org_id,user_id,kind) VALUES (%6$L::uuid,%1$L::uuid,'mention')$q$, '0', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, M, S, E, D, O, O2, P1, T1, K1, L1, C1, R1);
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
