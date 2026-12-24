-- ═══════════════════════════════════════════════════════════════════
-- 288 · Partage de tâches et demandes d'ami : qui écrit quelle colonne
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020254), relue au catalogue.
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

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
