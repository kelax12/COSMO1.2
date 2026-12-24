-- Preuve de la mig. 287 (un seul rôle par personne).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A propriétaire · M membre (deux rôles avant) · N membre sans rôle · Z arrive avec le rôle par défaut.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0287';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0287';
  N   constant uuid := '00000000-0000-0000-0000-0000000c0287';
  Z   constant uuid := '00000000-0000-0000-0000-0000000d0287';
  O   constant uuid := '10000000-0000-0000-0000-000000000287';
  R1  constant uuid := '20000000-0000-0000-0000-000000000287';
  R2  constant uuid := '20000000-0000-0000-0000-000000001287';
  r   record;
  v_got text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (Z, 'z@p287.invalid');
  INSERT INTO auth.users (id, email) SELECT u, 'u' || right(u::text, 8) || '@p287.invalid' FROM unnest(ARRAY[A, M, N]) u;
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 287', A, 'PRF287AA');
  INSERT INTO public.organization_members (org_id, user_id, role, manager_id, joined_at)
    SELECT O, u, CASE WHEN u = A THEN 'admin' ELSE 'member' END, CASE WHEN u = A THEN NULL ELSE A END, now() - interval '1 day' FROM unnest(ARRAY[A, M, N]) u
    ON CONFLICT DO NOTHING;
  ALTER TABLE public.org_member_roles DROP CONSTRAINT IF EXISTS org_member_roles_one_per_member;
  INSERT INTO public.org_roles (id, org_id, name, color) VALUES (R1, O, 'Un', '#3b82f6'), (R2, O, 'Deux', '#ef4444');
  INSERT INTO public.org_member_roles (org_id, role_id, user_id, starts_at, ends_at) VALUES
    (O, R1, M, now() - interval '2 days', NULL), (O, R2, M, now() - interval '1 day', now() - interval '1 hour');

  EXECUTE $mig$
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

$mig$;


  FOR r IN SELECT * FROM (VALUES
    (1, 'cumul : le role encore actif reste seul', NULL::uuid, $q$SELECT string_agg(role_id::text, ',') FROM public.org_member_roles WHERE user_id = %2$L$q$, '20000000-0000-0000-0000-000000000287', false),
    (2, 'admin : changer le role', A, $q$SELECT public.set_org_member_role(%5$L, %7$L, %2$L, NULL)$q$, '', true),
    (3, 'un seul role, le nouveau', NULL::uuid, $q$SELECT string_agg(role_id::text, ',') FROM public.org_member_roles WHERE user_id = %2$L$q$, '20000000-0000-0000-0000-000000001287', false),
    (4, 'admin : donner un premier role', A, $q$SELECT public.set_org_member_role(%5$L, %6$L, %3$L, now() + interval '3 days')$q$, '', true),
    (5, 'admin : rejouer ne double rien', A, $q$SELECT public.set_org_member_role(%5$L, %6$L, %3$L, NULL)$q$, '', true),
    (6, 'date de fin mise a jour', NULL::uuid, $q$SELECT count(*) FILTER (WHERE ends_at IS NULL) || '/' || count(*) FROM public.org_member_roles WHERE user_id = %3$L$q$, '1/1', false),
    (7, 'membre : se donner un role', N, $q$SELECT public.set_org_member_role(%5$L, %7$L, %3$L, NULL)$q$, 'new row violates row-level security', false),
    (8, 'membre : retirer le role d un autre reste sans effet', N, $q$WITH x AS (DELETE FROM public.org_member_roles WHERE user_id = %2$L RETURNING 1) SELECT count(*) FROM x$q$, '0', false),
    (9, 'cumul refuse a l insertion directe', A, $q$INSERT INTO public.org_member_roles (org_id, role_id, user_id) VALUES (%5$L, %6$L, %2$L) RETURNING 1$q$, 'duplicate key value violates unique constraint "org_member_roles_one_per_member"', false),
    (10, NULL, NULL::uuid, $q$INSERT INTO public.org_settings (org_id, default_role_id) VALUES (%5$L, %6$L) ON CONFLICT (org_id) DO UPDATE SET default_role_id = EXCLUDED.default_role_id RETURNING 1$q$, '1', true),
    (11, 'arrivee : role par defaut pose', NULL::uuid, $q$INSERT INTO public.organization_members (org_id, user_id, role) VALUES (%5$L, %4$L, 'member') RETURNING 1$q$, '1', true),
    (12, 'arrivee : un seul role', NULL::uuid, $q$SELECT count(*) FROM public.org_member_roles WHERE user_id = %4$L$q$, '1', false),
    (13, 'anon ferme', NULL::uuid, $q$SELECT has_function_privilege('anon', 'public.set_org_member_role(uuid,uuid,uuid,timestamptz)', 'EXECUTE')$q$, 'false', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, M, N, Z, O, R1, R2) INTO v_got;
      IF NOT r.garder THEN RAISE EXCEPTION 'ANNULE'; END IF;
    EXCEPTION
      WHEN OTHERS THEN IF SQLERRM <> 'ANNULE' THEN v_got := SQLERRM; END IF;
    END;
    EXECUTE 'RESET ROLE';
    IF COALESCE(v_got, 'NUL') = r.attendu OR (length(r.attendu) > 5 AND starts_with(v_got, r.attendu)) THEN
      IF r.cas IS NOT NULL THEN res := res || format('ok %s %s', lpad(r.rang::text, 2, '0'), r.cas); END IF;
    ELSE
      ko := ko + 1;
      res := res || format('ECHEC %s %s : %s', lpad(r.rang::text, 2, '0'), COALESCE(r.cas, 'preparation'), COALESCE(v_got, 'NUL'));
    END IF;
  END LOOP;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
