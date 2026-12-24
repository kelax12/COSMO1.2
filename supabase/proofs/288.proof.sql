-- Preuve de la mig. 288 (partages et demandes d'ami), acteur par acteur.
--
-- Même forme que `286.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : P propriétaire de T1 · D destinataire du partage · I inconnu, propriétaire de T2 · F ami de P.
--
-- Chaque cas s'exécute sous l'identité de l'acteur (NULL : hors session) et
-- annonce son issue : un nombre de lignes, ou le début du refus. Il est annulé
-- aussitôt, sauf « garder ». Un cas sans libellé prépare le suivant.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  P   constant uuid := '00000000-0000-0000-0000-0000000a0288';
  D   constant uuid := '00000000-0000-0000-0000-0000000b0288';
  I   constant uuid := '00000000-0000-0000-0000-0000000c0288';
  F   constant uuid := '00000000-0000-0000-0000-0000000d0288';
  T1  constant uuid := '10000000-0000-0000-0000-000000001288';
  T2  constant uuid := '10000000-0000-0000-0000-000000002288';
  T3  constant uuid := '10000000-0000-0000-0000-000000003288';
  S1  constant uuid := '10000000-0000-0000-0000-000000011288';
  S2  constant uuid := '10000000-0000-0000-0000-000000012288';
  A1  constant uuid := '10000000-0000-0000-0000-000000021288';
  A2  constant uuid := '10000000-0000-0000-0000-000000022288';
  r   record;
  v_got text;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 288 · Partage de tâches et demandes d'ami : qui écrit quelle colonne
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/288.proof.sql`.
--
--   · Un partage (`shared_tasks`) : seul le propriétaire de la tâche le modifie,
--     et il n'en change que le rôle. Tâche, destinataire et partageur sont figés.
--     L'acceptation appartient au destinataire, par `accept_shared_task`.
--   · Une demande d'ami naît « pending » ; expéditeur, destinataire et adresse
--     sont figés, l'adresse de l'expéditeur vient du compte. Retrouver un compte
--     par son adresse compte dans le quota de recherche (mig. 083).
--   · `remove_friendship` retire les deux lignes par IDENTIFIANT de compte, et
--     plus seulement par adresse : une adresse change.
--
-- Les gardes de colonnes ne visent que les rôles du client : les RPC DEFINER
-- (`accept_shared_task`, `claim_share_link`, `send_friend_request_by_username`)
-- s'exécutent sous le rôle propriétaire et ne sont pas concernées.
--
-- Ordre : libre, aucun changement de front. Idempotente.



-- ── Partages ────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "shared_tasks_update" ON public.shared_tasks;
CREATE POLICY "shared_tasks_update" ON public.shared_tasks FOR UPDATE
  USING ((SELECT auth.uid()) = shared_by AND public.owns_task(task_id))
  WITH CHECK ((SELECT auth.uid()) = shared_by AND public.owns_task(task_id));

CREATE OR REPLACE FUNCTION public.shared_task_client_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.accepted_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.task_id IS DISTINCT FROM OLD.task_id
     OR NEW.friend_id IS DISTINCT FROM OLD.friend_id
     OR NEW.shared_by IS DISTINCT FROM OLD.shared_by THEN
    RAISE EXCEPTION 'share_identity_immutable' USING ERRCODE = '42501';
  END IF;
  NEW.accepted_at := OLD.accepted_at;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.shared_task_client_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_shared_task_client_columns ON public.shared_tasks;
CREATE TRIGGER trg_shared_task_client_columns
  BEFORE INSERT OR UPDATE ON public.shared_tasks
  FOR EACH ROW EXECUTE FUNCTION public.shared_task_client_columns();

-- ── Demandes d'ami ──────────────────────────────────────────────────
DROP POLICY IF EXISTS "Senders can create requests" ON public.friend_requests;
CREATE POLICY "Senders can create requests" ON public.friend_requests FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = sender_id AND status = 'pending');

-- Le trigger reste INVOKER : il appelle cette fonction pour écrire le compteur.
-- Appelée directement, elle n'entame que le quota de l'appelant.
CREATE OR REPLACE FUNCTION public.count_friend_request_lookup()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL THEN
    PERFORM public.consume_email_lookup_quota(1);
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.count_friend_request_lookup() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.count_friend_request_lookup() TO authenticated;

-- « trg_a_ » : avant `trg_set_receiver_id` et `trg_set_sender_email`, qui
-- remplissent ensuite ce que le client n'a pas à fournir (ordre alphabétique).
CREATE OR REPLACE FUNCTION public.friend_request_client_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM public.count_friend_request_lookup();
    NEW.receiver_id := NULL;
    NEW.sender_email := NULL;
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.sender_id IS DISTINCT FROM OLD.sender_id
     OR NEW.receiver_id IS DISTINCT FROM OLD.receiver_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.sender_email IS DISTINCT FROM OLD.sender_email THEN
    RAISE EXCEPTION 'friend_request_identity_immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.friend_request_client_columns() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_a_friend_request_client_columns ON public.friend_requests;
CREATE TRIGGER trg_a_friend_request_client_columns
  BEFORE INSERT OR UPDATE ON public.friend_requests
  FOR EACH ROW EXECUTE FUNCTION public.friend_request_client_columns();

-- ── Retrait d'un ami ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.remove_friendship(p_friend_row_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_caller       uuid := (SELECT auth.uid());
  v_caller_email text;
  v_friend       uuid;
  v_friend_email text;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT f.friend_user_id, f.email INTO v_friend, v_friend_email
    FROM public.friends f
   WHERE f.id = p_friend_row_id AND f.user_id = v_caller;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Ligne ancienne, sans identifiant : l'adresse reste le seul lien.
  IF v_friend IS NULL THEN
    SELECT u.id INTO v_friend FROM auth.users u WHERE lower(u.email) = lower(v_friend_email);
  END IF;
  SELECT u.email INTO v_caller_email FROM auth.users u WHERE u.id = v_caller;

  DELETE FROM public.friends WHERE id = p_friend_row_id AND user_id = v_caller;

  DELETE FROM public.friends f
   WHERE f.user_id = v_friend
     AND f.user_id <> v_caller
     AND (f.friend_user_id = v_caller
       OR (f.friend_user_id IS NULL AND lower(f.email) = lower(v_caller_email)));
END;
$function$;
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p288.invalid' FROM unnest(ARRAY[P,D,I,F]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p288.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.tasks(id,user_id,name) VALUES (T1,P,'T1'),(T2,I,'T2'),(T3,P,'T3');
  INSERT INTO public.friends(id,user_id,name,email,friend_user_id) VALUES
    (A1,P,'F','ancienne@p288.invalid',F),(A2,F,'P','autre@p288.invalid',P),
    (gen_random_uuid(),I,'D','d@p288.invalid',D),(gen_random_uuid(),P,'D','dd@p288.invalid',D);
  INSERT INTO public.shared_tasks(id,task_id,friend_id,shared_by,role) VALUES (S1,T1,D,P,'viewer'),(S2,T2,D,I,'viewer');

  FOR r IN SELECT * FROM (VALUES
    (1, 'partage : le proprietaire change le role', P, $q$UPDATE public.shared_tasks SET role='editor' WHERE id=%8$L::uuid$q$, '1', false),
    (2, 'partage : reecriture du client (upsert)', P, $q$INSERT INTO public.shared_tasks(task_id,friend_id,shared_by,role) VALUES (%5$L::uuid,%2$L::uuid,%1$L::uuid,'editor') ON CONFLICT (task_id,friend_id) DO UPDATE SET task_id=EXCLUDED.task_id, friend_id=EXCLUDED.friend_id, shared_by=EXCLUDED.shared_by, role=EXCLUDED.role$q$, '1', false),
    (3, 'partage : pointer la tache d un autre', I, $q$UPDATE public.shared_tasks SET task_id=%5$L::uuid, friend_id=%3$L::uuid, accepted_at=now() WHERE id=%9$L::uuid$q$, 'share_identity_immutable', false),
    (4, 'partage : changer de destinataire', P, $q$UPDATE public.shared_tasks SET friend_id=%4$L::uuid WHERE id=%8$L::uuid$q$, 'share_identity_immutable', false),
    (5, 'partage : accepter a la place du destinataire', P, $q$UPDATE public.shared_tasks SET accepted_at=now() WHERE id=%8$L::uuid$q$, '1', true),
    (6, 'partage : reste a accepter', NULL::uuid, $q$SELECT 1 FROM public.shared_tasks WHERE id=%8$L::uuid AND accepted_at IS NULL$q$, '1', false),
    (7, 'partage : cree deja accepte', P, $q$INSERT INTO public.shared_tasks(task_id,friend_id,shared_by,role,accepted_at) VALUES (%7$L::uuid,%2$L::uuid,%1$L::uuid,'viewer',now())$q$, '1', true),
    (8, 'partage : ne en attente', NULL::uuid, $q$SELECT 1 FROM public.shared_tasks WHERE task_id=%7$L::uuid AND accepted_at IS NULL$q$, '1', false),
    (9, 'partage : tache invisible avant acceptation', D, $q$SELECT 1 FROM public.tasks WHERE id=%5$L::uuid$q$, '0', false),
    (10, 'partage : le destinataire accepte', D, $q$SELECT public.accept_shared_task(%5$L::uuid)$q$, '1', true),
    (11, 'partage : tache visible apres acceptation', D, $q$SELECT 1 FROM public.tasks WHERE id=%5$L::uuid$q$, '1', false),
    (12, 'demande : nee acceptee', I, $q$INSERT INTO public.friend_requests(email,sender_id,status) VALUES ('p@p288.invalid',%3$L::uuid,'accepted')$q$, '42501', false),
    (13, 'demande : normale, adresse et destinataire fournis', I, $q$INSERT INTO public.friend_requests(email,sender_id,status,sender_email,receiver_id) VALUES ((SELECT 'u'||right(%4$L::uuid::text,8)||'@p288.invalid'),%3$L::uuid,'pending','faux@p288.invalid',%1$L::uuid) RETURNING 1$q$, '1', true),
    (14, 'demande : expediteur et destinataire viennent des comptes', NULL::uuid, $q$SELECT 1 FROM public.friend_requests WHERE sender_id=%3$L::uuid AND receiver_id=%4$L::uuid AND sender_email='u'||right(%3$L::uuid::text,8)||'@p288.invalid'$q$, '1', false),
    (15, 'demande : la recherche d adresse est comptee', NULL::uuid, $q$SELECT 1 FROM public.email_lookup_quota WHERE user_id=%3$L::uuid AND lookups_in_window=1$q$, '1', false),
    (16, 'demande : le destinataire en change l expediteur', F, $q$UPDATE public.friend_requests SET sender_id=%1$L::uuid, status='rejected' WHERE sender_id=%3$L::uuid$q$, 'friend_request_identity_immutable', false),
    (17, 'demande : le destinataire refuse', F, $q$UPDATE public.friend_requests SET status='rejected' WHERE sender_id=%3$L::uuid$q$, '1', false),
    (18, 'demande : le destinataire accepte par la RPC', F, $q$SELECT public.accept_friend_request_v2((SELECT id FROM public.friend_requests WHERE sender_id=%3$L::uuid))$q$, '1', false),
    (19, 'ami : retrait', P, $q$SELECT public.remove_friendship(%10$L::uuid)$q$, '1', true),
    (20, 'ami : les deux lignes sont parties', NULL::uuid, $q$SELECT 1 FROM public.friends WHERE id IN (%10$L::uuid,%11$L::uuid)$q$, '0', false),
    (21, 'ami : les autres amis restent', NULL::uuid, $q$SELECT 1 FROM public.friends WHERE user_id=%1$L::uuid$q$, '1', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, P, D, I, F, T1, T2, T3, S1, S2, A1, A2);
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
