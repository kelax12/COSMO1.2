-- ═══════════════════════════════════════════════════════════════════
-- 307 · Automatisations et alertes de projet : même règle d'accès qu'ailleurs
-- ═══════════════════════════════════════════════════════════════════
--
-- Écrite, pas encore en production (`supabase/migration-differee/`).
-- Preuve : `supabase/proofs/307.proof.sql`.
--
-- Les trois fonctions lisent l'appartenance avec la règle commune de l'application :
-- membre non suspendu, accès non échu.
-- Idempotente. Droits d'exécution conservés (`CREATE OR REPLACE`).

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
