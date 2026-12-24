-- Preuve de la mig. 293 (effacement de compte).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : P la personne effacée (adresse vérifiée par Google) · M même geste par mot de passe · A propriétaire de l'organisation · V voisin de P.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  P   constant uuid := '00000000-0000-0000-0000-0000000a0293';
  A   constant uuid := '00000000-0000-0000-0000-0000000b0293';
  V   constant uuid := '00000000-0000-0000-0000-0000000c0293';
  M   constant uuid := '00000000-0000-0000-0000-0000000d0293';
  O   constant uuid := '10000000-0000-0000-0000-000000000293';
  R1  constant uuid := '20000000-0000-0000-0000-000000000293';
  R2  constant uuid := '20000000-0000-0000-0000-000000001293';
  L1  constant uuid := '30000000-0000-0000-0000-000000000293';
  L2  constant uuid := '30000000-0000-0000-0000-000000001293';
  L3  constant uuid := '30000000-0000-0000-0000-000000002293';
  T1  constant uuid := '40000000-0000-0000-0000-000000000293';
  r   record;
  v_before jsonb;
  v_ok boolean;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 293 · Effacement de compte : ce qui nomme la personne hors de ses lignes
-- ═══════════════════════════════════════════════════════════════════
--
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
-- Appliquer : déplacer ce fichier dans `supabase/migration/` dans le commit qui
-- consigne l'entrée au ledger et la relecture au catalogue.
-- ═══════════════════════════════════════════════════════════════════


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
  $mig$;

  INSERT INTO auth.users (id, email) VALUES
    (P, 'Personne-293@example.com'), (A, 'admin-293@example.com'), (V, 'voisin-293@example.com'),
    (M, 'motdepasse-293@example.com');
  INSERT INTO auth.identities (provider_id, user_id, provider, identity_data) VALUES
    ('google-293', P, 'google', '{"sub": "google-293", "email": "personne-293@example.com", "email_verified": true}'),
    (M::text, M, 'email', jsonb_build_object('sub', M, 'email', 'motdepasse-293@example.com', 'email_verified', true));
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 293', A, 'PRV293AA');

  INSERT INTO public.org_activity_reports (id, org_id, scope, day, payload) VALUES
    (R1, O, 'org', DATE '2026-01-05', jsonb_build_object('version', 1,
      'tasks', jsonb_build_array(
        jsonb_build_object('id', 't1', 'name', 'Livrer', 'byId', P, 'byName', 'Nom Efface'),
        jsonb_build_object('id', 't2', 'name', 'Relire', 'byId', V, 'byName', 'Voisin')),
      'events', jsonb_build_array(
        jsonb_build_object('userId', P, 'userName', 'Nom Efface', 'title', 'Rendez-vous'),
        jsonb_build_object('userId', V, 'userName', 'Voisin', 'title', 'Point')),
      'snapshot', jsonb_build_object('krs', '{}'::jsonb))),
    (R2, O, 'org', DATE '2026-01-06', jsonb_build_object('version', 1,
      'tasks', '[]'::jsonb,
      'events', jsonb_build_array(jsonb_build_object('userId', V, 'userName', 'Voisin', 'title', 'Point'))));
  SELECT payload INTO v_before FROM public.org_activity_reports WHERE id = R2;

  INSERT INTO public.org_invite_links (id, org_id, created_by, email, claimed_at, claimed_by) VALUES
    (L1, O, A, 'autre-adresse-293@example.com', now(), P),
    (L2, O, A, 'personne-293@example.com', now(), NULL),
    (L3, O, A, 'voisin-293@example.com', now(), V);

  INSERT INTO public.friend_requests (sender_id, email) VALUES (V, 'inconnu-293@example.com');
  INSERT INTO public.friend_requests (sender_id, email) VALUES (V, 'personne-293@example.com');
  INSERT INTO public.friend_requests (sender_id, email) VALUES (V, 'motdepasse-293@example.com');
  -- Demande antérieure au compte : le trigger n'avait trouvé personne.
  UPDATE public.friend_requests SET receiver_id = NULL WHERE sender_id = V;

  INSERT INTO public.tasks (id, user_id, name, pending_invites)
    VALUES (T1, V, 'Tâche du voisin', ARRAY['personne-293@example.com', 'inconnu-293@example.com', 'motdepasse-293@example.com']);

  PERFORM public.purge_user_from_team_assignments(P);
  PERFORM public.purge_user_from_team_assignments(P); -- rejouable
  PERFORM public.purge_user_from_team_assignments(NULL);
  PERFORM public.purge_user_from_team_assignments(M);

  FOR r IN
    SELECT * FROM (VALUES
      (1, 'rapport : plus aucune trace du nom ni de l identifiant',
        (SELECT payload::text NOT LIKE '%Nom Efface%' AND payload::text NOT LIKE '%' || P || '%' AND payload::text NOT LIKE '%Rendez-vous%'
           FROM public.org_activity_reports WHERE id = R1)),
      (2, 'rapport : la tache reste, dans l ordre',
        (SELECT payload #>> '{tasks,0,name}' = 'Livrer' AND payload #>> '{tasks,1,byName}' = 'Voisin'
           FROM public.org_activity_reports WHERE id = R1)),
      (3, 'rapport : les evenements des autres et l instantane restent',
        (SELECT jsonb_array_length(payload -> 'events') = 1 AND payload #>> '{events,0,userName}' = 'Voisin' AND payload ? 'snapshot'
           FROM public.org_activity_reports WHERE id = R1)),
      (4, 'rapport sans la personne : inchange',
        (SELECT payload = v_before FROM public.org_activity_reports WHERE id = R2)),
      (5, 'invitation acceptee par la personne : adresse effacee, ligne gardee',
        (SELECT email IS NULL AND claimed_at IS NOT NULL FROM public.org_invite_links WHERE id = L1)),
      (6, 'invitation acceptee a son adresse : effacee aussi',
        (SELECT email IS NULL FROM public.org_invite_links WHERE id = L2)),
      (7, 'invitation d une autre personne : intacte',
        (SELECT email = 'voisin-293@example.com' FROM public.org_invite_links WHERE id = L3)),
      (8, 'demande d ami vers son adresse : effacee',
        NOT EXISTS (SELECT 1 FROM public.friend_requests WHERE lower(email) = 'personne-293@example.com')),
      (9, 'demande d ami vers une autre adresse : intacte',
        EXISTS (SELECT 1 FROM public.friend_requests WHERE email = 'inconnu-293@example.com')),
      (10, 'invitation de tache : seule son adresse part',
        (SELECT pending_invites = ARRAY['inconnu-293@example.com', 'motdepasse-293@example.com'] FROM public.tasks WHERE id = T1)),
      (12, 'adresse non verifiee : les lignes des autres ne bougent pas',
        EXISTS (SELECT 1 FROM public.friend_requests WHERE email = 'motdepasse-293@example.com')),
      (11, 'droits : service_role seul',
        has_function_privilege('service_role', 'public.purge_user_from_team_assignments(uuid)', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'public.purge_user_from_team_assignments(uuid)', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'public.purge_user_from_team_assignments(uuid)', 'EXECUTE'))
    ) AS c(num, label, ok) ORDER BY num
  LOOP
    v_ok := COALESCE(r.ok, false);
    IF NOT v_ok THEN ko := ko + 1; END IF;
    res := res || format('%s %s %s', CASE WHEN v_ok THEN 'ok' ELSE 'ECHEC' END, lpad(r.num::text, 2, '0'), r.label);
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END
$proof$;
