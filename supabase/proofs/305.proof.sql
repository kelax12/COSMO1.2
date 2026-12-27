-- Preuve de la mig. 305 (exceptions d'un événement récurrent : par jour ou par occurrence).
--
-- Bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), jamais
-- joué en production.   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  a   int;
  b   int;
  c   int;
BEGIN
  EXECUTE $mig$
CREATE OR REPLACE FUNCTION public._weekly_stats(p_user uuid, p_now timestamp with time zone) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  WITH w AS (
    SELECT p_now - interval '7 days' AS w_from, p_now AS w_to,
           (p_now - interval '6 days')::date AS d_from, p_now::date AS d_to
  ),
  hab_days AS (
    SELECT h.id, g.d::date AS d,
           EXISTS (SELECT 1 FROM public.habit_completions c
                    WHERE c.habit_id = h.id AND c.day = g.d::date) AS done
      FROM public.habits h
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(GREATEST(w.d_from, h.created_at::date), w.d_to, interval '1 day') AS g(d)
     WHERE h.user_id = p_user
       AND public.habit_day_scheduled(h.scheduled_days, h.schedule_history, g.d::date)
  ),
  occ AS (
    -- Événement simple
    SELECT e.end_time - e.start_time AS dur
      FROM public.events e, w
     WHERE e.user_id = p_user AND e.recurrence = 'none'
       AND e.start_time >= w.w_from AND e.start_time <= w.w_to
    UNION ALL
    -- Récurrent : occurrences start + k pas, dans la fenêtre
    SELECT e.end_time - e.start_time
      FROM public.events e
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(
        e.start_time + (GREATEST(0, ceil(extract(epoch FROM (w.w_from - e.start_time))
                                         / (86400 * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END)))
                        * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END) * interval '1 day',
        w.w_to,
        CASE e.recurrence WHEN 'weekly' THEN interval '7 days' ELSE interval '1 day' END
      ) AS o(s)
     WHERE e.user_id = p_user
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND NOT (e.recurrence = 'custom' AND cardinality(e.recurrence_days) = 0)
       AND (e.recurrence <> 'custom' OR extract(dow FROM o.s)::int = ANY (e.recurrence_days))
       AND NOT (e.exceptions && ARRAY[to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD'), to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')])
  )
  SELECT jsonb_build_object(
    'tasks_done', (SELECT COUNT(*) FROM public.tasks t, w
                    WHERE t.user_id = p_user AND t.completed
                      AND t.completed_at >= w.w_from AND t.completed_at <= w.w_to),
    'habits_done',    (SELECT COUNT(*) FILTER (WHERE done) FROM hab_days),
    'habits_planned', (SELECT COUNT(*) FROM hab_days),
    'kr_advanced', (SELECT COUNT(DISTINCT k.kr_id) FROM public.kr_completions k, w
                     WHERE k.user_id = p_user
                       AND k.completed_at >= w.w_from AND k.completed_at <= w.w_to),
    'agenda_minutes', (SELECT coalesce(round(extract(epoch FROM sum(dur)) / 60), 0)::int FROM occ)
  );
$$;

CREATE OR REPLACE FUNCTION public._work_time_days(p_user uuid, p_today date) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  WITH w AS (
    SELECT p_today - 181 AS d_from, p_today AS d_to,
           (p_today - 181)::timestamp AT TIME ZONE 'UTC' AS t_from,
           (p_today + 1)::timestamp   AT TIME ZONE 'UTC' AS t_to
  ),
  kr_minutes_raw AS (
    SELECT kr.id AS kr_id, kr.estimated_time::numeric AS minutes, 1 AS src
      FROM public.key_results kr
     WHERE kr.user_id = p_user
    UNION ALL
    SELECT (e.elem->>'id')::uuid,
           coalesce(nullif(e.elem->>'estimatedTime', '')::numeric, 0),
           2
      FROM public.okrs o
      CROSS JOIN LATERAL jsonb_array_elements(o.key_results) AS e(elem)
     WHERE o.user_id = p_user
       AND e.elem->>'id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       AND (e.elem->>'estimatedTime' IS NULL OR (e.elem->>'estimatedTime') ~ '^\d+(\.\d+)?$')
  ),
  kr_minutes AS (
    SELECT DISTINCT ON (kr_id) kr_id, minutes FROM kr_minutes_raw ORDER BY kr_id, src
  ),
  parts AS (
    SELECT (t.completed_at AT TIME ZONE 'UTC')::date AS d, coalesce(t.estimated_time, 0)::numeric AS m
      FROM public.tasks t, w
     WHERE t.user_id = p_user AND t.completed
       AND t.completed_at >= w.t_from AND t.completed_at < w.t_to
    UNION ALL
    SELECT c.day, h.estimated_time::numeric
      FROM public.habit_completions c
      JOIN public.habits h ON h.id = c.habit_id AND h.user_id = c.user_id, w
     WHERE c.user_id = p_user AND c.day BETWEEN w.d_from AND w.d_to
    UNION ALL
    SELECT (k.completed_at AT TIME ZONE 'UTC')::date, coalesce(m.minutes, 0)
      FROM public.kr_completions k
      LEFT JOIN kr_minutes m ON m.kr_id = k.kr_id, w
     WHERE k.user_id = p_user
       AND k.completed_at >= w.t_from AND k.completed_at < w.t_to
    UNION ALL
    -- Événement simple
    SELECT (e.start_time AT TIME ZONE 'UTC')::date,
           extract(epoch FROM (e.end_time - e.start_time)) / 60
      FROM public.events e, w
     WHERE e.user_id = p_user AND e.recurrence = 'none'
       AND e.start_time >= w.t_from AND e.start_time < w.t_to
    UNION ALL
    -- Récurrent : occurrences start + k pas, dépliées comme `_weekly_stats`
    SELECT (o.s AT TIME ZONE 'UTC')::date,
           extract(epoch FROM (e.end_time - e.start_time)) / 60
      FROM public.events e
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(
        e.start_time + (GREATEST(0, ceil(extract(epoch FROM (w.t_from - e.start_time))
                                         / (86400 * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END)))
                        * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END) * interval '1 day',
        w.t_to - interval '1 microsecond',
        CASE e.recurrence WHEN 'weekly' THEN interval '7 days' ELSE interval '1 day' END
      ) AS o(s)
     WHERE e.user_id = p_user
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND NOT (e.recurrence = 'custom' AND cardinality(e.recurrence_days) = 0)
       AND (e.recurrence <> 'custom' OR extract(dow FROM o.s)::int = ANY (e.recurrence_days))
       AND NOT (e.exceptions && ARRAY[to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD'), to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')])
  ),
  per_day AS (
    SELECT d, round(sum(m))::int AS m FROM parts GROUP BY d HAVING round(sum(m)) > 0
  )
  SELECT jsonb_build_object(
    'total_minutes', coalesce((SELECT sum(m) FROM per_day), 0)::int,
    'days', coalesce((SELECT jsonb_object_agg(to_char(d, 'YYYY-MM-DD'), m) FROM per_day), '{}'::jsonb)
  );
$_$;

CREATE OR REPLACE FUNCTION public.build_org_activity_report(p_org uuid, p_team uuid, p_day date, p_tz text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
DECLARE
  v_from timestamptz := (p_day::timestamp) AT TIME ZONE p_tz;
  v_to   timestamptz := ((p_day + 1)::timestamp) AT TIME ZONE p_tz;
  v_prev jsonb;
  v_out  jsonb;
BEGIN
  -- Instantané des KR de la veille : c'est lui qui dit de combien un KR a bougé.
  SELECT r.payload -> 'snapshot' -> 'krs' INTO v_prev
    FROM public.org_activity_reports r
   WHERE r.org_id = p_org
     AND r.day = p_day - 1
     AND (CASE WHEN p_team IS NULL THEN r.scope = 'org' ELSE r.team_id = p_team END);

  WITH
  scope_members AS (
    SELECT m.user_id FROM public.organization_members m
     WHERE m.org_id = p_org AND p_team IS NULL
    UNION
    SELECT tm.user_id FROM public.org_team_members tm
     WHERE tm.team_id = p_team
  ),
  scope_projects AS (
    SELECT p.id, p.name, p.color, p.status
      FROM public.team_projects p
     WHERE p.org_id = p_org
       AND NOT COALESCE(p.is_template, false)
       AND (
         p_team IS NULL
         OR p.team_id = p_team
         OR EXISTS (SELECT 1 FROM public.team_project_teams pt WHERE pt.project_id = p.id AND pt.team_id = p_team)
       )
  ),
  names AS (
    SELECT pr.id, COALESCE(NULLIF(pr.display_name, ''), split_part(pr.email, '@', 1)) AS name
      FROM public.profiles pr
  ),
  done AS (
    SELECT t.id, t.name, t.project_id, t.completed_at,
           COALESCE(
             (SELECT a.actor_id FROM public.team_task_activity a
               WHERE a.task_id = t.id AND a.field = 'status' AND a.new_value = 'done'
                 AND a.created_at >= v_from AND a.created_at < v_to
               ORDER BY a.created_at DESC LIMIT 1),
             t.assignee_ids[1],
             t.created_by
           ) AS by_id
      FROM public.team_tasks t
     WHERE t.org_id = p_org
       AND t.completed
       AND t.deleted_at IS NULL
       AND t.completed_at >= v_from AND t.completed_at < v_to
  ),
  scoped_done AS (
    SELECT d.* FROM done d
     WHERE p_team IS NULL
        OR d.project_id IN (SELECT id FROM scope_projects)
        OR d.by_id IN (SELECT user_id FROM scope_members)
     ORDER BY d.completed_at
     LIMIT 1000
  ),
  proj_stats AS (
    SELECT sp.id, sp.name, sp.color,
           count(t.id)::int AS total,
           count(t.id) FILTER (WHERE t.completed)::int AS completed,
           count(t.id) FILTER (WHERE t.completed AND t.completed_at >= v_from AND t.completed_at < v_to)::int AS today
      FROM scope_projects sp
      LEFT JOIN public.team_tasks t ON t.project_id = sp.id AND t.deleted_at IS NULL
     GROUP BY sp.id, sp.name, sp.color
  ),
  scope_krs AS (
    SELECT k.*, o.title AS okr_title
      FROM public.team_key_results k
      JOIN public.team_okrs o ON o.id = k.okr_id
     WHERE k.org_id = p_org
       AND o.deleted_at IS NULL
       AND (p_team IS NULL OR EXISTS (
         SELECT 1 FROM public.team_okr_teams ot WHERE ot.okr_id = o.id AND ot.team_id = p_team
       ))
  ),
  kr_now AS (
    SELECT k.id, k.title, k.okr_title, k.unit, k.current_value, k.target_value,
           (k.completed AND k.completed_at >= v_from AND k.completed_at < v_to) AS completed_today,
           CASE
             WHEN k.completed THEN 100
             WHEN k.progress_mode = 'tasks' AND EXISTS (SELECT 1 FROM public.team_kr_projects l WHERE l.kr_id = k.id) THEN
               COALESCE((
                 SELECT CASE WHEN count(t.id) > 0
                   THEN round(100.0 * count(t.id) FILTER (WHERE t.completed) / count(t.id)) END
                   FROM public.team_kr_projects l
                   JOIN public.team_tasks t ON t.project_id = l.project_id AND t.deleted_at IS NULL
                  WHERE l.kr_id = k.id
               ), 0)
             WHEN k.target_value <= 0 THEN 0
             ELSE LEAST(100, GREATEST(0, round(100.0 * k.current_value / k.target_value)))
           END::int AS pct,
           -- Pas d'instantané la veille (premier rapport) : dernier point d'étape.
           (SELECT CASE WHEN k.target_value > 0
                     THEN LEAST(100, GREATEST(0, round(100.0 * c.value / k.target_value)))::int END
              FROM public.team_kr_checkins c
             WHERE c.kr_id = k.id AND c.created_at < v_from
             ORDER BY c.created_at DESC LIMIT 1) AS checkin_pct
      FROM scope_krs k
  ),
  kr_moves AS (
    SELECT n.*, COALESCE((v_prev ->> n.id::text)::int, n.checkin_pct) AS before
      FROM kr_now n
  ),
  scope_events AS (
    -- Seulement ce que l'entreprise a posé, jamais l'agenda personnel.
    -- Événements uniques qui se terminent dans la journée…
    SELECT e.user_id, e.title, e.start_time AS s, e.end_time AS f
      FROM public.events e
     WHERE e.user_id IN (SELECT user_id FROM scope_members)
       AND NOT e.is_private AND e.created_by <> e.user_id
       AND EXISTS (SELECT 1 FROM public.organization_members c WHERE c.org_id = p_org AND c.user_id = e.created_by)
       AND COALESCE(e.recurrence, 'none') = 'none'
       AND e.end_time > v_from AND e.end_time <= v_to
    UNION ALL
    -- …et occurrences du jour des événements récurrents (miroir de
    -- `expandRecurringEvents` : daily, weekly, custom, exceptions).
    SELECT e.user_id, e.title, occ.s, occ.s + (e.end_time - e.start_time)
      FROM public.events e
      CROSS JOIN LATERAL (
        SELECT ((p_day + (e.start_time AT TIME ZONE p_tz)::time)::timestamp AT TIME ZONE p_tz) AS s
      ) occ
     WHERE e.user_id IN (SELECT user_id FROM scope_members)
       AND NOT e.is_private AND e.created_by <> e.user_id
       AND EXISTS (SELECT 1 FROM public.organization_members c WHERE c.org_id = p_org AND c.user_id = e.created_by)
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND (e.start_time AT TIME ZONE p_tz)::date <= p_day
       AND (
         e.recurrence = 'daily'
         OR (e.recurrence = 'weekly' AND extract(dow FROM (e.start_time AT TIME ZONE p_tz)) = extract(dow FROM p_day))
         OR (e.recurrence = 'custom' AND extract(dow FROM p_day)::int = ANY (COALESCE(e.recurrence_days, ARRAY[]::int[])))
       )
       AND NOT (COALESCE(e.exceptions, ARRAY[]::text[]) && ARRAY[to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD'), to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')])
  )
  SELECT jsonb_build_object(
    'version', 1,
    'tasks', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', d.id, 'name', d.name,
               'projectId', d.project_id, 'projectName', p.name, 'projectColor', p.color,
               'byId', d.by_id, 'byName', nm.name,
               'at', d.completed_at
             ) ORDER BY d.completed_at)
        FROM scoped_done d
        LEFT JOIN public.team_projects p ON p.id = d.project_id
        LEFT JOIN names nm ON nm.id = d.by_id
    ), '[]'::jsonb),
    'projects', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'color', s.color,
               'done', s.completed, 'total', s.total, 'completedToday', s.today,
               'before', round(100.0 * (s.completed - s.today) / s.total)::int,
               'after', round(100.0 * s.completed / s.total)::int
             ) ORDER BY s.today DESC, s.name)
        FROM proj_stats s
       WHERE s.today > 0 AND s.total > 0
    ), '[]'::jsonb),
    'krs', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', m.id, 'title', m.title, 'okrTitle', m.okr_title, 'unit', m.unit,
               'value', m.current_value, 'target', m.target_value,
               'before', m.before, 'after', m.pct, 'completed', m.completed_today
             ) ORDER BY m.okr_title, m.title)
        FROM kr_moves m
       WHERE m.completed_today OR (m.before IS NOT NULL AND m.pct > m.before)
    ), '[]'::jsonb),
    'events', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'userId', x.user_id, 'userName', nm.name,
               'title', x.title, 'start', x.s, 'end', x.f
             ) ORDER BY nm.name, x.s)
        FROM (SELECT * FROM scope_events ORDER BY s LIMIT 500) x
        LEFT JOIN names nm ON nm.id = x.user_id
    ), '[]'::jsonb),
    'teams', CASE WHEN p_team IS NULL THEN COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'color', t.color,
               'tasksDone', (
                 SELECT count(*) FROM done d
                  WHERE d.by_id IN (SELECT tm.user_id FROM public.org_team_members tm WHERE tm.team_id = t.id)
                     OR d.project_id IN (
                       SELECT p.id FROM public.team_projects p WHERE p.team_id = t.id
                       UNION
                       SELECT pt.project_id FROM public.team_project_teams pt WHERE pt.team_id = t.id
                     )
               )
             ) ORDER BY t.name)
        FROM public.org_teams t
       WHERE t.org_id = p_org
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'truncated', (SELECT count(*) FROM done) > 1000,
    'snapshot', jsonb_build_object(
      'krs', COALESCE((SELECT jsonb_object_agg(n.id::text, n.pct) FROM kr_now n), '{}'::jsonb)
    )
  ) INTO v_out;

  RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION public.event_occurrences(p_start timestamp with time zone, p_end timestamp with time zone, p_recurrence text, p_days integer[], p_exceptions text[], p_from timestamp with time zone, p_to timestamp with time zone, p_tz text) RETURNS TABLE(start_time timestamp with time zone, end_time timestamp with time zone)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  SELECT p_start, p_end
   WHERE (COALESCE(p_recurrence, 'none') = 'none'
          OR (p_recurrence = 'custom' AND COALESCE(cardinality(p_days), 0) = 0))
     AND p_end > p_from AND p_start < p_to
  UNION ALL
  SELECT occ.s, occ.s + l.duree
    FROM (SELECT LEAST(p_end - p_start, interval '400 days') AS duree) l
   CROSS JOIN LATERAL generate_series(
           GREATEST((p_start AT TIME ZONE p_tz)::date, ((p_from - l.duree) AT TIME ZONE p_tz)::date)::timestamp,
           (p_to AT TIME ZONE p_tz)::date::timestamp, interval '1 day') AS d(jour)
   CROSS JOIN LATERAL (SELECT (d.jour + (p_start AT TIME ZONE p_tz)::time) AT TIME ZONE p_tz AS s) occ
   WHERE (p_recurrence = 'daily'
          OR (p_recurrence = 'weekly' AND extract(dow FROM d.jour) = extract(dow FROM p_start AT TIME ZONE p_tz))
          OR (p_recurrence = 'custom' AND extract(dow FROM d.jour)::int = ANY (COALESCE(p_days, '{}'))))
     AND occ.s + l.duree > p_from AND occ.s < p_to
     AND (COALESCE(p_exceptions, '{}'::text[]) && ARRAY[to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD'), to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')]) IS NOT TRUE;
$$;
$mig$;

  -- Quotidien 23 h 30 à Paris : 24 octobre 21:30Z, 25 octobre 22:30Z (heure d'hiver).
  SELECT count(*) INTO a FROM public.event_occurrences('2026-10-20T21:30:00Z','2026-10-20T22:00:00Z','daily','{}','{}','2026-10-23T00:00:00Z','2026-10-27T00:00:00Z','Europe/Paris');
  SELECT count(*) INTO b FROM public.event_occurrences('2026-10-20T21:30:00Z','2026-10-20T22:00:00Z','daily','{}','{2026-10-25}','2026-10-23T00:00:00Z','2026-10-27T00:00:00Z','Europe/Paris');
  SELECT count(*) INTO c FROM public.event_occurrences('2026-10-20T21:30:00Z','2026-10-20T22:00:00Z','daily','{}','{2026-10-25T22:30:00.000Z}','2026-10-23T00:00:00Z','2026-10-27T00:00:00Z','Europe/Paris');
  IF a = 4 THEN res := res || 'ok 01 sans exception'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01 ' || COALESCE((a)::text, 'null')); END IF;
  IF b = 3 THEN res := res || 'ok 02 exception en jour'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 02 ' || COALESCE((b)::text, 'null')); END IF;
  IF c = 3 THEN res := res || 'ok 03 exception en instant'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || COALESCE((c)::text, 'null')); END IF;
  -- 00 h 30 à Paris : 24 octobre 22:30Z, puis 25 octobre 23:30Z ; au printemps, deux le même jour UTC.
  SELECT count(*) INTO a FROM public.event_occurrences('2026-10-20T22:30:00Z','2026-10-20T23:00:00Z','daily','{}','{2026-10-24T22:30:00.000Z}','2026-10-23T00:00:00Z','2026-10-27T00:00:00Z','Europe/Paris');
  IF a = 3 THEN res := res || 'ok 04 une seule occurrence retiree'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || COALESCE((a)::text, 'null')); END IF;
  SELECT count(*) INTO b FROM public.event_occurrences('2027-03-20T23:30:00Z','2027-03-20T23:45:00Z','daily','{}','{}','2027-03-27T00:00:00Z','2027-03-31T00:00:00Z','Europe/Paris');
  SELECT count(*) INTO c FROM public.event_occurrences('2027-03-20T23:30:00Z','2027-03-20T23:45:00Z','daily','{}','{2027-03-28T22:30:00.000Z}','2027-03-27T00:00:00Z','2027-03-31T00:00:00Z','Europe/Paris');
  IF b - c = 1 THEN res := res || 'ok 05 printemps, une seule retiree'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 05 ' || COALESCE((b || ' ' || c)::text, 'null')); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
