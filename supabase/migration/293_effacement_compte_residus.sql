-- ═══════════════════════════════════════════════════════════════════
-- 293 · Effacement de compte : ce qui nomme la personne hors de ses lignes
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020345), relue au catalogue.
-- Preuve : `supabase/proofs/293.proof.sql`.
--
-- `purge_user_from_team_assignments` (mig. 080, 161) est appelée par
-- `delete-account` avant la suppression du compte. Elle retirait déjà les
-- identifiants posés dans des tableaux. Elle couvre maintenant aussi :
--   · les rapports d'activité figés (`org_activity_reports`) : l'auteur d'une
--     tâche terminée perd son nom, ses événements d'agenda partent ; la tâche et
--     les totaux restent, ce sont les données de l'organisation ;
--   · l'adresse gardée par une invitation d'organisation déjà acceptée ;
--   · l'adresse d'une demande d'ami envoyée avant l'existence du compte
--     (`receiver_id` NULL), et celle des invitations en attente d'une tâche.
--     Ces lignes appartiennent à d'AUTRES personnes et ne se retrouvent que par
--     l'adresse : elles ne bougent que si un fournisseur d'identité (Google) l'a
--     vérifiée. `email_confirmed_at` ne prouve rien, la confirmation est coupée.
--
-- Même signature, mêmes droits (service_role seul) : aucun changement de code,
-- aucun ordre imposé avec le front. Rejouable.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.purge_user_from_team_assignments(p_user uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_email text;
BEGIN
  IF p_user IS NULL THEN
    RETURN;
  END IF;
  UPDATE public.team_tasks
    SET assignee_ids = array_remove(assignee_ids, p_user)
    WHERE assignee_ids @> ARRAY[p_user];
  UPDATE public.team_task_comments
    SET mentions = array_remove(mentions, p_user)
    WHERE mentions @> ARRAY[p_user];
  UPDATE public.team_key_results
    SET contributor_ids = array_remove(contributor_ids, p_user)
    WHERE contributor_ids @> ARRAY[p_user];

  UPDATE public.org_activity_reports r
     SET payload = r.payload || jsonb_build_object(
           'tasks', COALESCE((
             SELECT jsonb_agg(CASE WHEN t.e ->> 'byId' = p_user::text
                                   THEN t.e || '{"byId": null, "byName": null}'::jsonb
                                   ELSE t.e END ORDER BY t.n)
               FROM jsonb_array_elements(r.payload -> 'tasks') WITH ORDINALITY AS t(e, n)
           ), '[]'::jsonb),
           'events', COALESCE((
             SELECT jsonb_agg(v.e ORDER BY v.n)
               FROM jsonb_array_elements(r.payload -> 'events') WITH ORDINALITY AS v(e, n)
              WHERE v.e ->> 'userId' IS DISTINCT FROM p_user::text
           ), '[]'::jsonb))
   WHERE r.payload -> 'tasks'  @> jsonb_build_array(jsonb_build_object('byId', p_user))
      OR r.payload -> 'events' @> jsonb_build_array(jsonb_build_object('userId', p_user));

  UPDATE public.org_invite_links
     SET email = NULL
   WHERE email IS NOT NULL AND claimed_by = p_user;

  SELECT lower(u.email) INTO v_email
    FROM auth.users u
   WHERE u.id = p_user
     AND EXISTS (SELECT 1 FROM auth.identities i
                  WHERE i.user_id = u.id
                    AND i.provider <> 'email'
                    AND lower(i.identity_data ->> 'email') = lower(u.email)
                    AND i.identity_data ->> 'email_verified' = 'true');

  IF COALESCE(v_email, '') <> '' THEN
    UPDATE public.org_invite_links
       SET email = NULL
     WHERE claimed_at IS NOT NULL AND claimed_by IS NULL AND lower(email) = v_email;
    DELETE FROM public.friend_requests
     WHERE receiver_id IS NULL AND lower(email) = v_email;
    UPDATE public.tasks t
       SET pending_invites = ARRAY(SELECT i FROM unnest(t.pending_invites) AS i WHERE lower(i) <> v_email)
     WHERE EXISTS (SELECT 1 FROM unnest(t.pending_invites) AS i WHERE lower(i) = v_email);
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.purge_user_from_team_assignments(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_user_from_team_assignments(uuid) TO service_role;

COMMIT;
