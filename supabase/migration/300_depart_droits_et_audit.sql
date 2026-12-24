-- ═══════════════════════════════════════════════════════════════════
-- 300 · Départ d'un membre : ses droits partent, son compte peut s'effacer
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175341), relue au catalogue.
--
-- Preuve : `supabase/proofs/300.proof.sql`.
--
--   · `write_org_audit` note une personne seulement si son compte existe encore.
--     La suppression d'un compte emporte ses droits et ses équipes, et chaque
--     ligne emportée citait au journal un compte déjà effacé : tout échouait.
--   · Les droits réglés au nom d'une personne partent avec son appartenance.
--     Ils restaient, et revenaient tels quels si elle rejoignait de nouveau.
--
-- Échoue si des droits visent une personne qui n'est plus membre : les retirer
-- d'abord. Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.write_org_audit(
  p_org uuid, p_action text, p_target_type text, p_target_id uuid, p_target_user uuid, p_meta jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  INSERT INTO public.org_audit_log (org_id, actor_id, action, target_type, target_id, target_user_id, meta)
  SELECT p_org, (SELECT u.id FROM auth.users u WHERE u.id = auth.uid()), p_action, p_target_type, p_target_id,
         (SELECT u.id FROM auth.users u WHERE u.id = p_target_user), p_meta
   WHERE EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org);
$function$;

-- Même clé que `org_member_roles` et `org_absences`.
ALTER TABLE public.org_member_permissions
  DROP CONSTRAINT IF EXISTS org_member_permissions_member_fkey;
ALTER TABLE public.org_member_permissions
  ADD CONSTRAINT org_member_permissions_member_fkey
  FOREIGN KEY (org_id, user_id) REFERENCES public.organization_members (org_id, user_id) ON DELETE CASCADE;

COMMIT;
