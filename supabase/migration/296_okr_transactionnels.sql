-- ═══════════════════════════════════════════════════════════════════
-- 296 · Un objectif s'écrit en entier ou pas du tout
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224023711), relue au catalogue. Preuve : `supabase/proofs/296.proof.sql`.
--
-- ORDRE : LA MIGRATION D'ABORD, LE CODE ENSUITE.
--   · Migration seule : rien ne change, elle n'ajoute que des fonctions. Le
--     front déjà en ligne et les onglets ouverts continuent d'écrire comme avant.
--   · Code seul : créer ou modifier un objectif, et avancer un résultat clé
--     personnel, échouent avec un message d'erreur (PGRST202, fonction
--     introuvable). Rien n'est écrit à moitié, mais rien n'est écrit : pas de
--     repli vers l'ancien chemin, il ramènerait les écritures coupées.
--
-- Une fonction est une transaction : objectif, résultats clés, journal, équipes
-- et personnes passent ensemble. L'objectif est verrouillé d'abord, ce qui met
-- en file deux écritures du même objectif.
--
-- OKR PERSO
--   · `create_okr`          objectif, résultats clés, et le journal d'un « Annuler ».
--   · `update_okr`          champs fournis, résultats clés, écart au journal.
--   · `advance_key_result`  un résultat clé. `p_step` ajoute un écart à la
--                           valeur en base ; sans lui, la valeur saisie remplace.
-- OKR D'ÉQUIPE
--   · `create_team_okr`, `update_team_okr`.
--
-- `p_opened` : { id du résultat clé : valeur lue à l'ouverture de la fiche }. Une
-- valeur que la personne n'a pas changée garde celle de la base, et un résultat
-- clé ajouté entre-temps n'est pas retiré. En équipe, changer une valeur qu'un
-- collègue vient d'avancer est refusé (`kr_value_changed`).
--
-- DROITS : tout est SECURITY INVOKER, les policies et les triggers restent les
-- gardes. Seule exception, `set_team_okr_audience` : changer l'audience et les
-- liens passe par un état où un responsable non créateur ne voit plus
-- l'objectif, et la policy refuserait la seconde moitié. Elle vérifie une fois,
-- avant tout changement, exactement la règle de `team_okrs_update`.
--
-- Idempotente.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ── Outils des OKR perso ────────────────────────────────────────────

-- Un nombre venu du JSON, ou sa valeur par défaut (absent, vide, NaN).
CREATE OR REPLACE FUNCTION public.okr_num(p_raw text, p_default numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT CASE WHEN p_raw ~ '^\s*-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]{1,2})?\s*$'
              THEN p_raw::numeric ELSE p_default END;
$function$;

-- Les plus anciens résultats clés n'ont pas un UUID pour identifiant : le même
-- identifiant donne toujours le même UUID, dans le même objectif.
CREATE OR REPLACE FUNCTION public.okr_kr_id(p_okr uuid, p_raw text)
RETURNS uuid
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT CASE
    WHEN p_raw ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p_raw::uuid
    ELSE md5(p_okr::text || ':' || coalesce(p_raw, ''))::uuid
  END;
$function$;

-- Les résultats clés d'un tableau JSON (forme `KeyResult` du front), en colonnes.
CREATE OR REPLACE FUNCTION public.okr_kr_rows(p_okr uuid, p_krs jsonb)
RETURNS TABLE (
  ord bigint, raw_id text, id uuid, title text, unit text, current_value numeric,
  target_value numeric, estimated_time integer, completed boolean,
  completed_at timestamptz, weight integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT e.ord,
         e.k ->> 'id',
         public.okr_kr_id(p_okr, e.k ->> 'id'),
         coalesce(e.k ->> 'title', ''),
         coalesce(e.k ->> 'unit', ''),
         public.okr_num(e.k ->> 'currentValue', 0),
         public.okr_num(e.k ->> 'targetValue', 0),
         round(greatest(public.okr_num(e.k ->> 'estimatedTime', 0), 0))::integer,
         coalesce((e.k ->> 'completed')::boolean, false),
         nullif(e.k ->> 'completedAt', '')::timestamptz,
         least(greatest(round(public.okr_num(e.k ->> 'weight', 1)), 1), 10)::integer
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_krs) = 'array' THEN p_krs ELSE '[]'::jsonb END)
         WITH ORDINALITY AS e(k, ord);
$function$;

-- Copie JSON des résultats clés, gardée dans `okrs.key_results` : elle porte
-- l'ordre saisi. `p_order` : les identifiants dans l'ordre voulu.
CREATE OR REPLACE FUNCTION public.okr_kr_snapshot(p_okr uuid, p_order uuid[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id', k.id, 'title', k.title, 'unit', k.unit,
           'currentValue', k.current_value, 'targetValue', k.target_value,
           'estimatedTime', k.estimated_time, 'completed', k.completed,
           'completedAt', k.completed_at, 'weight', k.weight
         ) ORDER BY array_position(p_order, k.id) NULLS LAST, k.created_at, k.id), '[]'::jsonb)
    FROM public.key_results k
   WHERE k.okr_id = p_okr;
$function$;

-- Miroir de `recalcProgress` (src/modules/okrs/progress.ts) : moyenne pondérée,
-- chaque résultat borné à [0, 100], une cible nulle compte 0 sans diviser (B17).
-- `round(…, 6)` : un tiers fois trois doit refaire un entier avant l'arrondi au demi.
CREATE OR REPLACE FUNCTION public.okr_progress(p_okr uuid, OUT progress integer, OUT completed boolean)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT coalesce(floor(round(
           sum(CASE WHEN k.target_value > 0
                    THEN least(greatest(k.current_value * 100 / k.target_value, 0), 100) * k.weight
                    ELSE 0 END) / sum(k.weight), 6) + 0.5), 0)::integer,
         coalesce(bool_and(k.target_value > 0 AND k.current_value >= k.target_value), false)
    FROM public.key_results k
   WHERE k.okr_id = p_okr;
$function$;

-- Journal `kr_completions` : une ligne par unité gagnée, les plus récentes
-- retirées en cas de baisse. 100 lignes au plus par écriture (B18). L'arrondi est
-- celui de `Math.round`.
CREATE OR REPLACE FUNCTION public.okr_journal(p_okr uuid, p_kr uuid, p_before numeric, p_after numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_delta numeric := floor(p_after - p_before + 0.5);
BEGIN
  IF v_delta > 0 THEN
    INSERT INTO public.kr_completions (user_id, kr_id, okr_id, completed_at, kr_title, okr_title)
    SELECT auth.uid(), k.id, o.id, now(), k.title, o.title
      FROM public.key_results k
      JOIN public.okrs o ON o.id = k.okr_id
     CROSS JOIN generate_series(1, least(v_delta, 100)::integer)
     WHERE k.id = p_kr AND o.id = p_okr;
  ELSIF v_delta < 0 THEN
    DELETE FROM public.kr_completions
     WHERE id IN (
       SELECT c.id FROM public.kr_completions c
        WHERE c.kr_id = p_kr AND c.user_id = auth.uid()
        ORDER BY c.completed_at DESC, c.id
        LIMIT least(-v_delta, 100)::integer
     );
  END IF;
END;
$function$;

-- Verrouille l'objectif et le rend. Un objectif d'avant la table `key_results`
-- n'a que sa copie JSON : elle est versée dans la table au passage.
CREATE OR REPLACE FUNCTION public.okr_lock(p_okr uuid)
RETURNS public.okrs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_row public.okrs;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_row FROM public.okrs WHERE id = p_okr FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.key_results WHERE okr_id = p_okr) THEN
    INSERT INTO public.key_results
      (id, okr_id, user_id, title, unit, current_value, target_value, estimated_time, completed, completed_at, weight)
    SELECT k.id, p_okr, auth.uid(), k.title, k.unit, k.current_value, k.target_value, k.estimated_time,
           k.completed, CASE WHEN k.completed THEN k.completed_at END, k.weight
      FROM public.okr_kr_rows(p_okr, v_row.key_results) k;
  END IF;
  RETURN v_row;
END;
$function$;

-- ── OKR perso ───────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_okr(
  p_okr jsonb,
  p_key_results jsonb,
  p_id uuid DEFAULT NULL,
  p_completions jsonb DEFAULT NULL
)
RETURNS public.okrs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_id  uuid := coalesce(p_id, gen_random_uuid());
  v_row public.okrs;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_typeof(p_key_results) = 'array' AND jsonb_array_length(p_key_results) > 100 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.okrs (id, user_id, title, description, category, progress, completed, start_date, end_date)
  VALUES (
    v_id, v_uid, p_okr ->> 'title', coalesce(p_okr ->> 'description', ''),
    nullif(p_okr ->> 'category', '')::uuid,
    round(public.okr_num(p_okr ->> 'progress', 0))::integer,
    coalesce((p_okr ->> 'completed')::boolean, false),
    (p_okr ->> 'start_date')::date, (p_okr ->> 'end_date')::date
  );

  INSERT INTO public.key_results
    (id, okr_id, user_id, title, unit, current_value, target_value, estimated_time, completed, completed_at, weight)
  SELECT k.id, v_id, v_uid, k.title, k.unit, k.current_value, k.target_value, k.estimated_time,
         k.completed, CASE WHEN k.completed THEN k.completed_at END, k.weight
    FROM public.okr_kr_rows(v_id, p_key_results) k;

  -- La valeur de départ d'un résultat clé n'entre PAS au journal : elle date
  -- d'avant le suivi. Seul un « Annuler » rejoue le sien, à ses dates d'origine.
  IF jsonb_typeof(p_completions) = 'array' THEN
    INSERT INTO public.kr_completions (user_id, kr_id, okr_id, completed_at, kr_title, okr_title)
    SELECT v_uid, k.id, v_id, (c.j ->> 'completed_at')::timestamptz,
           coalesce(c.j ->> 'kr_title', ''), coalesce(c.j ->> 'okr_title', '')
      FROM jsonb_array_elements(p_completions) WITH ORDINALITY AS c(j, ord)
      JOIN public.key_results k ON k.id = public.okr_kr_id(v_id, c.j ->> 'kr_id') AND k.okr_id = v_id
     WHERE c.ord <= 100;
  END IF;

  UPDATE public.okrs
     SET key_results = public.okr_kr_snapshot(v_id, ARRAY(
           SELECT k.id FROM public.okr_kr_rows(v_id, p_key_results) k ORDER BY k.ord))
   WHERE id = v_id
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_okr(
  p_okr uuid,
  p_patch jsonb,
  p_key_results jsonb DEFAULT NULL,
  p_opened jsonb DEFAULT NULL
)
RETURNS public.okrs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_row  public.okrs;
  v_prev public.key_results;
  v_seen boolean;
  v_ids  uuid[];
  k      record;
BEGIN
  v_row := public.okr_lock(p_okr);

  UPDATE public.okrs SET
    title       = CASE WHEN p_patch ? 'title'       THEN p_patch ->> 'title'                       ELSE title END,
    description = CASE WHEN p_patch ? 'description' THEN coalesce(p_patch ->> 'description', '')   ELSE description END,
    category    = CASE WHEN p_patch ? 'category'    THEN nullif(p_patch ->> 'category', '')::uuid  ELSE category END,
    completed   = CASE WHEN p_patch ? 'completed'   THEN (p_patch ->> 'completed')::boolean        ELSE completed END,
    progress    = CASE WHEN p_patch ? 'progress'    THEN round((p_patch ->> 'progress')::numeric)::integer ELSE progress END,
    start_date  = CASE WHEN p_patch ? 'start_date'  THEN (p_patch ->> 'start_date')::date          ELSE start_date END,
    end_date    = CASE WHEN p_patch ? 'end_date'    THEN (p_patch ->> 'end_date')::date            ELSE end_date END,
    visibility  = CASE WHEN p_patch ? 'visibility'  THEN p_patch ->> 'visibility'                  ELSE visibility END
  WHERE id = p_okr
  RETURNING * INTO v_row;

  IF jsonb_typeof(p_key_results) IS DISTINCT FROM 'array' THEN
    RETURN v_row;
  END IF;
  IF jsonb_array_length(p_key_results) > 100 THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;

  v_ids := ARRAY(SELECT r.id FROM public.okr_kr_rows(p_okr, p_key_results) r ORDER BY r.ord);

  DELETE FROM public.key_results
   WHERE okr_id = p_okr
     AND id <> ALL (v_ids)
     AND (p_opened IS NULL
          OR id IN (SELECT public.okr_kr_id(p_okr, o.key) FROM jsonb_object_keys(p_opened) AS o(key)));

  FOR k IN SELECT * FROM public.okr_kr_rows(p_okr, p_key_results) ORDER BY ord LOOP
    SELECT * INTO v_prev FROM public.key_results WHERE id = k.id AND okr_id = p_okr FOR UPDATE;
    v_seen := FOUND;
    IF v_seen THEN
      -- Avancé ailleurs depuis l'ouverture, et pas retouché ici : la base garde sa valeur.
      IF public.okr_num(p_opened ->> k.raw_id, NULL) = k.current_value
         AND v_prev.current_value <> k.current_value THEN
        k.current_value := v_prev.current_value;
        k.completed := k.target_value > 0 AND k.current_value >= k.target_value;
      END IF;
      UPDATE public.key_results
         SET title = k.title, unit = k.unit, current_value = k.current_value, target_value = k.target_value,
             estimated_time = k.estimated_time, completed = k.completed, weight = k.weight
       WHERE id = k.id;
    ELSE
      INSERT INTO public.key_results
        (id, okr_id, user_id, title, unit, current_value, target_value, estimated_time, completed, completed_at, weight)
      VALUES (k.id, p_okr, auth.uid(), k.title, k.unit, k.current_value, k.target_value, k.estimated_time,
              k.completed, CASE WHEN k.completed THEN k.completed_at END, k.weight);
    END IF;
    PERFORM public.okr_journal(p_okr, k.id, CASE WHEN v_seen THEN v_prev.current_value ELSE 0 END, k.current_value);
  END LOOP;

  UPDATE public.okrs
     SET key_results = public.okr_kr_snapshot(p_okr, v_ids),
         progress = (public.okr_progress(p_okr)).progress
   WHERE id = p_okr
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.advance_key_result(
  p_okr uuid,
  p_kr text,
  p_patch jsonb,
  p_step numeric DEFAULT NULL
)
RETURNS public.okrs
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_row   public.okrs;
  v_prev  public.key_results;
  v_after public.key_results;
  v_order uuid[];
  v_sum   record;
BEGIN
  v_row := public.okr_lock(p_okr);
  v_order := ARRAY(SELECT r.id FROM public.okr_kr_rows(p_okr, v_row.key_results) r ORDER BY r.ord);

  SELECT * INTO v_prev FROM public.key_results
   WHERE id = public.okr_kr_id(p_okr, p_kr) AND okr_id = p_okr FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0002';
  END IF;

  v_after := v_prev;
  IF p_patch ? 'title' THEN v_after.title := p_patch ->> 'title'; END IF;
  IF p_patch ? 'unit' THEN v_after.unit := coalesce(p_patch ->> 'unit', ''); END IF;
  v_after.target_value := public.okr_num(p_patch ->> 'targetValue', v_prev.target_value);
  v_after.estimated_time := round(greatest(public.okr_num(p_patch ->> 'estimatedTime', v_prev.estimated_time), 0))::integer;
  v_after.weight := least(greatest(round(public.okr_num(p_patch ->> 'weight', v_prev.weight)), 1), 10)::integer;
  IF p_step IS NOT NULL THEN
    v_after.current_value := greatest(v_prev.current_value + p_step, 0);
    v_after.completed := v_after.target_value > 0 AND v_after.current_value >= v_after.target_value;
  ELSE
    v_after.current_value := public.okr_num(p_patch ->> 'currentValue', v_prev.current_value);
    v_after.completed := coalesce((p_patch ->> 'completed')::boolean, v_prev.completed);
  END IF;

  UPDATE public.key_results
     SET title = v_after.title, unit = v_after.unit, current_value = v_after.current_value,
         target_value = v_after.target_value, estimated_time = v_after.estimated_time,
         completed = v_after.completed, weight = v_after.weight
   WHERE id = v_prev.id;
  PERFORM public.okr_journal(p_okr, v_prev.id, v_prev.current_value, v_after.current_value);

  SELECT * INTO v_sum FROM public.okr_progress(p_okr);
  UPDATE public.okrs
     SET key_results = public.okr_kr_snapshot(p_okr, v_order),
         progress = v_sum.progress, completed = v_sum.completed
   WHERE id = p_okr
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$function$;

-- ── OKR d'équipe ────────────────────────────────────────────────────

-- Audience, équipes et personnes d'un seul geste. NULL : ne pas toucher.
CREATE OR REPLACE FUNCTION public.set_team_okr_audience(
  p_okr uuid,
  p_audience text,
  p_team_ids uuid[],
  p_member_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_org uuid;
BEGIN
  SELECT o.org_id INTO v_org FROM public.team_okrs o WHERE o.id = p_okr;
  IF auth.uid() IS NULL OR v_org IS NULL
     OR NOT public.my_org_perm(v_org, 'okr.create') OR NOT public.can_access_team_okr(p_okr) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;
  -- Les liens d'abord : `set_team_okr_links` vérifie le droit sur l'état de départ.
  IF p_team_ids IS NOT NULL OR p_member_ids IS NOT NULL THEN
    PERFORM public.set_team_okr_links(p_okr, p_team_ids, p_member_ids);
  END IF;
  IF p_audience IS NOT NULL THEN
    UPDATE public.team_okrs SET audience = p_audience WHERE id = p_okr AND audience <> p_audience;
  END IF;
END;
$function$;

-- Rend { id, created_at, key_result_ids } : relire l'objectif sous RLS
-- échouerait pour qui crée un objectif réservé à une équipe dont il n'est pas.
CREATE OR REPLACE FUNCTION public.create_team_okr(
  p_org uuid,
  p_okr jsonb,
  p_team_ids uuid[],
  p_member_ids uuid[],
  p_key_results jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_id  uuid := gen_random_uuid();
  v_kr  uuid;
  v_ids jsonb := '[]'::jsonb;
  k     record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.team_okrs
    (id, org_id, created_by, created_at, title, description, category_id, start_date, end_date, audience, parent_okr_id)
  VALUES (
    v_id, p_org, auth.uid(), now(), p_okr ->> 'title', nullif(p_okr ->> 'description', ''),
    (p_okr ->> 'category_id')::uuid,
    nullif(p_okr ->> 'start_date', '')::date, nullif(p_okr ->> 'end_date', '')::date,
    coalesce(p_okr ->> 'audience', CASE WHEN cardinality(p_team_ids) > 0 THEN 'teams' ELSE 'org' END),
    (p_okr ->> 'parent_okr_id')::uuid
  );

  INSERT INTO public.team_okr_teams (okr_id, org_id, team_id)
  SELECT v_id, p_org, t.id FROM (SELECT DISTINCT unnest(p_team_ids) AS id LIMIT 20) t;

  INSERT INTO public.team_okr_members (okr_id, org_id, user_id)
  SELECT v_id, p_org, m.id FROM (SELECT DISTINCT unnest(p_member_ids) AS id LIMIT 50) m;

  -- Une milliseconde d'écart par résultat clé : la relecture trie par `created_at`.
  FOR k IN
    SELECT r.*, e.ord FROM jsonb_array_elements(coalesce(p_key_results, '[]'::jsonb)) WITH ORDINALITY AS e(j, ord)
     CROSS JOIN LATERAL jsonb_populate_record(NULL::public.team_key_results, e.j) r
     WHERE e.ord <= 10 ORDER BY e.ord
  LOOP
    v_kr := gen_random_uuid();
    INSERT INTO public.team_key_results
      (id, okr_id, org_id, title, current_value, target_value, unit, assignee_id, weight, estimated_time,
       progress_mode, contributor_ids, completed, completed_at, created_at)
    VALUES (v_kr, v_id, p_org, k.title, least(greatest(k.current_value, 0), k.target_value), k.target_value, k.unit,
            k.assignee_id, k.weight, k.estimated_time, k.progress_mode, k.contributor_ids,
            k.current_value >= k.target_value, CASE WHEN k.current_value >= k.target_value THEN now() END,
            now() + k.ord * interval '1 millisecond');
    v_ids := v_ids || to_jsonb(v_kr);
  END LOOP;

  RETURN jsonb_build_object('id', v_id, 'created_at', now(), 'key_result_ids', v_ids);
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_team_okr(
  p_okr uuid,
  p_patch jsonb,
  p_team_ids uuid[] DEFAULT NULL,
  p_member_ids uuid[] DEFAULT NULL,
  p_key_results jsonb DEFAULT NULL,
  p_opened jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_row    public.team_okrs;
  v_prev   public.team_key_results;
  v_opened numeric;
  v_keep   text[];
  v_drop   uuid[];
  n        integer;
  k        record;
BEGIN
  -- Verrou ET droit : `FOR UPDATE` applique la policy de modification.
  SELECT * INTO v_row FROM public.team_okrs WHERE id = p_okr FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.team_okrs SET
    title       = CASE WHEN p_patch ? 'title'       THEN p_patch ->> 'title'                          ELSE title END,
    description = CASE WHEN p_patch ? 'description' THEN nullif(p_patch ->> 'description', '')        ELSE description END,
    category_id = CASE WHEN p_patch ? 'category_id' THEN (p_patch ->> 'category_id')::uuid            ELSE category_id END,
    start_date  = CASE WHEN p_patch ? 'start_date'  THEN nullif(p_patch ->> 'start_date', '')::date   ELSE start_date END,
    end_date    = CASE WHEN p_patch ? 'end_date'    THEN nullif(p_patch ->> 'end_date', '')::date     ELSE end_date END
  WHERE id = p_okr;

  -- À part : nommer la colonne suffit à rejouer la validation du parent, qui
  -- refuserait un parent inchangé que l'appelant ne voit pas.
  IF p_patch ? 'parent_okr_id' AND (p_patch ->> 'parent_okr_id')::uuid IS DISTINCT FROM v_row.parent_okr_id THEN
    UPDATE public.team_okrs SET parent_okr_id = (p_patch ->> 'parent_okr_id')::uuid WHERE id = p_okr;
  END IF;

  IF jsonb_typeof(p_key_results) = 'array' THEN
    v_keep := ARRAY(SELECT lower(e.j ->> 'id') FROM jsonb_array_elements(p_key_results) WITH ORDINALITY AS e(j, ord)
                     WHERE e.ord <= 10 AND e.j ->> 'id' IS NOT NULL);
    v_drop := ARRAY(SELECT r.id FROM public.team_key_results r
                     WHERE r.okr_id = p_okr AND r.id::text <> ALL (v_keep)
                       AND (p_opened IS NULL OR p_opened ? r.id::text));
    DELETE FROM public.team_key_results WHERE id = ANY (v_drop);
    GET DIAGNOSTICS n = ROW_COUNT;
    -- Sans le droit `okr.delete`, la policy ne retire rien et ne dit rien.
    IF n <> cardinality(v_drop) THEN
      RAISE EXCEPTION 'not_allowed' USING ERRCODE = 'P0001';
    END IF;

    FOR k IN
      SELECT r.title, r.current_value, r.target_value, r.unit, r.assignee_id, r.weight, r.estimated_time,
             r.progress_mode, r.contributor_ids, lower(e.j ->> 'id') AS raw_id, e.ord
        FROM jsonb_array_elements(p_key_results) WITH ORDINALITY AS e(j, ord)
       CROSS JOIN LATERAL jsonb_populate_record(NULL::public.team_key_results, e.j - 'id') r
       WHERE e.ord <= 10 ORDER BY e.ord
    LOOP
      k.current_value := least(greatest(k.current_value, 0), k.target_value);
      SELECT * INTO v_prev FROM public.team_key_results
       WHERE okr_id = p_okr AND id::text = k.raw_id FOR UPDATE;
      IF FOUND THEN
        v_opened := (p_opened ->> k.raw_id)::numeric;
        IF v_opened IS NOT NULL THEN
          IF k.current_value = least(greatest(v_opened, 0), k.target_value) THEN
            k.current_value := v_prev.current_value;
          ELSIF v_prev.current_value <> v_opened THEN
            RAISE EXCEPTION 'kr_value_changed' USING ERRCODE = 'P0001';
          END IF;
        END IF;
        UPDATE public.team_key_results
           SET title = k.title, current_value = k.current_value, target_value = k.target_value, unit = k.unit,
               assignee_id = k.assignee_id, weight = k.weight, estimated_time = k.estimated_time,
               progress_mode = k.progress_mode, contributor_ids = k.contributor_ids,
               completed = k.current_value >= k.target_value,
               completed_at = CASE WHEN k.current_value >= k.target_value THEN coalesce(v_prev.completed_at, now()) END
         WHERE id = v_prev.id;
      ELSE
        INSERT INTO public.team_key_results
          (okr_id, org_id, title, current_value, target_value, unit, assignee_id, weight, estimated_time,
           progress_mode, contributor_ids, completed, completed_at, created_at)
        VALUES (p_okr, v_row.org_id, k.title, k.current_value, k.target_value, k.unit, k.assignee_id, k.weight,
                k.estimated_time, k.progress_mode, k.contributor_ids, k.current_value >= k.target_value,
                CASE WHEN k.current_value >= k.target_value THEN now() END,
                now() + k.ord * interval '1 millisecond');
      END IF;
    END LOOP;
  END IF;

  -- En dernier : ce changement peut retirer l'objectif de la vue de l'appelant.
  IF p_patch ? 'audience' OR p_team_ids IS NOT NULL OR p_member_ids IS NOT NULL THEN
    PERFORM public.set_team_okr_audience(p_okr, p_patch ->> 'audience', p_team_ids, p_member_ids);
  END IF;
END;
$function$;

-- ── Droits d'exécution ──────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.okr_num(text, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_kr_id(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_kr_rows(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_kr_snapshot(uuid, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_progress(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_journal(uuid, uuid, numeric, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.okr_lock(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_okr(jsonb, jsonb, uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_okr(uuid, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.advance_key_result(uuid, text, jsonb, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_team_okr_audience(uuid, text, uuid[], uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_team_okr(uuid, jsonb, uuid[], uuid[], jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_team_okr(uuid, jsonb, uuid[], uuid[], jsonb, jsonb) FROM PUBLIC, anon;

-- Les outils sont appelés par des fonctions INVOKER : l'appelant doit pouvoir
-- les exécuter. Ils ne lui donnent rien que la RLS ne lui donne déjà.
GRANT EXECUTE ON FUNCTION public.okr_num(text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_kr_id(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_kr_rows(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_kr_snapshot(uuid, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_progress(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_journal(uuid, uuid, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.okr_lock(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_okr(jsonb, jsonb, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_okr(uuid, jsonb, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.advance_key_result(uuid, text, jsonb, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_team_okr_audience(uuid, text, uuid[], uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_team_okr(uuid, jsonb, uuid[], uuid[], jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_team_okr(uuid, jsonb, uuid[], uuid[], jsonb, jsonb) TO authenticated;

COMMIT;
