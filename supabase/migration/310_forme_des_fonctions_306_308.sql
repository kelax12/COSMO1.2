-- ═══════════════════════════════════════════════════════════════════
-- 310 · Fonctions des 306 à 308 : forme attendue par la checklist des migrations
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée en production, relue au catalogue (ledger `20261227230533`).
-- Preuve : `supabase/proofs/310.proof.sql`.
--
-- Aucun changement de comportement : mêmes avis, mêmes destinataires, même photo.
-- Les déclencheurs passent en INVOKER, l'écriture dans deux fonctions dédiées.
-- Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
