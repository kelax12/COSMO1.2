-- ═══════════════════════════════════════════════════════════════════
-- 311 · Archiver une tâche
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée en production le 2027-01-01, relue au catalogue.
-- Preuve : `supabase/proofs/311.proof.sql`.
--
-- Une colonne et un trigger. `get_my_tasks` et `get_pending_shared_tasks` sont
-- `SETOF public.tasks` : elles rendent la colonne d'office. Une tâche archivée y
-- figure encore, c'est la requête du front qui l'écarte (`task-query.ts`). Aucune
-- policy, aucun GRANT : la colonne hérite des droits de la table. L'occurrence
-- suivante d'une tâche récurrente naît non archivée (liste de colonnes explicite
-- de `toggle_task_complete_v2`).
--
-- ORDRE : la migration d'abord, le front écrit et filtre la colonne.
-- Idempotente. Aucune donnée modifiée.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS archived_at timestamptz;
COMMENT ON COLUMN public.tasks.archived_at IS 'Instant d''archivage. NULL : la tâche est dans les listes. Une tâche archivée non terminée n''est plus à faire.';

CREATE INDEX IF NOT EXISTS idx_tasks_user_archived ON public.tasks (user_id) WHERE archived_at IS NOT NULL;

-- Archiver retire la tâche de tous ceux qui la partagent : au propriétaire seul.
CREATE OR REPLACE FUNCTION public.task_archive_owner_only() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.archived_at IS DISTINCT FROM OLD.archived_at
     AND OLD.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'archive_owner_only' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.task_archive_owner_only() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_archive_owner_only ON public.tasks;
CREATE TRIGGER tasks_archive_owner_only BEFORE UPDATE OF archived_at ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.task_archive_owner_only();

COMMIT;
