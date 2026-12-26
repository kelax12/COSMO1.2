-- ═══════════════════════════════════════════════════════════════════
-- 302 · Départ d'un membre : on ne transmet qu'à un membre actif
-- ═══════════════════════════════════════════════════════════════════
--
-- `offboard_org_member` acceptait comme repreneur un membre suspendu ou dont
-- l'accès a expiré : tâches, projets et équipes passaient à quelqu'un qui ne
-- peut plus ouvrir l'organisation. L'écran ne le propose déjà plus.
--
-- Corps repris de la 290, seule la condition sur la cible change. Droits
-- inchangés (`CREATE OR REPLACE` les conserve). Idempotente.
--
-- Preuve : `supabase/proofs/302.proof.sql`.
--
-- ⚠️ Non appliquée. Le jour de l'application : la déplacer dans
--    `supabase/migration/`, régénérer le contrat, inscrire la ligne au ledger.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.offboard_org_member(p_org uuid, p_user uuid, p_tasks_to uuid DEFAULT NULL, p_reports_to uuid DEFAULT NULL, p_leads_to uuid DEFAULT NULL, p_projects_to uuid DEFAULT NULL, p_krs_to uuid DEFAULT NULL, p_mode text DEFAULT 'remove'::text) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_parent uuid;
  v_tasks integer := 0;
  v_reports integer := 0;
  v_leads integer := 0;
  v_projects integer := 0;
  v_krs integer := 0;
  v_target uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- Un seul mouvement de gouvernance à la fois dans une organisation.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR NO KEY UPDATE;
  IF NOT public.is_org_admin(p_org) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  -- `transfer` (mig. 164) : transmettre sans partir.
  IF p_mode NOT IN ('remove', 'suspend', 'transfer') THEN
    RAISE EXCEPTION 'invalid_mode' USING ERRCODE = 'P0001';
  END IF;

  SELECT manager_id INTO v_parent FROM public.organization_members
   WHERE org_id = p_org AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'member_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Toute cible doit être un membre ACTIF de l'organisation, et pas la personne qui part.
  FOREACH v_target IN ARRAY ARRAY[p_tasks_to, p_reports_to, p_leads_to, p_projects_to, p_krs_to] LOOP
    IF v_target IS NOT NULL AND (
      v_target = p_user
      OR NOT EXISTS (
        SELECT 1 FROM public.organization_members
         WHERE org_id = p_org AND user_id = v_target
           AND suspended_at IS NULL
           AND (access_expires_at IS NULL OR access_expires_at > now()))
    ) THEN
      RAISE EXCEPTION 'invalid_target' USING ERRCODE = 'P0001';
    END IF;
  END LOOP;

  IF p_mode <> 'transfer' THEN
    PERFORM set_config('cosmo.departing_member', p_user::text, true);
  END IF;

  -- En `transfer`, une cible absente veut dire « ne pas toucher » : on ne
  -- désassigne pas quelqu'un qui reste, sauf si on nomme qui reprend.
  IF p_mode <> 'transfer' OR p_tasks_to IS NOT NULL THEN
    UPDATE public.team_tasks t
       SET assignee_ids = (
             SELECT COALESCE(array_agg(DISTINCT u), ARRAY[]::uuid[])
               FROM unnest(array_remove(t.assignee_ids, p_user) ||
                           CASE WHEN p_tasks_to IS NULL THEN ARRAY[]::uuid[] ELSE ARRAY[p_tasks_to] END) u
           )
     WHERE t.org_id = p_org
       AND NOT t.completed
       -- Corbeille (mig. 152) : une tâche supprimée ne se transmet pas.
       AND t.deleted_at IS NULL
       AND p_user = ANY (t.assignee_ids);
    GET DIAGNOSTICS v_tasks = ROW_COUNT;
  END IF;

  -- Subordonnés directs. Si la cible est elle-même un subordonné direct, elle
  -- remonte d'abord d'un cran : sinon elle deviendrait sa propre supérieure.
  IF p_mode <> 'transfer' OR p_reports_to IS NOT NULL THEN
    UPDATE public.organization_members
       SET manager_id = v_parent
     WHERE org_id = p_org AND user_id = p_reports_to AND manager_id = p_user;
    UPDATE public.organization_members
       SET manager_id = COALESCE(p_reports_to, v_parent)
     WHERE org_id = p_org AND manager_id = p_user;
    GET DIAGNOSTICS v_reports = ROW_COUNT;
  END IF;

  -- Rôles de responsable d'équipe : transmis, puis retirés à qui les cède.
  IF p_leads_to IS NOT NULL THEN
    INSERT INTO public.org_team_members (team_id, org_id, user_id, is_lead)
      SELECT tm.team_id, p_org, p_leads_to, true
        FROM public.org_team_members tm
       WHERE tm.org_id = p_org AND tm.user_id = p_user AND tm.is_lead
    ON CONFLICT (team_id, user_id) DO UPDATE SET is_lead = true;
    GET DIAGNOSTICS v_leads = ROW_COUNT;
    UPDATE public.org_team_members SET is_lead = false
     WHERE org_id = p_org AND user_id = p_user AND is_lead;
  END IF;

  -- Projets portés ET co-pilotages (mig. 190).
  IF p_mode <> 'transfer' OR p_projects_to IS NOT NULL THEN
    UPDATE public.team_projects SET owner_id = p_projects_to
     WHERE org_id = p_org AND owner_id = p_user;
    GET DIAGNOSTICS v_projects = ROW_COUNT;
    IF p_projects_to IS NOT NULL THEN
      INSERT INTO public.team_project_members (project_id, user_id, org_id, role)
        SELECT pm.project_id, p_projects_to, p_org, 'lead'
          FROM public.team_project_members pm
         WHERE pm.org_id = p_org AND pm.user_id = p_user AND pm.role = 'lead'
      ON CONFLICT (project_id, user_id) DO UPDATE SET role = 'lead';
    END IF;
  END IF;

  -- KR : responsable transféré, contributeur retiré (sauf en `transfer`).
  IF p_mode <> 'transfer' OR p_krs_to IS NOT NULL THEN
    UPDATE public.team_key_results SET assignee_id = p_krs_to
     WHERE org_id = p_org AND assignee_id = p_user;
    GET DIAGNOSTICS v_krs = ROW_COUNT;
  END IF;
  IF p_mode <> 'transfer' THEN
    UPDATE public.team_key_results SET contributor_ids = array_remove(contributor_ids, p_user)
     WHERE org_id = p_org AND p_user = ANY (contributor_ids);
  END IF;

  IF p_mode = 'remove' THEN
    PERFORM public.remove_member(p_org, p_user);
  ELSIF p_mode = 'suspend' THEN
    IF p_user = auth.uid() THEN
      RAISE EXCEPTION 'cannot_restrict_self' USING ERRCODE = 'P0001';
    END IF;
    IF EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org AND owner_id = p_user) THEN
      RAISE EXCEPTION 'cannot_restrict_owner' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.organization_members SET suspended_at = now()
     WHERE org_id = p_org AND user_id = p_user;
  END IF;

  RETURN jsonb_build_object(
    'tasks', v_tasks, 'reports', v_reports, 'leads', v_leads,
    'projects', v_projects, 'krs', v_krs
  );
END;
$function$;

COMMIT;
