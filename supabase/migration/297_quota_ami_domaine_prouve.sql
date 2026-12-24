-- ═══════════════════════════════════════════════════════════════════
-- 297 · Demandes d'ami : quota du compte seul ; domaine imposé : adresse prouvée
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224021745), relue au catalogue.
-- Preuve : `supabase/proofs/297.proof.sql`.
--
--   · Une demande d'ami par adresse compte dans le quota du compte (20 par jour,
--     partagé avec la demande par pseudo), et plus dans le compteur commun.
--   · Quand l'organisation impose ses domaines, une invitation d'ami demande une
--     adresse vérifiée par un fournisseur d'identité. Sans elle : invitation
--     nominative par e-mail, que seule la boîte destinataire reçoit.
--
-- Ordre : après 288 et 290, aucun changement de front. Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
