-- Preuve de la mig. 310 (forme des fonctions des 306 à 308, comportement inchangé).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production. Écritures sous le rôle `authenticated` : ce sont les droits
-- d'exécution qui changent.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0310';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0310';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0310';
  E   constant uuid := '00000000-0000-0000-0000-0000000e0310';
  F   constant uuid := '00000000-0000-0000-0000-0000000f0310';
  t   uuid;
  n   int;
  v   text;
BEGIN
  INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    (A, 'a310@p310.invalid', '{"avatar_url":"https://lh3.googleusercontent.com/a/a"}'),
    (B, 'b310@p310.invalid', '{}'), (C, 'c310@p310.invalid', '{}');
  EXECUTE $mig$
-- Photo d'une demande d'ami : corps de la 308, `search_path` vide (tous les noms sont qualifiés).
CREATE OR REPLACE FUNCTION public.get_incoming_request_senders() RETURNS TABLE(request_id uuid, sender_id uuid, avatar_url text, display_name text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT
    fr.id,
    u.id,
    COALESCE(p.avatar_url,
      CASE WHEN public.is_allowed_avatar_url(u.raw_user_meta_data->>'avatar_url') THEN u.raw_user_meta_data->>'avatar_url' END,
      CASE WHEN public.is_allowed_avatar_url(u.raw_user_meta_data->>'picture') THEN u.raw_user_meta_data->>'picture' END),
    COALESCE(p.display_name, u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1))
  FROM public.friend_requests fr
  JOIN auth.users u ON u.id = fr.sender_id
  LEFT JOIN public.profiles p ON p.id = fr.sender_id
  WHERE fr.receiver_id = auth.uid()
    AND fr.status = 'pending';
END;
$$;

-- La fonction du trigger de la 306 suit la règle des fonctions de trigger (094b).
REVOKE ALL ON FUNCTION public.reset_task_recurrence_day() FROM PUBLIC, anon, authenticated;

-- Avis d'automatisation : écriture dans une fonction dédiée, appelée par un trigger INVOKER
-- (motif de la 276). Hors trigger elle ne fait rien, sans erreur.
CREATE OR REPLACE FUNCTION public.notify_task_automation_rules(p_task uuid, p_trigger text, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  t record;
  r record;
  v_to uuid;
BEGIN
  IF pg_trigger_depth() = 0 THEN
    RETURN;
  END IF;
  SELECT k.id, k.org_id, k.project_id, k.assignee_ids INTO t FROM public.team_tasks k WHERE k.id = p_task;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT a.name, a.action_value
      FROM public.team_automations a
     WHERE a.org_id = t.org_id
       AND a.enabled
       AND a.action_kind = 'notify_member'
       AND (a.project_id IS NULL OR a.project_id = t.project_id)
       AND a.trigger_kind = p_trigger
       AND (p_trigger = 'task_created' OR a.trigger_value = p_status)
       AND EXISTS (
         SELECT 1 FROM public.organization_members m
          WHERE m.org_id = a.org_id AND m.user_id = a.created_by
            AND m.suspended_at IS NULL
            AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
            AND (m.role = 'admin' OR a.project_id IS NOT NULL)
       )
     ORDER BY a.position, a.created_at
  LOOP
    FOREACH v_to IN ARRAY CASE WHEN r.action_value = 'assignees'
                               THEN COALESCE(t.assignee_ids, '{}')
                               ELSE ARRAY[r.action_value::uuid] END LOOP
      CONTINUE WHEN v_to = auth.uid();
      CONTINUE WHEN NOT EXISTS (
        SELECT 1 FROM public.organization_members m
         WHERE m.org_id = t.org_id AND m.user_id = v_to AND m.suspended_at IS NULL
           AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
      );
      INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind, task_id, meta)
      VALUES (t.org_id, v_to, auth.uid(), 'automation', t.id, jsonb_build_object('rule', r.name));
    END LOOP;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_task_automation_rules(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_task_automation_rules(uuid, text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_team_task_automations() RETURNS trigger
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path TO ''
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.notify_task_automation_rules(NEW.id, 'task_created', NULL);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public.notify_task_automation_rules(NEW.id, 'status_changed', NEW.status);
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_team_task_automations() FROM PUBLIC, anon, authenticated;

-- Projet à risque : même motif.
CREATE OR REPLACE FUNCTION public.notify_project_health(p_project uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF pg_trigger_depth() = 0 THEN
    RETURN;
  END IF;
  INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind, project_id, meta)
  SELECT DISTINCT p.org_id, r.uid, v_actor, 'project_at_risk', p.id,
         jsonb_build_object('name', left(p.name, 120), 'health', p.health,
                            'note', left(COALESCE(p.health_note, ''), 200))
    FROM public.team_projects p
   CROSS JOIN LATERAL (
      SELECT p.owner_id AS uid
      UNION SELECT pm.user_id FROM public.team_project_members pm
             WHERE pm.project_id = p.id AND pm.role = 'lead'
      UNION SELECT f.user_id FROM public.team_project_followers f
             WHERE f.project_id = p.id
    ) r
   WHERE p.id = p_project
     AND p.health IN ('at_risk', 'off_track')
     AND NOT p.is_template
     AND r.uid IS NOT NULL
     AND r.uid IS DISTINCT FROM v_actor
     AND EXISTS (SELECT 1 FROM public.organization_members m
                  WHERE m.org_id = p.org_id AND m.user_id = r.uid AND m.suspended_at IS NULL
                    AND (m.access_expires_at IS NULL OR m.access_expires_at > now()));
END;
$$;
REVOKE ALL ON FUNCTION public.notify_project_health(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_project_health(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.notify_project_at_risk() RETURNS trigger
    LANGUAGE plpgsql SECURITY INVOKER
    SET search_path TO ''
    AS $$
BEGIN
  IF NEW.health IS DISTINCT FROM OLD.health AND NEW.health IN ('at_risk', 'off_track') AND NOT NEW.is_template THEN
    PERFORM public.notify_project_health(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.notify_project_at_risk() FROM PUBLIC, anon, authenticated;
$mig$;

  INSERT INTO public.organizations (id, name, join_code, owner_id) VALUES (E, 'P310', 'P310P310', A);
  INSERT INTO public.organization_members (org_id, user_id, role, access_expires_at)
  VALUES (E, A, 'admin', NULL), (E, B, 'member', now() + interval '1 day'), (E, C, 'member', now() - interval '1 day')
  ON CONFLICT (org_id, user_id) DO UPDATE SET access_expires_at = EXCLUDED.access_expires_at;
  INSERT INTO public.team_projects (id, org_id, name, created_by, owner_id) VALUES (F, E, 'P', A, C);
  INSERT INTO public.team_project_followers (org_id, project_id, user_id) VALUES (E, F, B);
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true);
  INSERT INTO public.team_automations (org_id, project_id, name, created_by, trigger_kind, trigger_value, action_kind, action_value)
  VALUES (E, F, 'avis B', A, 'task_created', NULL, 'notify_member', B::text),
         (E, F, 'avis C', A, 'task_created', NULL, 'notify_member', C::text),
         (E, F, 'fini', A, 'status_changed', 'done', 'notify_member', B::text);

  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.team_tasks (org_id, project_id, name, created_by, priority) VALUES (E, F, 'T', A, 4) RETURNING id INTO t;
  EXECUTE 'RESET ROLE';
  SELECT count(*) FILTER (WHERE user_id = B) * 10 + count(*) FILTER (WHERE user_id = C) INTO n
    FROM public.org_notifications WHERE org_id = E AND kind = 'automation';
  IF n = 10 THEN res := res || 'ok 01 avis au membre actif seul'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || COALESCE((n)::text, 'null')); END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_tasks SET status = 'done' WHERE id = t;
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = E AND kind = 'automation' AND meta ->> 'rule' = 'fini';
  IF n = 1 THEN res := res || 'ok 02 avis au changement de statut'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || COALESCE((n)::text, 'null')); END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET health = 'at_risk' WHERE id = F;
  EXECUTE 'RESET ROLE';
  SELECT count(*) FILTER (WHERE user_id = B) * 10 + count(*) FILTER (WHERE user_id = C) INTO n
    FROM public.org_notifications WHERE org_id = E AND kind = 'project_at_risk';
  IF n = 10 THEN res := res || 'ok 03 projet a risque'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || COALESCE((n)::text, 'null')); END IF;
  -- Appel direct : aucun avis, aucune erreur.
  SELECT count(*) INTO n FROM public.org_notifications WHERE org_id = E;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM public.notify_task_automation_rules(t, 'task_created', NULL);
  PERFORM public.notify_project_health(F);
  EXECUTE 'RESET ROLE';
  SELECT count(*) - n INTO n FROM public.org_notifications WHERE org_id = E;
  IF n = 0 THEN res := res || 'ok 04 appel direct sans effet'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || COALESCE((n)::text, 'null')); END IF;
  INSERT INTO public.friend_requests (sender_id, receiver_id, email, status) VALUES (A, B, 'b310@p310.invalid', 'pending');
  PERFORM set_config('request.jwt.claim.sub', B::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', B, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT avatar_url INTO v FROM public.get_incoming_request_senders() WHERE sender_id = A;
  EXECUTE 'RESET ROLE';
  IF v = 'https://lh3.googleusercontent.com/a/a' THEN res := res || 'ok 05 photo de la demande'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || COALESCE((v)::text, 'null')); END IF;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true);
  INSERT INTO public.tasks (user_id, name, priority, estimated_time, due_date, recurrence, recurrence_day)
  VALUES (A, 'M', 3, 10, '2027-02-28', 'monthly', 31) RETURNING id INTO t;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.tasks SET due_date = '2027-03-15' WHERE id = t;
  EXECUTE 'RESET ROLE';
  SELECT COALESCE(recurrence_day::text, 'vide') INTO v FROM public.tasks WHERE id = t;
  IF v = 'vide' THEN res := res || 'ok 06 date choisie, jour vise remis a zero'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 06 ' || COALESCE((v)::text, 'null')); END IF;
  SELECT count(*) INTO n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
   WHERE s.nspname = 'public' AND p.prosecdef AND p.proname IN ('notify_team_task_automations', 'notify_project_at_risk');
  IF n = 0 AND NOT has_function_privilege('authenticated', 'public.reset_task_recurrence_day()', 'EXECUTE') THEN res := res || 'ok 07 triggers INVOKER, droit retire'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 07 ' || COALESCE((n)::text, 'null')); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
