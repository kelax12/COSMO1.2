-- Preuve de la mig. 307 (automatisations et alertes de projet : même règle d'accès qu'ailleurs).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0307';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0307';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0307';
  E   constant uuid := '00000000-0000-0000-0000-0000000e0307';
  F   constant uuid := '00000000-0000-0000-0000-0000000f0307';
  t   public.team_tasks;
  n   int;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (A, 'a307@p307.invalid'), (B, 'b307@p307.invalid'), (C, 'c307@p307.invalid');
  EXECUTE $mig$
CREATE OR REPLACE FUNCTION public.run_team_task_automations() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT a.action_kind, a.action_value
      FROM public.team_automations a
     WHERE a.org_id = NEW.org_id
       AND a.enabled
       AND (a.project_id IS NULL OR a.project_id = NEW.project_id)
       AND (
         (TG_OP = 'INSERT' AND a.trigger_kind = 'task_created')
         OR (TG_OP = 'UPDATE' AND a.trigger_kind = 'status_changed'
             AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status = a.trigger_value)
       )
       -- L'auteur de la règle doit être encore admin (règle d'organisation),
       -- ou encore membre actif (règle de projet : on ne rejoue pas ici
       -- `can_edit_team_project`, qui dépend de `auth.uid()`, pas de l'auteur).
       AND EXISTS (
         SELECT 1 FROM public.organization_members m
          WHERE m.org_id = a.org_id AND m.user_id = a.created_by
            AND m.suspended_at IS NULL
            AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
            AND (m.role = 'admin' OR a.project_id IS NOT NULL)
       )
     ORDER BY a.position, a.created_at
  LOOP
    IF r.action_kind = 'set_priority' THEN
      NEW.priority := r.action_value::smallint;
    ELSIF r.action_kind = 'set_status' THEN
      NEW.status := r.action_value;
    ELSIF r.action_kind = 'add_assignee' AND NOT (r.action_value::uuid = ANY (COALESCE(NEW.assignee_ids, '{}'))) THEN
      NEW.assignee_ids := COALESCE(NEW.assignee_ids, '{}') || r.action_value::uuid;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_team_task_automations() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  r record;
  v_to uuid;
  v_targets uuid[];
BEGIN
  FOR r IN
    SELECT a.name, a.action_value
      FROM public.team_automations a
     WHERE a.org_id = NEW.org_id
       AND a.enabled
       AND a.action_kind = 'notify_member'
       AND (a.project_id IS NULL OR a.project_id = NEW.project_id)
       AND (
         (TG_OP = 'INSERT' AND a.trigger_kind = 'task_created')
         OR (TG_OP = 'UPDATE' AND a.trigger_kind = 'status_changed'
             AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status = a.trigger_value)
       )
       AND EXISTS (
         SELECT 1 FROM public.organization_members m
          WHERE m.org_id = a.org_id AND m.user_id = a.created_by
            AND m.suspended_at IS NULL
            AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
            AND (m.role = 'admin' OR a.project_id IS NOT NULL)
       )
     ORDER BY a.position, a.created_at
  LOOP
    v_targets := CASE WHEN r.action_value = 'assignees'
                      THEN COALESCE(NEW.assignee_ids, '{}')
                      ELSE ARRAY[r.action_value::uuid] END;
    FOREACH v_to IN ARRAY v_targets LOOP
      CONTINUE WHEN v_to = auth.uid();
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM public.organization_members m
         WHERE m.org_id = NEW.org_id AND m.user_id = v_to AND m.suspended_at IS NULL
            AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
      );
      INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind, task_id, meta)
      VALUES (NEW.org_id, v_to, auth.uid(), 'automation', NEW.id, jsonb_build_object('rule', r.name));
    END LOOP;
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_project_at_risk() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF NEW.health IS NOT DISTINCT FROM OLD.health
     OR NEW.health NOT IN ('at_risk', 'off_track')
     OR NEW.is_template THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind, project_id, meta)
  SELECT DISTINCT NEW.org_id, r.uid, v_actor, 'project_at_risk', NEW.id,
         jsonb_build_object('name', left(NEW.name, 120), 'health', NEW.health,
                            'note', left(COALESCE(NEW.health_note, ''), 200))
    FROM (
      SELECT NEW.owner_id AS uid
      UNION SELECT pm.user_id FROM public.team_project_members pm
             WHERE pm.project_id = NEW.id AND pm.role = 'lead'
      UNION SELECT f.user_id FROM public.team_project_followers f
             WHERE f.project_id = NEW.id
    ) r
   WHERE r.uid IS NOT NULL
     AND r.uid IS DISTINCT FROM v_actor
     AND EXISTS (SELECT 1 FROM public.organization_members m
                  WHERE m.org_id = NEW.org_id AND m.user_id = r.uid AND m.suspended_at IS NULL
            AND (m.access_expires_at IS NULL OR m.access_expires_at > now()));
  RETURN NEW;
END;
$$;
$mig$;

  INSERT INTO public.organizations (id, name, join_code, owner_id) VALUES (E, 'P307', 'P307P307', A);
  INSERT INTO public.organization_members (org_id, user_id, role, access_expires_at)
  VALUES (E, A, 'admin', NULL), (E, B, 'member', now() + interval '1 day'), (E, C, 'member', now() - interval '1 day')
  ON CONFLICT (org_id, user_id) DO UPDATE SET access_expires_at = EXCLUDED.access_expires_at;
  INSERT INTO public.team_projects (id, org_id, name, created_by, owner_id) VALUES (F, E, 'P', A, C);
  INSERT INTO public.team_project_followers (org_id, project_id, user_id) VALUES (E, F, B);
  INSERT INTO public.team_automations (org_id, project_id, name, created_by, trigger_kind, action_kind, action_value)
  VALUES (E, F, 'par B', B, 'task_created', 'set_priority', '1'),
         (E, F, 'par C', C, 'task_created', 'set_status', 'done'),
         (E, F, 'avis B', A, 'task_created', 'notify_member', B::text),
         (E, F, 'avis C', A, 'task_created', 'notify_member', C::text);
  -- `team_automation_before_write` pose `created_by` à `auth.uid()` : l'auteur se fixe après l'insertion.
  UPDATE public.team_automations SET created_by = CASE name WHEN 'par B' THEN B WHEN 'par C' THEN C ELSE A END WHERE org_id = E;
  SELECT count(*) INTO n FROM public.team_automations
   WHERE org_id = E AND enabled AND created_by = CASE name WHEN 'par B' THEN B WHEN 'par C' THEN C ELSE A END;
  IF n = 4 THEN res := res || 'ok 00 quatre regles, chacune son auteur'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 00 ' || COALESCE((n)::text, 'null')); END IF;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true);
  INSERT INTO public.team_tasks (org_id, project_id, name, created_by, priority) VALUES (E, F, 'T', A, 4) RETURNING * INTO t;
  IF t.priority = 1 THEN res := res || 'ok 01 regle d un membre actif'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || COALESCE((t.priority)::text, 'null')); END IF;
  IF t.status IS DISTINCT FROM 'done' THEN res := res || 'ok 02 regle d un acces echu'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || COALESCE((t.status)::text, 'null')); END IF;
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = E AND kind = 'automation' AND user_id = B;
  IF n = 1 THEN res := res || 'ok 03 avis au membre actif'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || COALESCE((n)::text, 'null')); END IF;
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = E AND kind = 'automation' AND user_id = C;
  IF n = 0 THEN res := res || 'ok 04 pas d avis apres echeance'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || COALESCE((n)::text, 'null')); END IF;
  UPDATE public.team_projects SET health = 'at_risk' WHERE id = F;
  SELECT count(*) FILTER (WHERE user_id = B) * 10 + count(*) FILTER (WHERE user_id = C) INTO n
    FROM public.org_notifications WHERE org_id = E AND kind = 'project_at_risk';
  IF n = 10 THEN res := res || 'ok 05 projet a risque'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || COALESCE((n)::text, 'null')); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
