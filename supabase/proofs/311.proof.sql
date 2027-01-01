-- Preuve de la mig. 311 (archiver une tâche : colonne lue par les RPC, propriétaire seul).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0311';
  B   constant uuid := '00000000-0000-0000-0000-0000000b0311';
  X   constant uuid := '00000000-0000-0000-0000-0000000c0311';
  T1  constant uuid := '00000000-0000-0000-0000-0000000d0311';
  nb  int;
  msg text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (A, 'a311@p311.invalid'), (B, 'b311@p311.invalid'), (X, 'x311@p311.invalid');
  EXECUTE $mig$
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS archived_at timestamptz;
COMMENT ON COLUMN public.tasks.archived_at IS 'Instant d''archivage. NULL : la tâche est dans les listes. Une tâche archivée non terminée n''est plus à faire.';

CREATE INDEX IF NOT EXISTS idx_tasks_user_archived ON public.tasks (user_id) WHERE archived_at IS NOT NULL;

-- Archiver retire la tâche de tous ceux qui la partagent : au propriétaire seul.
CREATE OR REPLACE FUNCTION public.task_archive_owner_only() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.archived_at IS DISTINCT FROM OLD.archived_at
     AND OLD.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'archive_owner_only' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.task_archive_owner_only() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_archive_owner_only ON public.tasks;
CREATE TRIGGER tasks_archive_owner_only BEFORE UPDATE OF archived_at ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.task_archive_owner_only();
$mig$;
  INSERT INTO public.tasks (id, user_id, name, priority, estimated_time) VALUES (T1, A, 'Tâche 311', 3, 10);
  INSERT INTO public.shared_tasks (task_id, friend_id, role, accepted_at) VALUES (T1, B, 'editor', now());

  -- 01 : l'ami éditeur n'archive pas.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', B, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  msg := '';
  BEGIN
    UPDATE public.tasks SET archived_at = now() WHERE id = T1;
  EXCEPTION WHEN OTHERS THEN msg := SQLERRM;
  END;
  RESET ROLE;
  IF msg = 'archive_owner_only' THEN res := res || 'ok 01'::text; ELSE ko := ko + 1; res := res || ('ECHEC 01 ' || msg); END IF;

  -- 02 : le même ami modifie toujours le reste.
  SET LOCAL ROLE authenticated;
  UPDATE public.tasks SET bookmarked = true WHERE id = T1;
  GET DIAGNOSTICS nb = ROW_COUNT;
  RESET ROLE;
  IF nb = 1 THEN res := res || 'ok 02'::text; ELSE ko := ko + 1; res := res || 'ECHEC 02'::text; END IF;

  -- 03 : un tiers ne touche aucune ligne.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', X, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.tasks SET archived_at = now() WHERE id = T1;
  GET DIAGNOSTICS nb = ROW_COUNT;
  RESET ROLE;
  IF nb = 0 THEN res := res || 'ok 03'::text; ELSE ko := ko + 1; res := res || 'ECHEC 03'::text; END IF;

  -- 04 : le propriétaire archive, la RPC rend la colonne.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.tasks SET archived_at = now() WHERE id = T1;
  SELECT count(*) INTO nb FROM public.get_my_tasks() g WHERE g.id = T1 AND g.archived_at IS NOT NULL;
  RESET ROLE;
  IF nb = 1 THEN res := res || 'ok 04'::text; ELSE ko := ko + 1; res := res || 'ECHEC 04'::text; END IF;

  -- 05 : il la désarchive.
  SET LOCAL ROLE authenticated;
  UPDATE public.tasks SET archived_at = NULL WHERE id = T1;
  SELECT count(*) INTO nb FROM public.get_my_tasks() g WHERE g.id = T1 AND g.archived_at IS NULL;
  RESET ROLE;
  IF nb = 1 THEN res := res || 'ok 05'::text; ELSE ko := ko + 1; res := res || 'ECHEC 05'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' ');
END;
$proof$;
