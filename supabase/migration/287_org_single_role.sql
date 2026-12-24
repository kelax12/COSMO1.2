-- ═══════════════════════════════════════════════════════════════════
-- Migration 287 : un seul rôle par personne
-- Appliquée le 2026-12-24 (ledger 20261224175331), relue au catalogue.
--
-- Preuve : `supabase/proofs/287.proof.sql`. Décision d'Axel : une personne est
-- Administrateur, Membre, ou porte UN rôle de l'organisation.
--
-- ⚠️ DESTRUCTIF : une personne qui cumule plusieurs rôles ne garde que le
-- dernier attribué encore actif. Compter avant d'appliquer :
--   select org_id, user_id, count(*) from public.org_member_roles
--    group by 1, 2 having count(*) > 1;
--
-- Le remplacement passe par `set_org_member_role`, en une transaction : un
-- échec ne laisse jamais la personne retombée sur « Membre ». Le front s'en
-- passe tant qu'elle n'existe pas. INVOKER : les policies et le trigger de
-- `org_member_roles` (droit `role.manage`, jamais un admin) restent les gardes.
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

DELETE FROM public.org_member_roles
 WHERE id IN (
   SELECT id FROM (
     SELECT id, row_number() OVER (
              PARTITION BY org_id, user_id
              ORDER BY (ends_at IS NULL OR ends_at > now()) DESC, starts_at DESC, id
            ) AS rang
       FROM public.org_member_roles
   ) ranked
   WHERE rang > 1
 );

ALTER TABLE public.org_member_roles
  DROP CONSTRAINT IF EXISTS org_member_roles_one_per_member;
ALTER TABLE public.org_member_roles
  ADD CONSTRAINT org_member_roles_one_per_member UNIQUE (org_id, user_id);

CREATE OR REPLACE FUNCTION public.set_org_member_role(p_org uuid, p_role uuid, p_user uuid, p_ends_at timestamptz)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO ''
AS $function$
BEGIN
  DELETE FROM public.org_member_roles
   WHERE org_id = p_org AND user_id = p_user AND role_id <> p_role;
  INSERT INTO public.org_member_roles (org_id, role_id, user_id, starts_at, ends_at)
  VALUES (p_org, p_role, p_user, now(), p_ends_at)
  ON CONFLICT (role_id, user_id) DO UPDATE SET starts_at = now(), ends_at = EXCLUDED.ends_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_org_member_role(uuid, uuid, uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_org_member_role(uuid, uuid, uuid, timestamptz) TO authenticated;

-- Le rôle par défaut ne s'ajoute jamais à un rôle déjà porté.
CREATE OR REPLACE FUNCTION public.assign_default_org_role() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $function$
DECLARE
  v_role uuid;
BEGIN
  -- Un admin détient tout : jamais de rôle sur lui (enforce_org_member_role_write).
  IF NEW.role = 'admin' THEN
    RETURN NEW;
  END IF;
  SELECT s.default_role_id INTO v_role FROM public.org_settings s WHERE s.org_id = NEW.org_id;
  IF v_role IS NOT NULL THEN
    INSERT INTO public.org_member_roles (org_id, role_id, user_id, starts_at, ends_at)
    VALUES (NEW.org_id, v_role, NEW.user_id, now(), NULL)
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;

COMMIT;
