-- Preuve de la mig. 298 (agenda d'un membre : « occupé » sans contenu).
--
-- Un bloc `DO` toujours annulé, migration embarquée (sans son BEGIN/COMMIT), à
-- jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- Acteurs : A propriétaire · M membre · N simple collègue · X admin d'une AUTRE organisation.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0298';
  M   constant uuid := '00000000-0000-0000-0000-0000000b0298';
  N   constant uuid := '00000000-0000-0000-0000-0000000c0298';
  X   constant uuid := '00000000-0000-0000-0000-0000000d0298';
  O   constant uuid := '10000000-0000-0000-0000-000000000298';
  O2  constant uuid := '10000000-0000-0000-0000-000000001298';
  r   record;
  v_got text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (X, 'x@p298.invalid');
  INSERT INTO auth.users (id, email) SELECT u, 'u' || right(u::text, 8) || '@p298.invalid' FROM unnest(ARRAY[A, M, N]) u;
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O, 'Preuve 298', A, 'PRF298AA');
  INSERT INTO public.organization_members (org_id, user_id, role, manager_id, joined_at)
    SELECT O, u, CASE WHEN u = A THEN 'admin' ELSE 'member' END, CASE WHEN u = A THEN NULL ELSE A END, now() - interval '1 day' FROM unnest(ARRAY[A, M, N]) u
    ON CONFLICT DO NOTHING;
  INSERT INTO public.organizations (id, name, owner_id, join_code) VALUES (O2, 'Autre 298', X, 'PRF298BB');
  INSERT INTO public.organization_members (org_id, user_id, role) VALUES (O2, X, 'admin') ON CONFLICT DO NOTHING;
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 298 · Agenda d'un membre : l'entreprise voit « occupé », jamais le contenu
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175335), relue au catalogue.
--
-- Preuve : `supabase/proofs/298.proof.sql`.
--
-- Règle : un événement est à l'entreprise si un AUTRE que la personne l'a posé
-- et s'il n'est pas privé. Tout le reste est personnel.
--
--   · Lecture : la hiérarchie lit les événements de l'entreprise, plus ceux que
--     la personne a créés elle-même.
--   · `get_member_busy` : les plages prises par le personnel, fusionnées, sans
--     identifiant, titre ni nombre d'événements.
--   · Écriture : personne ne pose un événement sur une plage prise
--     (`member_busy`). La personne, elle, reste libre chez elle. Une série est
--     contrôlée sur ses 90 premiers jours.
--   · Rapports d'activité : seulement les événements de l'entreprise. Ceux déjà
--     figés ne sont pas réécrits ici.
--
-- Heures des séries : fuseau de l'organisation, l'agenda n'en porte aucun.
-- Idempotente.


SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS "Users can view own events" ON public.events;
CREATE POLICY "Users can view own events" ON public.events FOR SELECT
  USING (
    (SELECT auth.uid()) = user_id
    OR (NOT is_private AND created_by <> user_id
        AND user_id = ANY (public.my_managed_user_ids()))
  );

-- Occurrences d'un événement dans une fenêtre (miroir de `expandRecurringEvents`).
CREATE OR REPLACE FUNCTION public.event_occurrences(
  p_start timestamptz, p_end timestamptz, p_recurrence text, p_days integer[],
  p_exceptions text[], p_from timestamptz, p_to timestamptz, p_tz text)
RETURNS TABLE (start_time timestamptz, end_time timestamptz)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT p_start, p_end
   WHERE (COALESCE(p_recurrence, 'none') = 'none'
          OR (p_recurrence = 'custom' AND COALESCE(cardinality(p_days), 0) = 0))
     AND p_end > p_from AND p_start < p_to
  UNION ALL
  SELECT occ.s, occ.s + (p_end - p_start)
    FROM generate_series(
           GREATEST((p_start AT TIME ZONE p_tz)::date, ((p_from - (p_end - p_start)) AT TIME ZONE p_tz)::date)::timestamp,
           (p_to AT TIME ZONE p_tz)::date::timestamp, interval '1 day') AS d(jour)
   CROSS JOIN LATERAL (SELECT (d.jour + (p_start AT TIME ZONE p_tz)::time) AT TIME ZONE p_tz AS s) occ
   WHERE (p_recurrence = 'daily'
          OR (p_recurrence = 'weekly' AND extract(dow FROM d.jour) = extract(dow FROM p_start AT TIME ZONE p_tz))
          OR (p_recurrence = 'custom' AND extract(dow FROM d.jour)::int = ANY (COALESCE(p_days, '{}'))))
     AND occ.s + (p_end - p_start) > p_from AND occ.s < p_to
     AND NOT (to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ANY (COALESCE(p_exceptions, '{}')));
$function$;

REVOKE ALL ON FUNCTION public.event_occurrences(timestamptz, timestamptz, text, integer[], text[], timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.member_timezone(p_user uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT COALESCE((
    SELECT s.timezone FROM public.organization_members m
      JOIN public.org_settings s ON s.org_id = m.org_id
     WHERE m.user_id = p_user ORDER BY m.joined_at LIMIT 1), 'Europe/Paris');
$function$;

REVOKE ALL ON FUNCTION public.member_timezone(uuid) FROM PUBLIC, anon, authenticated;

-- Fenêtre bornée à 400 jours : au-delà, la fin est ramenée.
CREATE OR REPLACE FUNCTION public.get_member_busy(p_user uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE (start_time timestamptz, end_time timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_tz text := public.member_timezone(p_user);
  v_to timestamptz := LEAST(p_to, p_from + interval '400 days');
BEGIN
  IF COALESCE(p_user = ANY (public.my_managed_user_ids()), false) IS FALSE THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT lower(plage), upper(plage)
    FROM (
      SELECT unnest(range_agg(tstzrange(o.start_time, o.end_time))) AS plage
        FROM public.events e
       CROSS JOIN LATERAL public.event_occurrences(
              e.start_time, e.end_time, e.recurrence, e.recurrence_days, e.exceptions, p_from, v_to, v_tz) o
       WHERE e.user_id = p_user
         AND (e.is_private OR e.created_by IS NULL OR e.created_by = e.user_id)
         AND e.start_time < v_to
         AND (e.end_time > p_from OR e.recurrence <> 'none')
         AND o.end_time > o.start_time
    ) x
   ORDER BY 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_member_busy(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_busy(uuid, timestamptz, timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.member_slot_taken(
  p_user uuid, p_start timestamptz, p_end timestamptz, p_recurrence text, p_days integer[], p_exceptions text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.get_member_busy(p_user, p_start, GREATEST(p_end, p_start + interval '90 days')) b
      JOIN public.event_occurrences(p_start, p_end, p_recurrence, p_days, p_exceptions,
             p_start, GREATEST(p_end, p_start + interval '90 days'), public.member_timezone(p_user)) o
        ON o.start_time < b.end_time AND o.end_time > b.start_time);
$function$;

REVOKE ALL ON FUNCTION public.member_slot_taken(uuid, timestamptz, timestamptz, text, integer[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.member_slot_taken(uuid, timestamptz, timestamptz, text, integer[], text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.events_refuse_member_busy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NEW.user_id = (SELECT auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF public.member_slot_taken(NEW.user_id, NEW.start_time, NEW.end_time, NEW.recurrence, NEW.recurrence_days, NEW.exceptions) THEN
    RAISE EXCEPTION 'member_busy' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.events_refuse_member_busy() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_events_refuse_member_busy ON public.events;
CREATE TRIGGER trg_events_refuse_member_busy
  BEFORE INSERT ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.events_refuse_member_busy();

CREATE OR REPLACE FUNCTION public.build_org_activity_report(p_org uuid, p_team uuid, p_day date, p_tz text) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $function$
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
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND (e.start_time AT TIME ZONE p_tz)::date <= p_day
       AND (
         e.recurrence = 'daily'
         OR (e.recurrence = 'weekly' AND extract(dow FROM (e.start_time AT TIME ZONE p_tz)) = extract(dow FROM p_day))
         OR (e.recurrence = 'custom' AND extract(dow FROM p_day)::int = ANY (COALESCE(e.recurrence_days, ARRAY[]::int[])))
       )
       AND NOT (to_char(occ.s AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ANY (COALESCE(e.exceptions, ARRAY[]::text[])))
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
$function$;

$mig$;

  -- Agenda de M, le lundi 11 janvier 2027 : privé 9 h-10 h, perso non marqué
  -- 9 h 30-11 h, sans auteur 14 h-15 h, série du mardi 8 h-9 h, et une réunion
  -- posée par A à 16 h. Sans session, le trigger laisse l'auteur tel quel.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  INSERT INTO public.events (user_id, created_by, title, start_time, end_time, recurrence, is_private) VALUES
    (M, M, 'Medecin', '2027-01-11 09:00+01', '2027-01-11 10:00+01', 'none', true),
    (M, M, 'Avocat', '2027-01-11 09:30+01', '2027-01-11 11:00+01', 'none', false),
    (M, NULL, 'Ancien', '2027-01-11 14:00+01', '2027-01-11 15:00+01', 'none', false),
    (M, M, 'Sport', '2027-01-05 08:00+01', '2027-01-05 09:00+01', 'weekly', true),
    (M, A, 'Reunion', '2027-01-11 16:00+01', '2027-01-11 17:00+01', 'none', false);

  FOR r IN SELECT * FROM (VALUES
    (1, 'la personne voit tout son agenda', M, $q$SELECT COALESCE(string_agg(title, ',' ORDER BY title), 'rien') FROM public.events WHERE user_id = %2$L$q$, 'Ancien,Avocat,Medecin,Reunion,Sport', false),
    (2, 'le responsable ne lit que l entreprise', A, $q$SELECT COALESCE(string_agg(title, ',' ORDER BY title), 'rien') FROM public.events WHERE user_id = %2$L$q$, 'Reunion', false),
    (3, 'un collegue ne lit rien', N, $q$SELECT COALESCE(string_agg(title, ',' ORDER BY title), 'rien') FROM public.events WHERE user_id = %2$L$q$, 'rien', false),
    (4, 'une autre organisation ne lit rien', X, $q$SELECT COALESCE(string_agg(title, ',' ORDER BY title), 'rien') FROM public.events WHERE user_id = %2$L$q$, 'rien', false),
    (5, 'occupe : plages fusionnees, sans la reunion', A, $q$SELECT COALESCE(string_agg(to_char(start_time AT TIME ZONE 'Europe/Paris', 'DD HH24MI') || '-' || to_char(end_time AT TIME ZONE 'Europe/Paris', 'HH24MI'), ',' ORDER BY start_time), 'libre') FROM public.get_member_busy(%2$L, '2027-01-11 00:00+01', '2027-01-12 00:00+01')$q$, '11 0900-1100,11 1400-1500', false),
    (6, 'occupe : la serie du mardi', A, $q$SELECT COALESCE(string_agg(to_char(start_time AT TIME ZONE 'Europe/Paris', 'DD HH24MI') || '-' || to_char(end_time AT TIME ZONE 'Europe/Paris', 'HH24MI'), ',' ORDER BY start_time), 'libre') FROM public.get_member_busy(%2$L, '2027-01-12 00:00+01', '2027-01-20 00:00+01')$q$, '12 0800-0900,19 0800-0900', false),
    (7, 'occupe : la serie garde son heure en ete', A, $q$SELECT COALESCE(string_agg(to_char(start_time AT TIME ZONE 'Europe/Paris', 'DD HH24MI') || '-' || to_char(end_time AT TIME ZONE 'Europe/Paris', 'HH24MI'), ',' ORDER BY start_time), 'libre') FROM public.get_member_busy(%2$L, '2027-07-05 00:00+02', '2027-07-07 00:00+02')$q$, '06 0800-0900', false),
    (8, 'occupe : ferme a un collegue', N, $q$SELECT COALESCE(string_agg(to_char(start_time AT TIME ZONE 'Europe/Paris', 'DD HH24MI') || '-' || to_char(end_time AT TIME ZONE 'Europe/Paris', 'HH24MI'), ',' ORDER BY start_time), 'libre') FROM public.get_member_busy(%2$L, '2027-01-11 00:00+01', '2027-01-11 23:00+01')$q$, 'forbidden', false),
    (9, 'occupe : ferme a une autre organisation', X, $q$SELECT COALESCE(string_agg(to_char(start_time AT TIME ZONE 'Europe/Paris', 'DD HH24MI') || '-' || to_char(end_time AT TIME ZONE 'Europe/Paris', 'HH24MI'), ',' ORDER BY start_time), 'libre') FROM public.get_member_busy(%2$L, '2027-01-11 00:00+01', '2027-01-11 23:00+01')$q$, 'forbidden', false),
    (10, 'poser sur une plage prise', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-11 10:30+01', '2027-01-11 11:30+01', false) RETURNING 1$q$, 'member_busy', false),
    (11, 'poser juste apres', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-11 11:00+01', '2027-01-11 12:00+01', false) RETURNING 1$q$, '1', false),
    (12, 'poser sur une autre reunion de l entreprise', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-11 16:30+01', '2027-01-11 17:30+01', false) RETURNING 1$q$, '1', false),
    (13, 'poser sur une occurrence de la serie', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-19 08:30+01', '2027-01-19 08:45+01', false) RETURNING 1$q$, 'member_busy', false),
    (14, 'une serie qui croise le personnel', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, recurrence, is_private) VALUES (%2$L, 'Point', '2027-01-14 08:30+01', '2027-01-14 08:45+01', 'daily', false) RETURNING 1$q$, 'member_busy', false),
    (15, 'une serie qui ne croise rien', A, $q$INSERT INTO public.events (user_id, title, start_time, end_time, recurrence, is_private) VALUES (%2$L, 'Point', '2027-01-14 08:30+01', '2027-01-14 08:45+01', 'weekly', false) RETURNING 1$q$, '1', false),
    (16, 'un collegue ne pose rien', N, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-11 12:00+01', '2027-01-11 13:00+01', false) RETURNING 1$q$, 'forbidden', false),
    (17, 'la personne reste libre chez elle', M, $q$INSERT INTO public.events (user_id, title, start_time, end_time, is_private) VALUES (%2$L, 'Point', '2027-01-11 09:00+01', '2027-01-11 10:00+01', false) RETURNING 1$q$, '1', false),
    (18, 'rapport : ni prive, ni personnel', NULL::uuid, $q$SELECT string_agg(e ->> 'title', ',') FROM jsonb_array_elements(public.build_org_activity_report(%5$L, NULL, '2027-01-11', 'Europe/Paris') -> 'events') e$q$, 'Reunion', false),
    (19, 'rapport : aucune serie personnelle', NULL::uuid, $q$SELECT jsonb_array_length(public.build_org_activity_report(%5$L, NULL, '2027-01-12', 'Europe/Paris') -> 'events')$q$, '0', false),
    (20, 'aides internes fermees', A, $q$SELECT public.member_timezone(%2$L)$q$, 'permission denied', false),
    (21, 'anon ferme', NULL::uuid, $q$SELECT has_function_privilege('anon', 'public.get_member_busy(uuid,timestamptz,timestamptz)', 'EXECUTE') OR has_function_privilege('anon', 'public.member_slot_taken(uuid,timestamptz,timestamptz,text,integer[],text[])', 'EXECUTE')$q$, 'false', false)
  ) c(rang, cas, qui, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.qui IS NOT NULL THEN EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
      EXECUTE format(r.requete, A, M, N, X, O) INTO v_got;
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
