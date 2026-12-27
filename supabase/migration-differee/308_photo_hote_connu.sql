-- ═══════════════════════════════════════════════════════════════════
-- 308 · Photo d'une demande d'ami ou d'un lien de partage : mêmes adresses que le profil
-- ═══════════════════════════════════════════════════════════════════
--
-- Écrite, pas encore en production (`supabase/migration-differee/`).
-- Preuve : `supabase/proofs/308.proof.sql`.
--
-- Les deux fonctions rendent la photo du profil, sinon celle du compte. La seconde
-- passe maintenant par `is_allowed_avatar_url`, comme la colonne du profil.
-- Idempotente. Droits d'exécution conservés (`CREATE OR REPLACE`).

BEGIN;

SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.get_incoming_request_senders() RETURNS TABLE(request_id uuid, sender_id uuid, avatar_url text, display_name text)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT
    fr.id,
    u.id,
    COALESCE(p.avatar_url,
      CASE WHEN public.is_allowed_avatar_url(u.raw_user_meta_data->>'avatar_url') THEN u.raw_user_meta_data->>'avatar_url' END,
      CASE WHEN public.is_allowed_avatar_url(u.raw_user_meta_data->>'picture') THEN u.raw_user_meta_data->>'picture' END),
    COALESCE(p.display_name, u.raw_user_meta_data->>'name', u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1))
  FROM public.friend_requests fr
  JOIN auth.users u ON u.id = fr.sender_id
  LEFT JOIN public.profiles p ON p.id = fr.sender_id
  WHERE fr.receiver_id = auth.uid()
    AND fr.status = 'pending';
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_share_link(p_token uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_link            public.share_links;
  v_claimer         UUID;
  v_task_name       TEXT;
  v_owner_user      RECORD;
  v_claimer_user    RECORD;
  v_owner_display   TEXT;
  v_claimer_display TEXT;
  v_owner_avatar    TEXT;
  v_existing        public.shared_tasks;
BEGIN
  v_claimer := auth.uid();
  IF v_claimer IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_link FROM public.share_links WHERE id = p_token;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_link' USING ERRCODE = 'P0001';
  END IF;
  IF v_link.expires_at < NOW() THEN
    RAISE EXCEPTION 'expired_link' USING ERRCODE = 'P0001';
  END IF;
  IF v_link.owner_id = v_claimer THEN
    RAISE EXCEPTION 'own_link' USING ERRCODE = 'P0001';
  END IF;

  SELECT name INTO v_task_name FROM public.tasks WHERE id = v_link.task_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_link' USING ERRCODE = 'P0001';
  END IF;

  SELECT id, email, raw_user_meta_data INTO v_owner_user
    FROM auth.users WHERE id = v_link.owner_id;
  SELECT id, email, raw_user_meta_data INTO v_claimer_user
    FROM auth.users WHERE id = v_claimer;

  v_owner_display := COALESCE(
    public.sanitize_display_name(v_owner_user.raw_user_meta_data->>'name'),
    split_part(v_owner_user.email, '@', 1)
  );
  v_claimer_display := COALESCE(
    public.sanitize_display_name(v_claimer_user.raw_user_meta_data->>'name'),
    split_part(v_claimer_user.email, '@', 1)
  );

  -- Avatar du propriétaire (source publique = profiles ; fallback metadata).
  SELECT avatar_url INTO v_owner_avatar FROM public.profiles WHERE id = v_link.owner_id;
  IF v_owner_avatar IS NULL
     AND public.is_allowed_avatar_url(v_owner_user.raw_user_meta_data->>'avatar_url') THEN
    v_owner_avatar := v_owner_user.raw_user_meta_data->>'avatar_url';
  END IF;

  INSERT INTO public.friends (user_id, name, email, friend_user_id)
  VALUES (v_claimer, v_owner_display, v_owner_user.email, v_link.owner_id)
  ON CONFLICT (user_id, email) DO UPDATE
    SET name = EXCLUDED.name,
        friend_user_id = EXCLUDED.friend_user_id;

  INSERT INTO public.friends (user_id, name, email, friend_user_id)
  VALUES (v_link.owner_id, v_claimer_display, v_claimer_user.email, v_claimer)
  ON CONFLICT (user_id, email) DO UPDATE
    SET name = EXCLUDED.name,
        friend_user_id = EXCLUDED.friend_user_id;

  UPDATE public.friend_requests SET status = 'accepted'
  WHERE status = 'pending'
    AND ((sender_id = v_link.owner_id AND receiver_id = v_claimer)
      OR (sender_id = v_claimer AND receiver_id = v_link.owner_id));

  SELECT * INTO v_existing FROM public.shared_tasks
  WHERE task_id = v_link.task_id AND friend_id = v_claimer;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'task_id', v_link.task_id,
      'task_name', v_task_name,
      'owner_name', v_owner_display,
      'owner_avatar', v_owner_avatar,
      'already_accepted', v_existing.accepted_at IS NOT NULL
    );
  END IF;

  INSERT INTO public.shared_tasks (task_id, friend_id, shared_by, role)
  VALUES (v_link.task_id, v_claimer, v_link.owner_id, 'editor');

  RETURN jsonb_build_object(
    'task_id', v_link.task_id,
    'task_name', v_task_name,
    'owner_name', v_owner_display,
    'owner_avatar', v_owner_avatar,
    'already_accepted', false
  );
END;
$$;

COMMIT;
