-- Preuve de la mig. 276 (projet confié : notification `project_assigned`).
--
-- Même forme que `275.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée, à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, 01 échoue (aucune notification).
--
-- Acteurs de O : A admin · B, C membres · S membre suspendu.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0276';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0276';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0276';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0276';
  O   constant uuid := '10000000-0000-0000-0000-000000000276';
  P1  constant uuid := '30000000-0000-0000-0000-000000000276';
  P2  constant uuid := '30000000-0000-0000-0000-000000001276';
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 276 · Prévenir la personne à qui l'on confie un projet
-- ═══════════════════════════════════════════════════════════════════
--
-- Proposition : docs/propositions/2026-12-22-absences-et-relais.md (D5).
-- Preuve : `supabase/proofs/276.proof.sql`.
--
-- Une tâche confiée prévient déjà (mig. 095) ; un projet, non. Vaut pour tout
-- changement de responsable, absence ou pas. Le message ne cite JAMAIS l'absence.
--
-- Un trigger ne peut pas être DEFINER (checklist, règle 10) : il reste INVOKER
-- et appelle `notify_project_assigned`, qui relit le projet en base. 🔴 Cette
-- fonction est donc exécutable par `authenticated` : hors trigger, elle ne fait
-- rien (`pg_trigger_depth()`, règle W-3, comme la mig. 207).
-- Pas de `meta.name` : le nom se relit selon les droits du destinataire.
--
-- Ordre : après 275, JUSTE AVANT de déployer le client qui porte le libellé de
-- `project_assigned` : aucun déploiement ne passe tant qu'une migration de ce
-- dossier manque en production. Entre les deux, l'ancien écran affiche un texte
-- vague, sans panne. Idempotente.

ALTER TABLE public.org_notifications
  DROP CONSTRAINT IF EXISTS org_notifications_kind_check;
ALTER TABLE public.org_notifications
  ADD CONSTRAINT org_notifications_kind_check
  CHECK (kind IN (
    'task_assigned', 'mention', 'task_overdue', 'comment', 'org_removed',
    'status_changed', 'unblocked', 'project_at_risk', 'kr_due', 'event_scheduled',
    'project_archived', 'role_changed', 'automation', 'project_assigned'
  ));

CREATE OR REPLACE FUNCTION public.notify_project_assigned(p_project uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
BEGIN
  -- Hors trigger : rien. Pas d'erreur non plus (aucun oracle).
  IF pg_trigger_depth() = 0 THEN
    RETURN;
  END IF;
  INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind, project_id)
  SELECT p.org_id, p.owner_id, v_actor, 'project_assigned', p.id
    FROM public.team_projects p
    JOIN public.organization_members m ON m.org_id = p.org_id AND m.user_id = p.owner_id
   WHERE p.id = p_project
     AND NOT p.is_template
     AND p.archived_at IS NULL
     AND p.owner_id IS DISTINCT FROM v_actor
     AND public.my_project_edit_perm(p.org_id)
     AND m.suspended_at IS NULL
     AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
     AND NOT EXISTS (
       SELECT 1 FROM public.org_notifications n
        WHERE n.user_id = p.owner_id AND n.project_id = p.id
          AND n.kind = 'project_assigned' AND n.read_at IS NULL
     );
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_project_assigned(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_project_assigned(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.on_project_owner_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.owner_id IS NOT NULL AND NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    PERFORM public.notify_project_assigned(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.on_project_owner_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_project_assigned ON public.team_projects;
CREATE TRIGGER trg_notify_project_assigned
  AFTER UPDATE OF owner_id ON public.team_projects
  FOR EACH ROW EXECUTE FUNCTION public.on_project_owner_change();
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p276.invalid' FROM unnest(ARRAY[A,B,C,S]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p276.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P276','P276J',A);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,B,'member',A),(O,C,'member',A),(O,S,'member',A) ON CONFLICT DO NOTHING;
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  INSERT INTO public.team_projects(id,org_id,name,created_by,owner_id,is_template) VALUES
    (P1,O,'P1',A,B,false),(P2,O,'Modele',A,B,true);

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', A::text, true);

  UPDATE public.team_projects SET owner_id = C WHERE id = P1;
  UPDATE public.team_projects SET owner_id = C WHERE id = P2;
  UPDATE public.team_projects SET name = 'P1 bis' WHERE id = P1;
  -- Reprendre puis rendre : pas de doublon tant que la première n'est pas lue.
  UPDATE public.team_projects SET owner_id = B WHERE id = P1;
  UPDATE public.team_projects SET owner_id = C WHERE id = P1;
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = O AND kind = 'project_assigned' AND user_id = C;
  IF n = 1 AND EXISTS (SELECT 1 FROM public.org_notifications
      WHERE org_id = O AND user_id = C AND actor_id = A AND project_id = P1 AND kind = 'project_assigned'
        AND meta IS NULL)
  THEN res := res || 'ok 01 nouveau responsable prevenu une fois, sans modele, doublon ni nom'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 notifications=' || n); END IF;

  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET owner_id = A WHERE id = P1;
  UPDATE public.team_projects SET owner_id = S WHERE id = P1;
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = O AND kind = 'project_assigned' AND user_id IN (A, S);
  IF n = 0 THEN res := res || 'ok 02 ni soi-meme ni un suspendu'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || n); END IF;

  -- 03 · appel direct par l'administrateur, sans notification en attente :
  -- sans la garde `pg_trigger_depth()`, C serait prévenu.
  UPDATE public.team_projects SET owner_id = C WHERE id = P1;
  DELETE FROM public.org_notifications WHERE org_id = O;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  PERFORM public.notify_project_assigned(P1);
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = O;
  IF n = 0 THEN res := res || 'ok 03 appel direct : rien'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || n); END IF;

  IF NOT has_function_privilege('anon', 'public.notify_project_assigned(uuid)', 'EXECUTE')
  THEN res := res || 'ok 04 anon ferme'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 04'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
