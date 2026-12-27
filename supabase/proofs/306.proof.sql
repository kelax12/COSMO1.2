-- Preuve de la mig. 306 (tâche mensuelle : le jour d'origine survit aux mois courts).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0306';
  r   jsonb;
  d   smallint;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (A, 'a306@p306.invalid');
  EXECUTE $mig$
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence_day smallint;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_recurrence_day_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_recurrence_day_check
  CHECK (recurrence_day IS NULL OR recurrence_day BETWEEN 1 AND 31);
COMMENT ON COLUMN public.tasks.recurrence_day IS 'Jour du mois visé par une tâche mensuelle (31, même quand l''occurrence tombe le 28 février). NULL : le jour de due_date.';

-- Une date ou un rythme choisis à la main font le nouveau jour visé.
CREATE OR REPLACE FUNCTION public.reset_task_recurrence_day() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
BEGIN
  IF NEW.due_date IS DISTINCT FROM OLD.due_date OR NEW.recurrence IS DISTINCT FROM OLD.recurrence THEN
    NEW.recurrence_day := NULL;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.reset_task_recurrence_day() FROM PUBLIC, anon;

DROP TRIGGER IF EXISTS trg_tasks_recurrence_day ON public.tasks;
CREATE TRIGGER trg_tasks_recurrence_day BEFORE UPDATE OF due_date, recurrence ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.reset_task_recurrence_day();

CREATE OR REPLACE FUNCTION public.toggle_task_complete_v2(p_task_id uuid, p_next_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_row   public.tasks;
  v_child public.tasks;
  v_next   date;
  v_last   int;   -- dernier jour du mois de la prochaine occurrence
  v_from   int;
  v_wanted int;   -- jour du mois visé, gardé quand le mois est trop court
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 215 : plus de filtre `user_id = auth.uid()` ; la RLS UPDATE décide
  -- (propriétaire, ou ami « editor » ayant accepté).
  UPDATE public.tasks
  SET
    completed = NOT COALESCE(completed, false),
    completed_at = CASE
      WHEN NOT COALESCE(completed, false) THEN NOW()
      ELSE NULL
    END
  WHERE id = p_task_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF v_row.completed
     AND COALESCE(v_row.recurrence, 'none') <> 'none'
     AND p_next_deadline IS NOT NULL
     AND v_row.user_id = auth.uid()  -- 215 : l'occurrence suivante reste au propriétaire
  THEN
    v_next := public.echeance_jour(p_next_deadline);  -- 251 : le jour, plus l'instant
    -- 306 : miroir de `anchorMonthly` (src/modules/tasks/recurrence.ts).
    IF v_row.recurrence = 'monthly' AND v_row.due_date IS NOT NULL THEN
      v_from := extract(day FROM v_row.due_date);
      v_last := extract(day FROM date_trunc('month', v_next::timestamp) + interval '1 month - 1 day');
      IF extract(day FROM v_next) = LEAST(v_from, v_last) THEN
        v_wanted := GREATEST(COALESCE(v_row.recurrence_day, v_from), v_from);
        v_next := date_trunc('month', v_next::timestamp)::date + LEAST(v_wanted, v_last) - 1;
      END IF;
    END IF;

    INSERT INTO public.tasks (
      user_id, name, description, priority, category, due_date,
      estimated_time, bookmarked, completed, subtasks, kr_id, recurrence,
      recurrence_parent_id, recurrence_day
    )
    VALUES (
      v_row.user_id,
      v_row.name,
      v_row.description,
      v_row.priority,
      v_row.category,
      v_next,
      v_row.estimated_time,
      v_row.bookmarked,
      false,
      COALESCE((
        SELECT jsonb_agg(jsonb_set(elem, '{completed}', 'false'::jsonb))
        FROM jsonb_array_elements(COALESCE(v_row.subtasks, '[]'::jsonb)) AS elem
      ), '[]'::jsonb),
      v_row.kr_id,
      v_row.recurrence,
      v_row.id,
      v_wanted
    )
    ON CONFLICT (recurrence_parent_id) WHERE recurrence_parent_id IS NOT NULL
    DO NOTHING
    RETURNING * INTO v_child;

  ELSIF NOT v_row.completed THEN
    DELETE FROM public.tasks c
    WHERE c.recurrence_parent_id = v_row.id
      AND c.user_id = auth.uid()
      AND c.completed = false
      AND c.updated_at <= c.created_at + interval '1 second';

    UPDATE public.tasks c
    SET recurrence_parent_id = NULL
    WHERE c.recurrence_parent_id = v_row.id
      AND c.user_id = auth.uid();
  END IF;

  RETURN jsonb_build_object(
    'task',    to_jsonb(v_row),
    'spawned', CASE WHEN v_child.id IS NULL THEN NULL ELSE to_jsonb(v_child) END
  );
END;
$$;
$mig$;

  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', A, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  INSERT INTO public.tasks (user_id, name, priority, estimated_time, due_date, recurrence)
  VALUES (A, 'Loyer', 3, 10, '2027-01-31', 'monthly');
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-02-28T00:00:00Z');
  IF r -> 'spawned' ->> 'due_date' = '2027-02-28' AND r -> 'spawned' ->> 'recurrence_day' = '31' THEN res := res || 'ok 01 31 janvier vers 2027-02-28'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || COALESCE((r -> 'spawned' ->> 'due_date')::text, 'null')); END IF;
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-03-28T00:00:00Z');
  IF r -> 'spawned' ->> 'due_date' = '2027-03-31' AND r -> 'spawned' ->> 'recurrence_day' = '31' THEN res := res || 'ok 02 28 fevrier vers 2027-03-31'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || COALESCE((r -> 'spawned' ->> 'due_date')::text, 'null')); END IF;
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-04-30T00:00:00Z');
  IF r -> 'spawned' ->> 'due_date' = '2027-04-30' AND r -> 'spawned' ->> 'recurrence_day' = '31' THEN res := res || 'ok 03 31 mars vers 2027-04-30'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || COALESCE((r -> 'spawned' ->> 'due_date')::text, 'null')); END IF;
  -- 04 · recalée sur un autre jour (tâche en retard) : la date du client, sans ancre
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-07-12T00:00:00Z');
  IF r -> 'spawned' ->> 'due_date' = '2027-07-12' AND r -> 'spawned' ->> 'recurrence_day' IS NULL THEN res := res || 'ok 04 recalee'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || COALESCE((r -> 'spawned')::text, 'null')); END IF;
  -- 05 · une date choisie à la main efface l'ancre
  UPDATE public.tasks SET due_date = '2027-01-31' WHERE user_id = A AND NOT completed;
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-02-28T00:00:00Z');
  UPDATE public.tasks SET due_date = '2027-03-10' WHERE user_id = A AND NOT completed RETURNING recurrence_day INTO d;
  IF d IS NULL THEN res := res || 'ok 05 date choisie'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || COALESCE((d)::text, 'null')); END IF;
  -- 06 · une tâche hebdomadaire n'est pas ancrée
  UPDATE public.tasks SET recurrence = 'weekly' WHERE user_id = A AND NOT completed;
  r := public.toggle_task_complete_v2((SELECT id FROM public.tasks WHERE user_id = A AND NOT completed), '2027-03-17T00:00:00Z');
  IF r -> 'spawned' ->> 'due_date' = '2027-03-17' AND r -> 'spawned' ->> 'recurrence_day' IS NULL THEN res := res || 'ok 06 hebdomadaire'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 06 ' || COALESCE((r -> 'spawned')::text, 'null')); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
