-- ═══════════════════════════════════════════════════════════════════
-- 282 · Le validateur désigné valide ou renvoie la tâche, et rien d'autre
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175323), relue au catalogue.
--
-- Preuve : `supabase/proofs/282.proof.sql`.
--
-- Avant : `team_tasks_update` (mig. 190) ne cite pas `validator_id`, et
-- `enforce_team_task_project_role` arrête le lecteur d'un projet. Désigné sans
-- autre droit, le validateur reçoit la tâche en `review` et ne peut rien en faire.
--
--   · Une RPC, pas une policy élargie : une policy juge une LIGNE, pas des
--     colonnes ; elle ouvrirait titre, échéance, assignés et projet.
--   · Elle n'écrit que `status`. `completed` et `completed_at` suivent par
--     `sync_team_task_status` ; historique, notifications, automatisations et
--     webhooks partent des triggers existants, l'auteur restant `auth.uid()`.
--   · Refus : `not_found` (inconnue, supprimée ou invisible : une seule réponse,
--     pas d'oracle), `forbidden` (je n'en suis pas le validateur),
--     `review_not_pending` (elle n'attend pas de validation).
--   · `p_task` NULL : rend `false` sans rien lire ni écrire. L'écran sait ainsi
--     que la fonction existe, et garde « Voir la fiche » tant qu'elle manque.
--
-- Ordre : indifférent par rapport au front. Idempotente.

CREATE OR REPLACE FUNCTION public.decide_team_task_review(p_task uuid, p_accept boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid  uuid := (SELECT auth.uid());
  v_task record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;
  IF p_task IS NULL THEN
    RETURN false;
  END IF;
  IF p_accept IS NULL THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;

  -- Verrou : deux décisions simultanées ne passent pas toutes les deux.
  SELECT t.org_id, t.project_id, t.validator_id, t.status, t.completed
    INTO v_task
    FROM public.team_tasks t
   WHERE t.id = p_task AND t.deleted_at IS NULL
   FOR UPDATE;

  -- `is_org_member` : ni ancien membre, ni suspendu, ni accès expiré.
  IF NOT FOUND
     OR NOT public.is_org_member(v_task.org_id)
     OR NOT public.can_access_team_project(v_task.project_id) THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_task.validator_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_task.status <> 'review' OR v_task.completed THEN
    RAISE EXCEPTION 'review_not_pending' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.team_tasks
     SET status = CASE WHEN p_accept THEN 'done' ELSE 'in_progress' END
   WHERE id = p_task;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.decide_team_task_review(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_team_task_review(uuid, boolean) TO authenticated;
