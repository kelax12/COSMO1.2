-- Preuve de la mig. 290 (gouvernance d'une organisation), acteur par acteur.
--
-- Même forme que `286.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A propriétaire et admin · B second admin · C membre · S membre suspendu · J, K invités de B · X ancien propriétaire parti de O2, Y son admin.
--
-- Chaque cas s'exécute sous l'identité de l'acteur (NULL : hors session) et
-- annonce son issue : un nombre de lignes, ou le début du refus. Il est annulé
-- aussitôt, sauf « garder ». Un cas sans libellé prépare le suivant.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0290';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0290';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0290';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0290';
  J   constant uuid := '00000000-0000-0000-0000-0000000e0290';
  K   constant uuid := '00000000-0000-0000-0000-0000000f0290';
  X   constant uuid := '00000000-0000-0000-0000-000000010290';
  Y   constant uuid := '00000000-0000-0000-0000-000000020290';
  O   constant uuid := '10000000-0000-0000-0000-000000001290';
  O2  constant uuid := '10000000-0000-0000-0000-000000002290';
  I1  constant uuid := '10000000-0000-0000-0000-000000003290';
  I2  constant uuid := '10000000-0000-0000-0000-000000004290';
  r   record;
  v_got text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 290 · Gouvernance d'une organisation : propriétaire, admins, places
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/290.proof.sql`.
--
--   · Le propriétaire reste un administrateur actif : il ne part, n'est retiré
--     ni rétrogradé qu'après avoir transmis la propriété, à un membre actif
--     (`owner_must_transfer`). L'écran masquait déjà ces gestes.
--   · « Dernier administrateur » se compte sur les administrateurs ACTIFS.
--   · Ces gestes prennent un verrou sur la ligne de l'organisation, en premier :
--     deux gestes simultanés passent l'un après l'autre, le second revoit l'état.
--   · Le quota de places se vérifie à l'insertion du membre, sous ce verrou. Les
--     contrôles des RPC restent : ils refusent plus tôt.
--   · Une invitation d'ami suit les règles d'un lien : inviteur encore en droit
--     d'inviter, domaine vérifié si l'organisation l'exige.
--
-- Le compte supprimé (`delete-account`) n'est pas concerné : il transmet la
-- propriété avec la clé de service avant d'effacer.
--
-- Ordre : libre. Le front connaît `owner_must_transfer` ; sans lui, message
-- générique. `CREATE OR REPLACE` garde les droits existants. Idempotente.



-- Interne : appelée par les RPC DEFINER, jamais par le client.
CREATE OR REPLACE FUNCTION public.org_has_other_active_admin(p_org uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members m
     WHERE m.org_id = p_org AND m.role = 'admin'
       AND m.user_id IS DISTINCT FROM p_user
       AND m.suspended_at IS NULL
       AND (m.access_expires_at IS NULL OR m.access_expires_at > now())
  );
$function$;

REVOKE ALL ON FUNCTION public.org_has_other_active_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.leave_organization(p_org uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role TEXT;
  v_parent UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- Un seul mouvement de gouvernance à la fois dans une organisation.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR NO KEY UPDATE;

  SELECT role, manager_id INTO v_role, v_parent FROM public.organization_members
  WHERE org_id = p_org AND user_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not a member of this organization';
  END IF;

  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org AND owner_id = auth.uid()) THEN
    RAISE EXCEPTION 'owner_must_transfer' USING ERRCODE = 'P0001';
  END IF;
  IF v_role = 'admin' AND NOT public.org_has_other_active_admin(p_org, auth.uid()) THEN
    RAISE EXCEPTION 'Transfer the admin role before leaving';
  END IF;

  PERFORM set_config('cosmo.departing_member', auth.uid()::text, true);

  UPDATE public.organization_members
  SET manager_id = v_parent
  WHERE org_id = p_org AND manager_id = auth.uid();

  PERFORM public.release_member_work(p_org, auth.uid());

  DELETE FROM public.org_team_members
  WHERE org_id = p_org AND user_id = auth.uid();

  DELETE FROM public.organization_members
  WHERE org_id = p_org AND user_id = auth.uid();

  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = auth.uid()) THEN
    UPDATE public.profiles SET account_type = 'personal' WHERE id = auth.uid();
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.remove_member(p_org uuid, p_user uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role TEXT;
  v_parent UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- Un seul mouvement de gouvernance à la fois dans une organisation.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR NO KEY UPDATE;

  IF NOT public.is_org_admin(p_org) THEN
    RAISE EXCEPTION 'Only an admin can remove members';
  END IF;

  SELECT role, manager_id INTO v_role, v_parent FROM public.organization_members
  WHERE org_id = p_org AND user_id = p_user
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org AND owner_id = p_user) THEN
    RAISE EXCEPTION 'owner_must_transfer' USING ERRCODE = 'P0001';
  END IF;
  IF v_role = 'admin' AND NOT public.org_has_other_active_admin(p_org, p_user) THEN
    RAISE EXCEPTION 'Cannot remove the last admin';
  END IF;

  PERFORM set_config('cosmo.departing_member', p_user::text, true);

  UPDATE public.organization_members
  SET manager_id = v_parent
  WHERE org_id = p_org AND manager_id = p_user;

  PERFORM public.release_member_work(p_org, p_user);

  DELETE FROM public.org_team_members
  WHERE org_id = p_org AND user_id = p_user;

  INSERT INTO public.org_notifications (org_id, user_id, actor_id, kind)
  VALUES (p_org, p_user, auth.uid(), 'org_removed');

  DELETE FROM public.organization_members
  WHERE org_id = p_org AND user_id = p_user;

  IF NOT EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = p_user) THEN
    UPDATE public.profiles SET account_type = 'personal' WHERE id = p_user;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_member_role(p_org uuid, p_user uuid, p_role text) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_current_role TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- Un seul mouvement de gouvernance à la fois dans une organisation.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR NO KEY UPDATE;

  IF NOT public.is_org_admin(p_org) THEN
    RAISE EXCEPTION 'Only an admin can change roles';
  END IF;

  IF p_role NOT IN ('admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;

  SELECT role INTO v_current_role FROM public.organization_members
  WHERE org_id = p_org AND user_id = p_user
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found';
  END IF;

  IF p_role <> 'admin' AND EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org AND owner_id = p_user) THEN
    RAISE EXCEPTION 'owner_must_transfer' USING ERRCODE = 'P0001';
  END IF;
  IF v_current_role = 'admin' AND p_role <> 'admin'
     AND NOT public.org_has_other_active_admin(p_org, p_user) THEN
    RAISE EXCEPTION 'Cannot demote the last admin';
  END IF;

  UPDATE public.organization_members
  SET role = p_role
  WHERE org_id = p_org AND user_id = p_user;
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_member_access(p_org uuid, p_user uuid, p_suspended boolean, p_expires_at timestamp with time zone DEFAULT NULL) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- Un seul mouvement de gouvernance à la fois dans une organisation.
  PERFORM 1 FROM public.organizations WHERE id = p_org FOR NO KEY UPDATE;
  IF NOT public.is_org_admin(p_org) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_user = auth.uid() THEN
    RAISE EXCEPTION 'cannot_restrict_self' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org AND owner_id = p_user) THEN
    RAISE EXCEPTION 'cannot_restrict_owner' USING ERRCODE = 'P0001';
  END IF;

  SELECT role INTO v_role FROM public.organization_members
   WHERE org_id = p_org AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'member_not_found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.organization_members
     SET suspended_at = CASE WHEN p_suspended THEN COALESCE(suspended_at, now()) ELSE NULL END,
         access_expires_at = p_expires_at
   WHERE org_id = p_org AND user_id = p_user;
END;
$function$;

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

  -- Toute cible doit être un membre de l'organisation, et pas la personne qui part.
  FOREACH v_target IN ARRAY ARRAY[p_tasks_to, p_reports_to, p_leads_to, p_projects_to, p_krs_to] LOOP
    IF v_target IS NOT NULL AND (
      v_target = p_user
      OR NOT EXISTS (SELECT 1 FROM public.organization_members WHERE org_id = p_org AND user_id = v_target)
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

CREATE OR REPLACE FUNCTION public.transfer_org_ownership(p_org uuid, p_new_owner uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_owner UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT owner_id INTO v_owner FROM public.organizations
  WHERE id = p_org
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  -- Seul l'owner ACTUEL transfère (pas un simple admin).
  IF v_owner IS DISTINCT FROM auth.uid() OR NOT public.is_org_member(p_org) THEN
    RAISE EXCEPTION 'Only the owner can transfer ownership';
  END IF;

  IF p_new_owner IS NULL OR p_new_owner = auth.uid() THEN
    RAISE EXCEPTION 'Invalid new owner';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE org_id = p_org AND user_id = p_new_owner
      AND suspended_at IS NULL
      AND (access_expires_at IS NULL OR access_expires_at > now())
  ) THEN
    RAISE EXCEPTION 'New owner must be a member of the organization';
  END IF;

  PERFORM set_config('cosmo.allow_owner_transfer', 'on', true); -- local à la tx

  UPDATE public.organizations SET owner_id = p_new_owner WHERE id = p_org;

  -- Le nouvel owner devient admin (idempotent) ; l'ancien owner RESTE
  -- admin : il peut ensuite se rétrograder/partir via les flux existants
  -- (la garde « dernier admin » de leave_organization continue de protéger).
  UPDATE public.organization_members
  SET role = 'admin', access_expires_at = NULL
  WHERE org_id = p_org AND user_id = p_new_owner;
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_organization(p_org uuid) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_owner UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT owner_id INTO v_owner
    FROM public.organizations WHERE id = p_org;

  -- Organisation inexistante et organisation d'autrui rendent le MÊME refus :
  -- les distinguer serait un oracle d'existence sur `organizations`.
  IF v_owner IS NULL OR v_owner <> auth.uid() OR NOT public.is_org_member(p_org) THEN
    RAISE EXCEPTION 'not_org_owner';
  END IF;

  -- 🔴 CE REFUS EST LE FILET SERVEUR, PAS LE PARCOURS.
  --
  -- L'arbitrage du 2026-09-03 décide : « la suppression résilie ET REMBOURSE »
  -- : on résilie, on rembourse la période en cours, puis on supprime, EN UN
  -- SEUL GESTE, « aucun débit orphelin ». C'est ce que fait l'écran :
  -- `OrganizationPage` appelle `stripe-org-refund` (C-65) et n'enchaîne sur
  -- `delete_organization` QUE si le remboursement a réussi.
  --
  -- Cette garde-ci ne double pas ce parcours, elle le rend obligatoire. La RPC
  -- est la seule porte vers un DELETE sur `organizations` (aucune policy
  -- DELETE) : sans elle, un appel direct : devtools, script, futur écran
  -- distrait : supprimerait l'organisation en laissant l'abonnement courir.
  -- Un contrôle qui vit dans l'écran seul n'est pas un contrôle.
  --
  -- ⚠️ Elle ne se déclenche donc JAMAIS sur le parcours nominal : au moment où
  --    `delete_organization` est appelée, `stripe-org-refund` a déjà résilié,
  --    et le webhook a passé la ligne en `cancelled`. Une garde qui ne se
  --    déclenche jamais sur le chemin normal est exactement ce qu'on veut sur
  --    un chemin qui déplace de l'argent.
  --
  -- Sans elle : on supprimerait la ligne que le webhook Stripe vient mettre à
  -- jour, le prochain event tenterait un upsert sur une clé étrangère morte,
  -- et le client continuerait d'être débité pour une organisation qui n'existe
  -- plus.
  IF EXISTS (
    SELECT 1 FROM public.org_subscriptions
     WHERE org_id = p_org
       AND status IN ('active', 'trialing', 'past_due')
  ) THEN
    RAISE EXCEPTION 'org_has_active_subscription';
  END IF;

  DELETE FROM public.organizations WHERE id = p_org;
END;
$function$;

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
     AND NOT EXISTS (
       SELECT 1 FROM public.org_verified_domains d
         JOIN auth.users u ON d.domain = lower(split_part(u.email, '@', 2))
        WHERE d.org_id = p_org AND d.verified_at IS NOT NULL AND u.id = p_invitee
     ) THEN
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
     AND NOT EXISTS (
       SELECT 1 FROM public.org_verified_domains d
         JOIN auth.users u ON d.domain = lower(split_part(u.email, '@', 2))
        WHERE d.org_id = v_inv.org_id AND d.verified_at IS NOT NULL AND u.id = auth.uid()
     ) THEN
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

-- ── Places, à l'insertion ───────────────────────────────────────────
-- Sans session (clé de service, tâche planifiée), rien n'est contrôlé.
CREATE OR REPLACE FUNCTION public.enforce_org_seats()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN NEW;
  END IF;
  PERFORM 1 FROM public.organizations WHERE id = NEW.org_id FOR NO KEY UPDATE;
  IF NOT public.org_seats_allowed(NEW.org_id) THEN
    RAISE EXCEPTION 'seat_limit_reached';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_org_seats() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_org_seats ON public.organization_members;
CREATE TRIGGER trg_enforce_org_seats
  BEFORE INSERT ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_org_seats();
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p290.invalid' FROM unnest(ARRAY[A,B,C,S,J,K,X,Y]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p290.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P290','P290J',A);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES (O,A,'admin',NULL)
    ON CONFLICT (org_id,user_id) DO UPDATE SET role='admin';
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O2,'P290B','P290K',X);
  INSERT INTO public.organization_members(org_id,user_id,role) VALUES (O,B,'admin'),(O,C,'member'),(O,S,'member'),(O2,Y,'admin');
  UPDATE public.organization_members SET suspended_at=now() WHERE org_id=O AND user_id=S;
  INSERT INTO public.friends(user_id,name,email,friend_user_id) VALUES (B,'J','j@p290.invalid',J),(B,'K','k@p290.invalid',K);
  INSERT INTO public.org_invitations(id,org_id,inviter_id,invitee_id) VALUES (I1,O,B,J),(I2,O,S,K);
  INSERT INTO public.billing_flags(key,enabled) VALUES ('enterprise_seat_limit',true) ON CONFLICT (key) DO UPDATE SET enabled=true;
  INSERT INTO public.organization_join_requests(org_id,user_id) VALUES (O,Y);

  FOR r IN SELECT * FROM (VALUES
    (1, 'proprietaire : partir sans transmettre', A, $q$SELECT public.leave_organization(%9$L::uuid)$q$, 'owner_must_transfer', false),
    (2, 'proprietaire : retire par un admin', B, $q$SELECT public.remove_member(%9$L::uuid,%1$L::uuid)$q$, 'owner_must_transfer', false),
    (3, 'proprietaire : retire par le depart organise', B, $q$SELECT public.offboard_org_member(%9$L::uuid,%1$L::uuid)$q$, 'owner_must_transfer', false),
    (4, 'proprietaire : retrograde par un admin', B, $q$SELECT public.set_member_role(%9$L::uuid,%1$L::uuid,'member')$q$, 'owner_must_transfer', false),
    (5, 'propriete : vers un membre suspendu', A, $q$SELECT public.transfer_org_ownership(%9$L::uuid,%4$L::uuid)$q$, 'New owner must be a member', false),
    (6, 'propriete : vers un membre actif', A, $q$SELECT public.transfer_org_ownership(%9$L::uuid,%3$L::uuid)$q$, '1', false),
    (7, 'admin : partir', B, $q$SELECT public.leave_organization(%9$L::uuid)$q$, '1', false),
    (8, 'admin : se retrograder', B, $q$SELECT public.set_member_role(%9$L::uuid,%2$L::uuid,'member')$q$, '1', false),
    (9, 'admin : se suspendre par le depart organise', B, $q$SELECT public.offboard_org_member(%9$L::uuid,%2$L::uuid,p_mode=>'suspend')$q$, 'cannot_restrict_self', false),
    (10, 'admin : retirer un membre suspendu', B, $q$SELECT public.remove_member(%9$L::uuid,%4$L::uuid)$q$, '1', false),
    (11, 'ancienne organisation : le proprietaire parti la supprime', X, $q$SELECT public.delete_organization(%10$L::uuid)$q$, 'not_org_owner', false),
    (12, 'ancienne organisation : le proprietaire parti la transmet', X, $q$SELECT public.transfer_org_ownership(%10$L::uuid,%8$L::uuid)$q$, 'Only the owner can transfer', false),
    (13, 'ancienne organisation : seul admin actif, partir', Y, $q$SELECT public.leave_organization(%10$L::uuid)$q$, 'Transfer the admin role', false),
    (14, 'suppression par le proprietaire', A, $q$SELECT public.delete_organization(%9$L::uuid)$q$, '1', false),
    (15, 'invitation : normale', J, $q$SELECT public.respond_org_invitation(%11$L::uuid,true)$q$, '1', false),
    (16, 'invitation : inviteur suspendu', K, $q$SELECT public.respond_org_invitation(%12$L::uuid,true)$q$, 'inviter_no_longer_member', false),
    (17, NULL, NULL::uuid, $q$UPDATE public.organization_members SET role='admin', suspended_at=now() WHERE org_id=%9$L::uuid AND user_id=%2$L::uuid$q$, '1', true),
    (18, 'dernier admin actif : un admin suspendu ne compte pas', NULL::uuid, $q$SELECT 1 WHERE public.org_has_other_active_admin(%9$L::uuid,%1$L::uuid)$q$, '0', false),
    (19, NULL, NULL::uuid, $q$UPDATE public.organization_members SET suspended_at=NULL WHERE org_id=%9$L::uuid AND user_id=%2$L::uuid$q$, '1', true),
    (20, NULL, NULL::uuid, $q$INSERT INTO public.org_settings(org_id,invite_domain_only) VALUES (%9$L::uuid,true) ON CONFLICT (org_id) DO UPDATE SET invite_domain_only=true$q$, '1', true),
    (21, 'domaine impose : accepter hors domaine', J, $q$SELECT public.respond_org_invitation(%11$L::uuid,true)$q$, 'email_domain_not_allowed', false),
    (22, 'domaine impose : inviter hors domaine', B, $q$SELECT public.invite_friend_to_org(%9$L::uuid,%5$L::uuid)$q$, 'email_domain_not_allowed', false),
    (23, 'domaine impose : refuser reste possible', J, $q$SELECT public.respond_org_invitation(%11$L::uuid,false)$q$, '1', false),
    (24, NULL, NULL::uuid, $q$INSERT INTO public.org_verified_domains(org_id,domain) VALUES (%9$L::uuid,'p290.invalid')$q$, '1', true),
    (25, NULL, NULL::uuid, $q$UPDATE public.org_verified_domains SET verified_at=now() WHERE org_id=%9$L::uuid$q$, '1', true),
    (26, 'domaine verifie : accepter', J, $q$SELECT public.respond_org_invitation(%11$L::uuid,true)$q$, '1', true),
    (27, 'places : la sixieme est refusee a l insertion', A, $q$SELECT public.respond_join_request((SELECT id FROM public.organization_join_requests WHERE org_id=%9$L::uuid),true)$q$, 'seat_limit_reached', false),
    (28, 'anon ferme', NULL::uuid, $q$SELECT 1 WHERE has_function_privilege('anon','public.org_has_other_active_admin(uuid,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.org_has_other_active_admin(uuid,uuid)','EXECUTE') OR has_function_privilege('authenticated','public.enforce_org_seats()','EXECUTE')$q$, '0', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, B, C, S, J, K, X, Y, O, O2, I1, I2);
      GET DIAGNOSTICS n = ROW_COUNT;
      v_got := n::text;
      IF NOT r.garder THEN RAISE EXCEPTION 'ANNULE'; END IF;
    EXCEPTION
      WHEN insufficient_privilege THEN v_got := CASE WHEN SQLERRM LIKE '%row-level security%' THEN '42501' ELSE SQLERRM END;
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
