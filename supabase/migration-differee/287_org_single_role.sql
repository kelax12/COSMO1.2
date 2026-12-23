-- ═══════════════════════════════════════════════════════════════════
-- Migration 287 : un seul rôle par personne
--
-- DIFFÉRÉE : écrite, pas appliquée. Décision d'Axel : une personne est
-- Administrateur, Membre, ou porte UN rôle de l'organisation.
--
-- ⚠️ DESTRUCTIF : une personne qui cumule plusieurs rôles ne garde que le
-- dernier attribué encore actif. Compter avant d'appliquer :
--   select org_id, user_id, count(*) from public.org_member_roles
--    group by 1, 2 having count(*) > 1;
--
-- Le front attribue en retirant d'abord les autres rôles : il marche avant
-- comme après. La contrainte ferme la porte à un appel direct.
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
  ADD CONSTRAINT org_member_roles_one_per_member UNIQUE (org_id, user_id);

COMMIT;
