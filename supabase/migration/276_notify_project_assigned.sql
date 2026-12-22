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
