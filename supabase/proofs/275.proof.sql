-- Preuve de la mig. 275 (absences et relais), acteur par acteur.
--
-- Un seul bloc `DO` dont la seule issue est `RAISE EXCEPTION` : rien ne reste.
-- La migration est EMBARQUÉE (texte identique) : la preuve se joue AVANT
-- application, en préproduction, et s'annule avec elle.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, tout échoue (table absente).
--
-- Acteurs de O : A admin · P la personne absente (membre par défaut) ·
--   C collègue · S membre suspendu · X admin d'une AUTRE organisation · anon.
-- P1 projet d'équipe ouverte dont P est responsable ; T1, T2 tâches de P créées
-- par A ; T3 terminée. P2 réservé à l'équipe EQ (P seule dedans), avec T7.
-- Hors absence : T4 et P3 (plus tard), T5 (avant, pas en retard). T6 en retard.
-- TX : tâche de P dans O2, où P est membre aussi.
--
-- Non prouvé ici : deux écritures simultanées (il faut deux sessions).

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0275';
  P   constant uuid := '00000000-0000-0000-0000-0000000b0275';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0275';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0275';
  X   constant uuid := '00000000-0000-0000-0000-0000000e0275';
  O   constant uuid := '10000000-0000-0000-0000-000000000275';
  O2  constant uuid := '10000000-0000-0000-0000-000000001275';
  P1  constant uuid := '30000000-0000-0000-0000-000000000275';
  T1  constant uuid := '40000000-0000-0000-0000-000000000275';
  T2  constant uuid := '40000000-0000-0000-0000-000000001275';
  T3  constant uuid := '40000000-0000-0000-0000-000000002275';
  T4  constant uuid := '40000000-0000-0000-0000-000000003275';
  T5  constant uuid := '40000000-0000-0000-0000-000000004275';
  T6  constant uuid := '40000000-0000-0000-0000-000000005275';
  T7  constant uuid := '40000000-0000-0000-0000-000000006275';
  TX  constant uuid := '40000000-0000-0000-0000-000000007275';
  P2  constant uuid := '30000000-0000-0000-0000-000000001275';
  P3  constant uuid := '30000000-0000-0000-0000-000000002275';
  P4  constant uuid := '30000000-0000-0000-0000-000000004275';
  PX  constant uuid := '30000000-0000-0000-0000-000000003275';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000275';
  d0  constant date := current_date + 10;
  ab  uuid;
  -- Demande posée en 01, puis dernier jour enregistré : ce que l'écran a lu.
  req timestamptz;
  ch  jsonb;
  n   int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 275 · Absences et relais : table, RLS, `save_org_absence`, purge
-- ═══════════════════════════════════════════════════════════════════
--
-- Proposition : docs/propositions/2026-12-22-absences-et-relais.md.
-- Preuve : `supabase/proofs/275.proof.sql`.
--
--   · Une absence = deux jours inclusifs. 🔴 Aucun motif, aucun commentaire :
--     un motif d'absence peut être une donnée de santé (RGPD art. 9).
--   · Lecture : dates en cours ou à venir par tout membre actif ; passées par
--     la personne et les administrateurs. Écriture : la personne ou un admin.
--   · `save_org_absence` : absence ET relais dans une transaction. SECURITY
--     INVOKER : les policies et triggers de `team_tasks` / `team_projects`
--     restent seuls juges, aucun droit n'est réécrit ici.
--   · Purge 30 jours après `end_day`.
--
-- Ordre : migration AVANT le code client. Idempotente.

CREATE TABLE IF NOT EXISTS public.org_absences (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id            uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  start_day          date NOT NULL,
  end_day            date NOT NULL,
  -- NULL : aucun relais demandé aux administrateurs.
  cover_requested_at timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  -- Quitter l'organisation emporte ses absences.
  CONSTRAINT org_absences_member_fkey FOREIGN KEY (org_id, user_id)
    REFERENCES public.organization_members (org_id, user_id) ON DELETE CASCADE,
  CONSTRAINT org_absences_period CHECK (end_day >= start_day AND end_day <= start_day + 366)
);

CREATE INDEX IF NOT EXISTS idx_org_absences_org_end ON public.org_absences (org_id, end_day);
CREATE INDEX IF NOT EXISTS idx_org_absences_user ON public.org_absences (user_id);

ALTER TABLE public.org_absences ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_org_absences_user_id_immutable ON public.org_absences;
CREATE TRIGGER trg_org_absences_user_id_immutable
  BEFORE UPDATE ON public.org_absences
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

-- La marge d'un jour couvre les fuseaux : `current_date` est en UTC.
DROP POLICY IF EXISTS "org_absences_select" ON public.org_absences;
CREATE POLICY "org_absences_select" ON public.org_absences FOR SELECT
  TO authenticated
  USING (public.is_org_member(org_id) AND (
    user_id = (SELECT auth.uid()) OR public.is_org_admin(org_id) OR end_day >= current_date - 1
  ));

DROP POLICY IF EXISTS "org_absences_insert" ON public.org_absences;
CREATE POLICY "org_absences_insert" ON public.org_absences FOR INSERT
  TO authenticated
  WITH CHECK (public.is_org_member(org_id) AND (
    user_id = (SELECT auth.uid()) OR public.is_org_admin(org_id)
  ));

DROP POLICY IF EXISTS "org_absences_update" ON public.org_absences;
CREATE POLICY "org_absences_update" ON public.org_absences FOR UPDATE
  TO authenticated
  USING (public.is_org_member(org_id) AND (
    user_id = (SELECT auth.uid()) OR public.is_org_admin(org_id)
  ))
  WITH CHECK (public.is_org_member(org_id) AND (
    user_id = (SELECT auth.uid()) OR public.is_org_admin(org_id)
  ));

DROP POLICY IF EXISTS "org_absences_delete" ON public.org_absences;
CREATE POLICY "org_absences_delete" ON public.org_absences FOR DELETE
  TO authenticated
  USING (public.is_org_member(org_id) AND (
    user_id = (SELECT auth.uid()) OR public.is_org_admin(org_id)
  ));

REVOKE ALL ON public.org_absences FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.org_absences TO authenticated;
GRANT INSERT (org_id, user_id, start_day, end_day, cover_requested_at) ON public.org_absences TO authenticated;
GRANT UPDATE (start_day, end_day, cover_requested_at) ON public.org_absences TO authenticated;

-- ── Enregistrer l'absence et ses relais, tout ou rien ───────────────
--
-- `p_changes` : [{"kind":"task|project","id":uuid,"action":"reassign","to":uuid}
--               | {"kind":"task","id":uuid,"action":"postpone","day":"YYYY-MM-DD"}]
-- 🔴 Sous RLS, un UPDATE refusé touche 0 ligne SANS erreur : chaque écriture
-- vérifie ROW_COUNT, sinon un relais refusé passerait pour enregistré.
CREATE OR REPLACE FUNCTION public.save_org_absence(
  p_org           uuid,
  p_user          uuid,
  p_start         date,
  p_end           date,
  p_absence       uuid,
  p_changes       jsonb,
  p_request_cover boolean,
  -- L'absence telle que lue à l'ouverture de la fenêtre (modification seulement).
  p_expected_start   date DEFAULT NULL,
  p_expected_end     date DEFAULT NULL,
  p_expected_request timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_uid     uuid := (SELECT auth.uid());
  v_changes jsonb := COALESCE(p_changes, '[]'::jsonb);
  v_id      uuid;
  v_change  jsonb;
  v_item    uuid;
  v_to      uuid;
  v_day     date;
  v_project uuid;
  v_locked  boolean;
  v_count   integer;
BEGIN
  IF v_uid IS NULL OR NOT public.is_org_member(p_org)
     OR NOT (p_user = v_uid OR public.is_org_admin(p_org)) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;
  IF p_start IS NULL OR p_end IS NULL OR p_end < p_start OR p_end > p_start + 366
     OR jsonb_typeof(v_changes) <> 'array' OR jsonb_array_length(v_changes) > 200 THEN
    RAISE EXCEPTION 'invalid_input';
  END IF;

  -- Deux enregistrements simultanés pour la même personne : l'un après l'autre.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text || p_user::text, 275));

  IF EXISTS (SELECT 1 FROM public.org_absences a
              WHERE a.org_id = p_org AND a.user_id = p_user
                AND a.id IS DISTINCT FROM p_absence
                AND a.start_day <= p_end AND a.end_day >= p_start) THEN
    RAISE EXCEPTION 'absence_overlap';
  END IF;

  IF p_absence IS NULL THEN
    INSERT INTO public.org_absences (org_id, user_id, start_day, end_day, cover_requested_at)
    VALUES (p_org, p_user, p_start, p_end, CASE WHEN p_request_cover THEN now() END)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.org_absences
       SET start_day = p_start,
           end_day = p_end,
           cover_requested_at = CASE WHEN p_request_cover THEN COALESCE(cover_requested_at, now()) END
     WHERE id = p_absence AND org_id = p_org AND user_id = p_user
       AND start_day = p_expected_start AND end_day = p_expected_end
       AND cover_requested_at IS NOT DISTINCT FROM p_expected_request
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      -- Dates ou demande changées depuis : refuser, jamais écraser.
      IF EXISTS (SELECT 1 FROM public.org_absences a
                  WHERE a.id = p_absence AND a.org_id = p_org AND a.user_id = p_user) THEN
        RAISE EXCEPTION 'absence_changed';
      END IF;
      RAISE EXCEPTION 'not_found';
    END IF;
  END IF;

  -- Ordre fixe, jamais celui du client : deux relais croisés qui verrouillent les
  -- mêmes lignes en sens inverse se bloqueraient.
  FOR v_change IN SELECT c.value FROM jsonb_array_elements(v_changes) AS c(value)
                   ORDER BY c.value->>'kind', (c.value->>'id')::uuid LOOP
    v_item := (v_change->>'id')::uuid;
    v_to   := NULL;
    v_day  := NULL;

    IF v_change->>'action' = 'reassign' THEN
      v_to := (v_change->>'to')::uuid;
      IF v_to IS NULL OR v_to = p_user OR NOT EXISTS (
        SELECT 1 FROM public.organization_members m
         WHERE m.org_id = p_org AND m.user_id = v_to AND m.suspended_at IS NULL
           AND (m.access_expires_at IS NULL OR m.access_expires_at > now())) THEN
        RAISE EXCEPTION 'invalid_target';
      END IF;
    ELSIF v_change->>'action' = 'postpone' THEN
      v_day := (v_change->>'day')::date;
      IF v_day IS NULL OR v_day <= p_end THEN
        RAISE EXCEPTION 'invalid_input';
      END IF;
    ELSE
      RAISE EXCEPTION 'invalid_input';
    END IF;

    -- Verrouiller, PUIS juger : la ligne ne peut plus changer entre le contrôle
    -- et l'écriture. `FOR UPDATE` applique aussi la policy UPDATE : une ligne
    -- lisible mais non modifiable n'est pas verrouillée, d'où `v_locked`, qui
    -- distingue « pas le droit » de « a changé entre-temps ».
    IF v_change->>'kind' = 'task' THEN
      PERFORM 1 FROM public.team_tasks t WHERE t.id = v_item AND t.org_id = p_org FOR UPDATE;
      v_locked := FOUND;
      -- Miroir de `coverItems` (src/modules/org-absences/cover.ts) : échéance
      -- dans l'absence, ou en retard. `current_date` est en UTC : l'inclure
      -- couvre un fuseau en avance, où ce jour est déjà passé.
      SELECT t.project_id INTO v_project FROM public.team_tasks t
       WHERE t.id = v_item AND t.org_id = p_org AND NOT t.completed AND t.deleted_at IS NULL
         AND p_user = ANY (t.assignee_ids)
         AND t.deadline <= p_end AND (t.deadline >= p_start OR t.deadline <= current_date);
    ELSIF v_change->>'kind' = 'project' AND v_to IS NOT NULL THEN
      PERFORM 1 FROM public.team_projects p WHERE p.id = v_item AND p.org_id = p_org FOR UPDATE;
      v_locked := FOUND;
      SELECT p.id INTO v_project FROM public.team_projects p
       WHERE p.id = v_item AND p.org_id = p_org AND p.owner_id = p_user
         AND p.archived_at IS NULL AND p.status <> 'done'
         AND p.due_date BETWEEN p_start AND p_end;
    ELSE
      RAISE EXCEPTION 'invalid_input';
    END IF;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'absence_stale_item';
    END IF;
    IF NOT v_locked
       OR (v_change->>'kind' = 'project' AND NOT public.my_project_edit_perm(p_org))
       OR (v_change->>'kind' = 'task' AND v_to IS NOT NULL AND NOT public.can_assign_to(p_org, v_to)) THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;

    -- Le remplaçant doit voir le projet : mêmes branches que
    -- `my_team_project_ids`, pour une autre personne que l'appelant. Écrit ici
    -- et non dans une fonction, qui serait une RPC de plus. Aucun privilège en
    -- jeu : qui voit le projet lit déjà ces quatre tables.
    IF v_to IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.team_projects p
        JOIN public.organization_members m ON m.org_id = p.org_id AND m.user_id = v_to
       WHERE p.id = v_project
         AND (p.team_id IS NULL
           OR m.role = 'admin'
           OR EXISTS (SELECT 1 FROM public.team_project_members pm
                       WHERE pm.project_id = p.id AND pm.user_id = v_to)
           OR EXISTS (SELECT 1 FROM public.org_team_members tm
                       WHERE tm.org_id = p_org
                         AND (tm.team_id = p.team_id OR tm.team_id IN (
                           SELECT ptt.team_id FROM public.team_project_teams ptt WHERE ptt.project_id = p.id))
                         AND tm.user_id IN (
                           WITH RECURSIVE sub(user_id) AS (
                             SELECT v_to
                             UNION
                             SELECT c.user_id FROM public.organization_members c
                               JOIN sub ON c.manager_id = sub.user_id
                              WHERE c.org_id = p_org)
                           SELECT sub.user_id FROM sub)))) THEN
      RAISE EXCEPTION 'absence_target_blind';
    END IF;

    IF v_change->>'kind' = 'project' THEN
      UPDATE public.team_projects SET owner_id = v_to WHERE id = v_item;
    ELSIF v_to IS NOT NULL THEN
      -- L'absent est remplacé ; les autres assignés restent.
      UPDATE public.team_tasks t
         SET assignee_ids = array_append(array_remove(array_remove(t.assignee_ids, p_user), v_to), v_to)
       WHERE t.id = v_item;
    ELSE
      UPDATE public.team_tasks SET deadline = v_day WHERE id = v_item;
    END IF;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 1 THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
    END IF;
  END LOOP;

  RETURN v_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.save_org_absence(uuid, uuid, date, date, uuid, jsonb, boolean, date, date, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_org_absence(uuid, uuid, date, date, uuid, jsonb, boolean, date, date, timestamptz) TO authenticated;

-- ── Rétention : 30 jours après le retour ────────────────────────────
CREATE OR REPLACE FUNCTION public.purge_org_absences()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_count integer;
BEGIN
  DELETE FROM public.org_absences WHERE end_day < current_date - 30;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.purge_org_absences() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('cosmo-purge-org-absences')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cosmo-purge-org-absences');
SELECT cron.schedule('cosmo-purge-org-absences', '50 3 * * *', $cron$SELECT public.purge_org_absences();$cron$);
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p275.invalid' FROM unnest(ARRAY[A,P,C,S,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p275.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P275','P275J',A),(O2,'P275B','P275K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,P,'member',A),(O,C,'member',A),(O,S,'member',A),(O2,X,'admin',NULL),(O2,P,'member',X)
    ON CONFLICT DO NOTHING;
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  INSERT INTO public.team_projects(id,org_id,name,created_by,owner_id,due_date) VALUES (P1,O,'P1',A,P,d0 + 2);
  -- Le trigger d'attribution juge l'appelant, même hors RLS.
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,deadline) VALUES
    (T1,O,P1,'T1',A,ARRAY[P],d0),(T2,O,P1,'T2',A,ARRAY[P,A],d0 + 1),(T3,O,P1,'T3',A,ARRAY[P],d0);
  UPDATE public.team_tasks SET completed = true WHERE id = T3;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,P);
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by,owner_id,due_date) VALUES
    (P2,O,'P2',EQ,A,P,d0 + 2),(P3,O,'P3',NULL,A,P,d0 + 30),(P4,O,'P4',NULL,A,P,d0 + 21),(PX,O2,'PX',NULL,X,X,NULL);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,deadline) VALUES
    (T4,O,P1,'T4',A,ARRAY[P],d0 + 30),(T5,O,P1,'T5',A,ARRAY[P],current_date + 1),
    (T6,O,P1,'T6',A,ARRAY[P],current_date - 3),(T7,O,P2,'T7',A,ARRAY[P],d0 + 1);
  PERFORM set_config('request.jwt.claim.sub', X::text, true);
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by,assignee_ids,deadline) VALUES (TX,O2,PX,'TX',X,ARRAY[P],d0);

  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', P::text, true);

  -- 01 · la personne confie une tâche et en reporte une autre
  BEGIN
    ab := public.save_org_absence(O, P, d0, d0 + 4, NULL, jsonb_build_array(
      jsonb_build_object('kind','task','id',T1,'action','reassign','to',C),
      jsonb_build_object('kind','task','id',T2,'action','postpone','day',d0 + 7)), true);
    EXECUTE 'RESET ROLE';
    SELECT count(*) INTO n FROM public.team_tasks
     WHERE (id = T1 AND assignee_ids = ARRAY[C]) OR (id = T2 AND deadline = d0 + 7 AND assignee_ids = ARRAY[P,A]);
    IF n = 2 AND EXISTS (SELECT 1 FROM public.org_absences WHERE id = ab AND cover_requested_at IS NOT NULL)
    THEN res := res || 'ok 01 personne : tache confiee, tache reportee, demande posee'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 01 lignes=' || n); END IF;
    EXECUTE 'SET LOCAL ROLE authenticated';
  EXCEPTION WHEN OTHERS THEN ko := ko+1; res := res || ('ECHEC 01 ' || SQLSTATE || ' ' || SQLERRM);
  END;

  SELECT cover_requested_at INTO req FROM public.org_absences WHERE id = ab;

  -- 02 · un membre par défaut ne confie pas un projet : TOUT est annulé
  BEGIN
    PERFORM public.save_org_absence(O, P, d0 + 20, d0 + 22, NULL, jsonb_build_array(
      jsonb_build_object('kind','project','id',P4,'action','reassign','to',C)), false);
    ko := ko+1; res := res || 'ECHEC 02 projet confie sans droit'::text;
  EXCEPTION WHEN insufficient_privilege THEN
    SELECT count(*) INTO n FROM public.org_absences WHERE user_id = P AND start_day = d0 + 20;
    IF n = 0 THEN res := res || 'ok 02 projet refuse, absence non creee'::text;
    ELSE ko := ko+1; res := res || 'ECHEC 02 absence restee'::text; END IF;
  END;

  -- 03 · chevauchement ; 04 · élément terminé ; 05 · report trop tôt ; 06 · dates inversées
  BEGIN
    PERFORM public.save_org_absence(O, P, d0 + 4, d0 + 6, NULL, '[]', false);
    ko := ko+1; res := res || 'ECHEC 03 chevauchement accepte'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'absence_overlap' THEN res := res || 'ok 03 chevauchement refuse'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 03 ' || SQLERRM); END IF;
  END;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, jsonb_build_array(
      jsonb_build_object('kind','task','id',T3,'action','reassign','to',C)), false, d0, d0 + 4, req);
    ko := ko+1; res := res || 'ECHEC 04 tache terminee confiee'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'absence_stale_item' THEN res := res || 'ok 04 tache terminee : refus'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 04 ' || SQLERRM); END IF;
  END;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, jsonb_build_array(
      jsonb_build_object('kind','task','id',T2,'action','postpone','day',d0 + 4)), false, d0, d0 + 4, req);
    ko := ko+1; res := res || 'ECHEC 05 report pendant l absence'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'invalid_input' THEN res := res || 'ok 05 report pendant l absence refuse'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 05 ' || SQLERRM); END IF;
  END;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0 + 30, d0 + 29, NULL, '[]', false);
    ko := ko+1; res := res || 'ECHEC 06 dates inversees acceptees'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'invalid_input' THEN res := res || 'ok 06 dates inversees refusees'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 06 ' || SQLERRM); END IF;
  END;

  -- 07 · un remplaçant suspendu ou hors organisation est refusé
  FOR n IN 1..2 LOOP
    BEGIN
      PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, jsonb_build_array(
        jsonb_build_object('kind','task','id',T2,'action','reassign','to',CASE n WHEN 1 THEN S ELSE X END)), false, d0, d0 + 4, req);
      ko := ko+1; res := res || ('ECHEC 07 remplacant inactif accepte ' || n);
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'invalid_target' THEN res := res || ('ok 07 remplacant inactif refuse ' || n);
      ELSE ko := ko+1; res := res || ('ECHEC 07 ' || SQLERRM); END IF;
    END;
  END LOOP;

  -- 08 · un collègue lit les dates, ne les change pas
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  SELECT count(*) INTO n FROM public.org_absences WHERE id = ab;
  IF n = 1 THEN res := res || 'ok 08a collegue : lit les dates'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 08a'::text; END IF;
  UPDATE public.org_absences SET end_day = d0 + 9 WHERE id = ab;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN res := res || 'ok 08b collegue : 0 ligne modifiee'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 08b'::text; END IF;
  DELETE FROM public.org_absences WHERE id = ab;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN res := res || 'ok 08c collegue : 0 ligne supprimee'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 08c'::text; END IF;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0 + 40, d0 + 41, NULL, '[]', false);
    ko := ko+1; res := res || 'ECHEC 08d collegue declare pour un autre'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 08d collegue : declaration refusee'::text;
  END;

  -- 09 · suspendu et autre organisation : rien
  FOR n IN 1..2 LOOP
    PERFORM set_config('request.jwt.claim.sub', (CASE n WHEN 1 THEN S ELSE X END)::text, true);
    IF NOT EXISTS (SELECT 1 FROM public.org_absences) THEN res := res || ('ok 09 rien de lisible ' || n);
    ELSE ko := ko+1; res := res || ('ECHEC 09 lecture ' || n); END IF;
  END LOOP;

  -- 15 · la personne allonge ; l'administrateur valide une fenêtre ouverte avant
  PERFORM set_config('request.jwt.claim.sub', P::text, true);
  PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, '[]', true, d0, d0 + 4, req);
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  FOR n IN 1..3 LOOP
    BEGIN
      IF n = 1 THEN PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, '[]', false, d0, d0 + 4, req);
      ELSIF n = 2 THEN PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, '[]', false, d0, d0 + 6, NULL);
      ELSE PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, '[]', false); END IF;
      ko := ko+1; res := res || ('ECHEC 15 absence ecrasee ' || n);
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'absence_changed' AND EXISTS (SELECT 1 FROM public.org_absences
           WHERE id = ab AND end_day = d0 + 6 AND cover_requested_at = req)
      THEN res := res || ('ok 15 absence changee : refus, rien d ecrase ' || n);
      ELSE ko := ko+1; res := res || ('ECHEC 15 ' || n || ' ' || SQLERRM); END IF;
    END;
  END LOOP;

  -- 16 · élément qui n'est plus à couvrir : plus tard, avant et pas en retard,
  -- projet plus tard, tâche d'une autre organisation (lue par P, membre des deux)
  FOREACH ch IN ARRAY ARRAY[
    jsonb_build_object('kind','task','id',T4,'action','reassign','to',C),
    jsonb_build_object('kind','task','id',T4,'action','postpone','day',d0 + 12),
    jsonb_build_object('kind','task','id',T5,'action','reassign','to',C),
    jsonb_build_object('kind','project','id',P3,'action','reassign','to',C),
    jsonb_build_object('kind','task','id',TX,'action','postpone','day',d0 + 12)
  ] LOOP
    PERFORM set_config('request.jwt.claim.sub', (CASE WHEN ch->>'id' = TX::text THEN P ELSE A END)::text, true);
    BEGIN
      PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, jsonb_build_array(ch), true, d0, d0 + 6, req);
      ko := ko+1; res := res || ('ECHEC 16 accepte ' || ch::text);
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'absence_stale_item' THEN res := res || ('ok 16 refus ' || right(ch->>'id', 8) || ' ' || (ch->>'action'));
      ELSE ko := ko+1; res := res || ('ECHEC 16 ' || SQLERRM || ' ' || ch::text); END IF;
    END;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);

  -- 17 · un retard reste à couvrir. `temoin` annule l'essai, `n` survit.
  n := 0;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, jsonb_build_array(
      jsonb_build_object('kind','task','id',T6,'action','reassign','to',C)), true, d0, d0 + 6, req);
    SELECT count(*) INTO n FROM public.team_tasks WHERE id = T6 AND assignee_ids = ARRAY[C];
    RAISE EXCEPTION 'temoin';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'temoin' AND n = 1 THEN res := res || 'ok 17 tache en retard confiee'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 17 ' || SQLERRM); END IF;
  END;

  -- 18 · C ne voit pas P2 : ni la tâche, ni le projet
  FOREACH ch IN ARRAY ARRAY[
    jsonb_build_object('kind','task','id',T7,'action','reassign','to',C),
    jsonb_build_object('kind','project','id',P2,'action','reassign','to',C)
  ] LOOP
    BEGIN
      PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, jsonb_build_array(ch), true, d0, d0 + 6, req);
      ko := ko+1; res := res || ('ECHEC 18 confie a qui ne voit pas ' || (ch->>'kind'));
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'absence_target_blind' THEN res := res || ('ok 18 ne voit pas : refus ' || (ch->>'kind'));
      ELSE ko := ko+1; res := res || ('ECHEC 18 ' || SQLERRM); END IF;
    END;
  END LOOP;

  -- 19 · il le voit : 1 membre du projet, 2 de l'équipe, 3 d'une équipe associée, 4 encadre P
  FOR i IN 1..4 LOOP
    n := 0;
    BEGIN
      EXECUTE 'RESET ROLE';
      IF i = 1 THEN INSERT INTO public.team_project_members(project_id,user_id,org_id,role) VALUES (P2,C,O,'contributor');
      ELSIF i = 2 THEN INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,C);
      ELSIF i = 3 THEN
        INSERT INTO public.org_teams(id,org_id,name) VALUES ('20000000-0000-0000-0000-000000001275',O,'EQ2');
        INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES ('20000000-0000-0000-0000-000000001275',O,C);
        INSERT INTO public.team_project_teams(project_id,team_id,org_id) VALUES (P2,'20000000-0000-0000-0000-000000001275',O);
      ELSE UPDATE public.organization_members SET manager_id = C WHERE org_id = O AND user_id = P; END IF;
      EXECUTE 'SET LOCAL ROLE authenticated';
      PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, jsonb_build_array(
        jsonb_build_object('kind','task','id',T7,'action','reassign','to',C),
        jsonb_build_object('kind','project','id',P2,'action','reassign','to',C)), true, d0, d0 + 6, req);
      -- Relu par C : il voit bien ce qu'on lui confie.
      PERFORM set_config('request.jwt.claim.sub', C::text, true);
      SELECT count(*) INTO n FROM public.team_tasks t JOIN public.team_projects q ON q.id = t.project_id
       WHERE t.id = T7 AND t.assignee_ids = ARRAY[C] AND q.owner_id = C;
      RAISE EXCEPTION 'temoin';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'temoin' AND n = 1 THEN res := res || ('ok 19 voit le projet : accepte ' || i);
      ELSE ko := ko+1; res := res || ('ECHEC 19 ' || i || ' ' || SQLERRM); END IF;
    END;
  END LOOP;

  -- 20 · sans `task.editAny`, on reporte sa tâche mais on ne la confie pas
  EXECUTE 'RESET ROLE';
  INSERT INTO public.org_member_permissions(org_id,user_id,can_edit_any_task) VALUES (O,P,false);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', P::text, true);
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 5, ab, jsonb_build_array(
      jsonb_build_object('kind','task','id',T6,'action','reassign','to',C)), true, d0, d0 + 6, req);
    ko := ko+1; res := res || 'ECHEC 20a tache confiee sans droit'::text;
  EXCEPTION WHEN insufficient_privilege THEN
    IF EXISTS (SELECT 1 FROM public.org_absences WHERE id = ab AND end_day = d0 + 6)
    THEN res := res || 'ok 20a sans task.editAny : refus, absence inchangee'::text;
    ELSE ko := ko+1; res := res || 'ECHEC 20a absence modifiee'::text; END IF;
  END;
  n := 0;
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 6, ab, jsonb_build_array(
      jsonb_build_object('kind','task','id',T6,'action','postpone','day',d0 + 9)), true, d0, d0 + 6, req);
    SELECT count(*) INTO n FROM public.team_tasks WHERE id = T6 AND deadline = d0 + 9;
    RAISE EXCEPTION 'temoin';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'temoin' AND n = 1 THEN res := res || 'ok 20b sans task.editAny : report accepte'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 20b ' || SQLERRM); END IF;
  END;

  -- 10 · l'administrateur répond à la demande, projet compris, et la clôt
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  BEGIN
    PERFORM public.save_org_absence(O, P, d0, d0 + 4, ab, jsonb_build_array(
      jsonb_build_object('kind','project','id',P1,'action','reassign','to',C)), false, d0, d0 + 6, req);
    IF EXISTS (SELECT 1 FROM public.team_projects WHERE id = P1 AND owner_id = C)
       AND EXISTS (SELECT 1 FROM public.org_absences WHERE id = ab AND cover_requested_at IS NULL)
    THEN res := res || 'ok 10 admin : projet confie, demande close'::text;
    ELSE ko := ko+1; res := res || 'ECHEC 10 etat'::text; END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko+1; res := res || ('ECHEC 10 ' || SQLSTATE || ' ' || SQLERRM);
  END;

  -- 11 · colonnes non modifiables, même par l'admin
  BEGIN
    UPDATE public.org_absences SET user_id = C WHERE id = ab;
    ko := ko+1; res := res || 'ECHEC 11 user_id modifie'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 11 user_id non modifiable'::text;
  END;

  -- 12 · anon : ni table, ni fonction, ni purge
  EXECUTE 'RESET ROLE';
  IF NOT has_table_privilege('anon', 'public.org_absences', 'SELECT')
     AND NOT has_function_privilege('anon', 'public.save_org_absence(uuid,uuid,date,date,uuid,jsonb,boolean,date,date,timestamptz)', 'EXECUTE')
     AND NOT has_function_privilege('authenticated', 'public.purge_org_absences()', 'EXECUTE')
  THEN res := res || 'ok 12 anon et purge fermes'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 12'::text; END IF;

  -- 13 · passé : la personne et l'admin seulement ; purge à 30 jours
  INSERT INTO public.org_absences(org_id,user_id,start_day,end_day) VALUES
    (O,P,current_date - 12,current_date - 10),(O,P,current_date - 40,current_date - 31);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  SELECT count(*) INTO n FROM public.org_absences WHERE end_day < current_date - 1;
  IF n = 0 THEN res := res || 'ok 13a collegue : passe invisible'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 13a ' || n); END IF;
  PERFORM set_config('request.jwt.claim.sub', P::text, true);
  SELECT count(*) INTO n FROM public.org_absences WHERE end_day < current_date - 1;
  IF n = 2 THEN res := res || 'ok 13b personne : son passe'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 13b ' || n); END IF;
  EXECUTE 'RESET ROLE';
  PERFORM public.purge_org_absences();
  SELECT count(*) INTO n FROM public.org_absences WHERE org_id = O;
  IF n = 2 THEN res := res || 'ok 13c purge : seule la plus ancienne part'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 13c reste ' || n); END IF;

  -- 14 · quitter l'organisation emporte les absences
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = P;
  IF NOT EXISTS (SELECT 1 FROM public.org_absences WHERE user_id = P) THEN res := res || 'ok 14 depart : absences effacees'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 14'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
