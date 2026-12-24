-- ═══════════════════════════════════════════════════════════════════
-- 291 · Une donnée d'équipe ne change pas d'organisation, une
--       notification ne va qu'à un membre actif
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020327), relue au catalogue.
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

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
