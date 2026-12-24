-- Preuve de la mig. 297 (quota des demandes d'ami, domaine imposé).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A propriétaire · G adresse du domaine vérifiée par Google · M même domaine, mot de passe · H Google, autre domaine.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0297';
  G   constant uuid := '00000000-0000-0000-0000-0000000b0297';
  M   constant uuid := '00000000-0000-0000-0000-0000000c0297';
  H   constant uuid := '00000000-0000-0000-0000-0000000d0297';
  O   constant uuid := '10000000-0000-0000-0000-000000000297';
  I1  constant uuid := '20000000-0000-0000-0000-000000000297';
  I2  constant uuid := '20000000-0000-0000-0000-000000001297';
  r   record;
  v_got text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 297 · Demandes d'ami : quota du compte seul ; domaine imposé : adresse prouvée
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/297.proof.sql`.
--
--   · Une demande d'ami par adresse compte dans le quota du compte (20 par jour,
--     partagé avec la demande par pseudo), et plus dans le compteur commun.
--   · Quand l'organisation impose ses domaines, une invitation d'ami demande une
--     adresse vérifiée par un fournisseur d'identité. Sans elle : invitation
--     nominative par e-mail, que seule la boîte destinataire reçoit.
--
-- Ordre : après 288 et 290, aucun changement de front. Idempotente.

CREATE OR REPLACE FUNCTION public.count_friend_request_lookup()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NOT NULL
     AND NOT public.consume_rate_limit('friend_request:' || v_uid::text, 20, interval '1 day') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
END;
$function$;

-- Interne : appelée par les RPC DEFINER, jamais par le client.
CREATE OR REPLACE FUNCTION public.org_domain_address_proven(p_org uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM auth.users u
      JOIN public.org_verified_domains d
        ON d.org_id = p_org AND d.verified_at IS NOT NULL
       AND d.domain = lower(split_part(u.email, '@', 2))
      JOIN auth.identities i
        ON i.user_id = u.id AND i.provider <> 'email'
       AND lower(i.identity_data ->> 'email') = lower(u.email)
       AND i.identity_data ->> 'email_verified' = 'true'
     WHERE u.id = p_user
  );
$function$;

REVOKE ALL ON FUNCTION public.org_domain_address_proven(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.invite_friend_to_org(p_org uuid, p_invitee uuid) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_invitee = auth.uid() THEN
    RAISE EXCEPTION 'cannot_invite_self';
  END IF;

  IF NOT public.is_org_member(p_org) THEN
    RAISE EXCEPTION 'not_a_member';
  END IF;

  -- Autorité pour faire grossir l'organisation (B-2) : admin, ou droit
  -- member.invite (mig. 229, la hiérarchie ne compte plus).
  IF NOT (public.is_org_admin(p_org) OR public.my_org_perm(p_org, 'member.invite')) THEN
    RAISE EXCEPTION 'not_allowed_to_invite';
  END IF;

  -- Même modèle de confiance que le partage de tâches (mig. 027/045) :
  -- amitié CONFIRMÉE uniquement.
  IF NOT EXISTS (
    SELECT 1 FROM public.friends f
    WHERE f.user_id = auth.uid() AND f.friend_user_id = p_invitee
  ) THEN
    RAISE EXCEPTION 'not_a_friend';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE org_id = p_org AND user_id = p_invitee
  ) THEN
    RAISE EXCEPTION 'already_a_member';
  END IF;

  -- Même règle que les invitations par e-mail (`enforce_org_invite_domain`).
  IF EXISTS (SELECT 1 FROM public.org_settings s WHERE s.org_id = p_org AND s.invite_domain_only)
     AND NOT public.org_domain_address_proven(p_org, p_invitee) THEN
    RAISE EXCEPTION 'email_domain_not_allowed';
  END IF;

  INSERT INTO public.org_invitations (org_id, inviter_id, invitee_id)
  VALUES (p_org, auth.uid(), p_invitee)
  ON CONFLICT (org_id, invitee_id) DO UPDATE
    SET inviter_id  = auth.uid(),
        created_at  = NOW(),
        accepted_at = NULL,
        declined_at = NULL
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.respond_org_invitation(p_invitation uuid, p_accept boolean) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_inv public.org_invitations;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_inv FROM public.org_invitations
  WHERE id = p_invitation
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invitation_not_found';
  END IF;

  -- SEUL le destinataire répond. Un membre de l'org peut LIRE la ligne
  -- (policy SELECT) mais pas décider à sa place.
  IF v_inv.invitee_id <> auth.uid() THEN
    RAISE EXCEPTION 'invitation_not_found';
  END IF;

  IF v_inv.accepted_at IS NOT NULL OR v_inv.declined_at IS NOT NULL THEN
    RAISE EXCEPTION 'invitation_already_processed';
  END IF;

  IF NOT p_accept THEN
    UPDATE public.org_invitations SET declined_at = NOW() WHERE id = p_invitation;
    RETURN;
  END IF;

  -- Re-validation à l'acceptation : l'inviteur a pu être retiré de l'org
  -- entre-temps. Une invitation ne survit pas à celui qui l'a émise.
  -- Membre actif ET encore en droit d'inviter, comme pour un lien.
  IF NOT public.org_member_can_invite(v_inv.org_id, v_inv.inviter_id) THEN
    RAISE EXCEPTION 'inviter_no_longer_member';
  END IF;
  IF EXISTS (SELECT 1 FROM public.org_settings s WHERE s.org_id = v_inv.org_id AND s.invite_domain_only)
     AND NOT public.org_domain_address_proven(v_inv.org_id, auth.uid()) THEN
    RAISE EXCEPTION 'email_domain_not_allowed';
  END IF;

  -- Freemium (dormant tant que le flag n'est pas activé) : même garde que
  -- claim_org_invite et respond_join_request.
  IF NOT public.org_seats_allowed(v_inv.org_id) THEN
    RAISE EXCEPTION 'seat_limit_reached';
  END IF;

  -- Entrée NON PLACÉE : un admin range ensuite dans la pyramide.
  INSERT INTO public.organization_members (org_id, user_id, role, manager_id)
  VALUES (v_inv.org_id, auth.uid(), 'member', NULL)
  ON CONFLICT (org_id, user_id) DO NOTHING;

  UPDATE public.org_invitations SET accepted_at = NOW() WHERE id = p_invitation;
  UPDATE public.profiles SET account_type = 'business' WHERE id = auth.uid();
END;
$function$;
$mig$;

  INSERT INTO auth.users (id, email) VALUES
    (A,'a@p297.invalid'), (G,'g@p297.invalid'), (M,'m@p297.invalid'), (H,'h@autre297.invalid');
  INSERT INTO auth.identities (provider_id, user_id, provider, identity_data) VALUES
    ('g297', G, 'google', '{"sub":"g297","email":"g@p297.invalid","email_verified":true}'),
    ('m297', M, 'email',  '{"sub":"m297","email":"m@p297.invalid","email_verified":true}'),
    ('h297', H, 'google', '{"sub":"h297","email":"h@autre297.invalid","email_verified":true}');
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 297', A, 'PRF297AA');
  INSERT INTO public.organization_members (org_id, user_id, role) VALUES (O, A, 'admin') ON CONFLICT DO NOTHING;
  INSERT INTO public.friends (user_id, friend_user_id, name, email) VALUES
    (A, G, 'G', 'g@p297.invalid'), (A, M, 'M', 'm@p297.invalid'), (A, H, 'H', 'h@autre297.invalid');
  INSERT INTO public.org_invitations (id, org_id, inviter_id, invitee_id) VALUES (I1, O, A, G), (I2, O, A, M);
  INSERT INTO public.org_settings (org_id, invite_domain_only) VALUES (O, true)
    ON CONFLICT (org_id) DO UPDATE SET invite_domain_only = true;
  INSERT INTO public.org_verified_domains (org_id, domain) VALUES (O, 'p297.invalid');
  UPDATE public.org_verified_domains SET verified_at = now() WHERE org_id = O;
  -- Compteur commun épuisé : la demande d'ami n'en dépend plus.
  INSERT INTO public.email_lookup_global (window_start, lookups_in_window) VALUES (date_trunc('hour', now()), 2000)
    ON CONFLICT (window_start) DO UPDATE SET lookups_in_window = 2000;

  FOR r IN SELECT * FROM (VALUES
    (1, 'demande d ami : compteur commun epuise', H, $q$INSERT INTO public.friend_requests (email, sender_id) VALUES ('m@p297.invalid', %4$L::uuid)$q$, '1', false),
    (2, NULL, NULL::uuid, $q$INSERT INTO public.rate_limits (bucket_key, window_start, hits, updated_at) VALUES ('friend_request:' || %4$L, now(), 20, now())$q$, '1', true),
    (3, 'demande d ami : la vingt et unieme du jour', H, $q$INSERT INTO public.friend_requests (email, sender_id) VALUES ('m@p297.invalid', %4$L::uuid)$q$, 'rate_limited', false),
    (4, 'demande d ami : le quota d un autre compte est intact', M, $q$INSERT INTO public.friend_requests (email, sender_id) VALUES ('h@autre297.invalid', %3$L::uuid)$q$, '1', false),
    (5, 'domaine impose : inviter une adresse prouvee', A, $q$SELECT public.invite_friend_to_org(%5$L::uuid, %2$L::uuid)$q$, '1', false),
    (6, 'domaine impose : inviter une adresse non prouvee', A, $q$SELECT public.invite_friend_to_org(%5$L::uuid, %3$L::uuid)$q$, 'email_domain_not_allowed', false),
    (7, 'domaine impose : inviter un autre domaine', A, $q$SELECT public.invite_friend_to_org(%5$L::uuid, %4$L::uuid)$q$, 'email_domain_not_allowed', false),
    (8, 'domaine impose : accepter, adresse prouvee', G, $q$SELECT public.respond_org_invitation(%6$L::uuid, true)$q$, '1', false),
    (9, 'domaine impose : accepter, adresse non prouvee', M, $q$SELECT public.respond_org_invitation(%7$L::uuid, true)$q$, 'email_domain_not_allowed', false),
    (10, 'domaine impose : refuser reste possible', M, $q$SELECT public.respond_org_invitation(%7$L::uuid, false)$q$, '1', false),
    (11, NULL, NULL::uuid, $q$UPDATE public.org_settings SET invite_domain_only = false WHERE org_id = %5$L::uuid$q$, '1', true),
    (12, 'domaine libre : accepter sans adresse prouvee', M, $q$SELECT public.respond_org_invitation(%7$L::uuid, true)$q$, '1', false),
    (13, 'domaine libre : inviter sans adresse prouvee', A, $q$SELECT public.invite_friend_to_org(%5$L::uuid, %4$L::uuid)$q$, '1', false),
    (14, 'client : la verification interne est fermee', M, $q$SELECT public.org_domain_address_proven(%5$L::uuid, %2$L::uuid)$q$, 'permission denied', false),
    (15, 'anon ferme', NULL::uuid, $q$SELECT 1 WHERE has_function_privilege('anon','public.count_friend_request_lookup()','EXECUTE') OR has_function_privilege('anon','public.invite_friend_to_org(uuid,uuid)','EXECUTE')$q$, '0', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, G, M, H, O, I1, I2);
      GET DIAGNOSTICS n = ROW_COUNT;
      v_got := n::text;
      IF NOT r.garder THEN RAISE EXCEPTION 'ANNULE'; END IF;
    EXCEPTION
      WHEN OTHERS THEN IF SQLERRM <> 'ANNULE' THEN v_got := SQLERRM; END IF;
    END;
    EXECUTE 'RESET ROLE';
    IF v_got = r.attendu OR (r.attendu !~ '^\d+$' AND starts_with(v_got, r.attendu)) THEN
      IF r.cas IS NOT NULL THEN res := res || format('ok %s %s', lpad(r.rang::text, 2, '0'), r.cas); END IF;
    ELSE
      ko := ko + 1;
      res := res || format('ECHEC %s %s : %s', lpad(r.rang::text, 2, '0'), COALESCE(r.cas, 'preparation'), v_got);
    END IF;
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
