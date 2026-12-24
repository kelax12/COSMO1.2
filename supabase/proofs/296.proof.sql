-- Preuve de la mig. 296 (écritures d'OKR en une transaction), acteur par acteur.
--
-- Même forme que `291.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, des cas échouent.
--
-- OKR perso : U propriétaire · V autre compte.
-- OKR d'équipe, organisation O : A admin · C créateur, hors de l'équipe EQ ·
--   G responsable non créateur, dans EQ, sans `okr.delete` · N membre sans
--   `okr.create` · S suspendu (avec le droit) · X compte hors de O.
--
-- Chaque cas s'exécute sous l'identité et le rôle indiqués (rôle NULL : hors
-- session) et annonce son issue : un nombre de lignes, ou le début du refus. Il
-- est annulé aussitôt, sauf « garder ». Un seul client joue la preuve : deux
-- écrans se simulent par une valeur lue avant l'écriture de l'autre.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  U   constant uuid := '00000000-0000-0000-0000-0000000a0296';
  V   constant uuid := '00000000-0000-0000-0000-0000000b0296';
  A   constant uuid := '00000000-0000-0000-0000-0000000c0296';
  C   constant uuid := '00000000-0000-0000-0000-0000000d0296';
  G   constant uuid := '00000000-0000-0000-0000-0000000e0296';
  N   constant uuid := '00000000-0000-0000-0000-0000000f0296';
  S   constant uuid := '00000000-0000-0000-0000-000000100296';
  X   constant uuid := '00000000-0000-0000-0000-000000110296';
  O   constant uuid := '10000000-0000-0000-0000-000000001296';
  EQ  constant uuid := '10000000-0000-0000-0000-000000002296';
  P1  constant uuid := '20000000-0000-0000-0000-000000001296';
  K1  constant uuid := '20000000-0000-0000-0000-000000002296';
  K2  constant uuid := '20000000-0000-0000-0000-000000003296';
  P0  constant uuid := '20000000-0000-0000-0000-000000004296';
  T1  constant uuid := '30000000-0000-0000-0000-000000001296';
  R1  constant uuid := '30000000-0000-0000-0000-000000002296';
  R2  constant uuid := '30000000-0000-0000-0000-000000003296';
  K3  constant uuid := '20000000-0000-0000-0000-000000005296';
  r   record;
  v_got text;
  v_n int;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 296 · Un objectif s'écrit en entier ou pas du tout
-- ═══════════════════════════════════════════════════════════════════
--
-- DIFFÉRÉE : écrite, pas appliquée. Preuve : `supabase/proofs/296.proof.sql`.
--
-- ORDRE : LA MIGRATION D'ABORD, LE CODE ENSUITE.
--   · Migration seule : rien ne change, elle n'ajoute que des fonctions. Le
--     front déjà en ligne et les onglets ouverts continuent d'écrire comme avant.
--   · Code seul : créer ou modifier un objectif, et avancer un résultat clé
--     personnel, échouent avec un message d'erreur (PGRST202, fonction
--     introuvable). Rien n'est écrit à moitié, mais rien n'est écrit : pas de
--     repli vers l'ancien chemin, il ramènerait les écritures coupées.
--   Le jour de l'application, déplacer ce fichier dans `supabase/migration/`.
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
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u1, 'u' || right(u1::text, 8) || '@p296.invalid' FROM unnest(ARRAY[U,V,A,C,G,N,S,X]) u1;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p296.invalid'
    ON CONFLICT (id) DO NOTHING;
  -- Un objectif d'avant la table `key_results` : sa copie JSON seule.
  INSERT INTO public.okrs(id,user_id,title,start_date,end_date,key_results) VALUES (P0,U,'Ancien',current_date,current_date+9,
    '[{"id":"kr-17","title":"Vieux","unit":"","currentValue":2,"targetValue":4,"estimatedTime":10,"completed":false}]');
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P296','P296J',A);
  INSERT INTO public.organization_members(org_id,user_id,role) VALUES (O,A,'admin')
    ON CONFLICT (org_id,user_id) DO UPDATE SET role='admin';
  INSERT INTO public.organization_members(org_id,user_id,role)
    SELECT O, u1, 'member' FROM unnest(ARRAY[C,G,N,S]) u1;
  -- Un droit ne se donne que par quelqu'un qui le porte.
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  INSERT INTO public.org_member_permissions(org_id,user_id,can_create_okr,can_delete_okr)
    VALUES (O,C,true,true),(O,G,true,false),(O,N,false,false),(O,S,true,true)
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_create_okr=EXCLUDED.can_create_okr, can_delete_okr=EXCLUDED.can_delete_okr;
  UPDATE public.organization_members SET suspended_at=now() WHERE org_id=O AND user_id=S;
  INSERT INTO public.org_teams(id,org_id,name,created_by) VALUES (EQ,O,'EQ',A);
  INSERT INTO public.org_team_members(team_id,org_id,user_id,added_by) VALUES (EQ,O,G,A);
  INSERT INTO public.team_okrs(id,org_id,title,created_by) VALUES (T1,O,'T1',A);
  INSERT INTO public.team_key_results(id,okr_id,org_id,title,current_value,target_value) VALUES (R1,T1,O,'R1',2,10),(R2,T1,O,'R2',0,5);

  FOR r IN SELECT * FROM (VALUES
    -- ── Perso ──
    (1, 'creer : objectif et deux resultats cles', U, 'authenticated', $q$SELECT public.create_okr('{"title":"P1","category":"","progress":0,"completed":false,"start_date":"2026-01-01","end_date":"2026-12-31"}', '[{"id":"%10$s","title":"K1","unit":"x","currentValue":3,"targetValue":10,"estimatedTime":30,"completed":false,"weight":1},{"id":"%11$s","title":"K2","unit":"","currentValue":1,"targetValue":4,"estimatedTime":0,"completed":false,"weight":3}]', %9$L::uuid)$q$, '1', true),
    (2, 'creer : tout y est, dans l ordre, journal vide', U, 'authenticated', $q$SELECT 1 FROM public.okrs o WHERE id=%9$L::uuid AND key_results #>> '{0,title}'='K1' AND key_results #>> '{1,title}'='K2' AND (SELECT count(*) FROM public.key_results WHERE okr_id=o.id)=2 AND NOT EXISTS (SELECT 1 FROM public.kr_completions WHERE okr_id=o.id)$q$, '1', false),
    (3, 'creer : un resultat cle illisible refuse le tout', U, 'authenticated', $q$SELECT public.create_okr('{"title":"Coupe","start_date":"2026-01-01","end_date":"2026-12-31"}', '[{"title":"a","completed":true,"completedAt":"2026-01-01"},{"id":"b","title":"b","completedAt":"pas une date"}]')$q$, 'invalid input syntax for type timestamp', true),
    (4, 'creer : aucune trace', NULL::uuid, NULL, $q$SELECT 1 FROM public.okrs WHERE title='Coupe'$q$, '0', false),
    (5, 'creer : sans session', NULL::uuid, 'authenticated', $q$SELECT public.create_okr('{"title":"Z","start_date":"2026-01-01","end_date":"2026-12-31"}', '[]')$q$, 'not_authenticated', false),
    (6, 'creer : anonyme', NULL::uuid, 'anon', $q$SELECT public.create_okr('{"title":"Z"}', '[]')$q$, 'permission denied for function create_okr', false),
    (7, 'creer : plus de 100 resultats cles', U, 'authenticated', $q$SELECT public.create_okr('{"title":"Z","start_date":"2026-01-01","end_date":"2026-12-31"}', (SELECT jsonb_agg('{}'::jsonb) FROM generate_series(1,101)))$q$, 'invalid_input', false),
    (8, 'avancer : autre compte', V, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%10$s', '{"currentValue":9}')$q$, 'not_found', false),
    (9, 'avancer : anonyme', NULL::uuid, 'anon', $q$SELECT public.advance_key_result(%9$L::uuid, '%10$s', '{"currentValue":9}')$q$, 'permission denied for function advance_key_result', false),
    (10, 'avancer : resultat cle inconnu', U, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%6$s', '{"currentValue":9}')$q$, 'not_found', false),
    (11, 'modifier : autre compte', V, 'authenticated', $q$SELECT public.update_okr(%9$L::uuid, '{"title":"Vole"}')$q$, 'not_found', false),
    (12, 'modifier : anonyme', NULL::uuid, 'anon', $q$SELECT public.update_okr(%9$L::uuid, '{"title":"Vole"}')$q$, 'permission denied for function update_okr', false),
    (13, NULL, U, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%10$s', '{"currentValue":4}', 1)$q$, '1', true),
    (14, NULL, U, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%10$s', '{"currentValue":4}', 1)$q$, '1', true),
    (15, 'avancer : deux ecrans font +1 depuis 3, la base a 5', U, 'authenticated', $q$SELECT 1 FROM public.key_results k JOIN public.okrs o ON o.id=k.okr_id WHERE k.id=%10$L::uuid AND k.current_value=5 AND (o.key_results #>> '{0,currentValue}')='5'$q$, '1', false),
    (16, 'avancer : le journal a deux lignes', U, 'authenticated', $q$SELECT 1 FROM public.kr_completions WHERE kr_id=%10$L::uuid AND user_id=%1$L::uuid AND kr_title='K1' AND okr_title='P1'$q$, '2', false),
    (17, 'avancer : progression ponderee (50 + 3 x 25) / 4 = 31', U, 'authenticated', $q$SELECT 1 FROM public.okrs WHERE id=%9$L::uuid AND progress=31 AND NOT completed$q$, '1', false),
    (18, NULL, U, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%10$s', '{"currentValue":4}')$q$, '1', true),
    (19, 'baisser : une ligne sort du journal', U, 'authenticated', $q$SELECT 1 FROM public.kr_completions WHERE kr_id=%10$L::uuid$q$, '1', false),
    (20, NULL, U, 'authenticated', $q$SELECT public.advance_key_result(%9$L::uuid, '%11$s', '{"currentValue":251,"completed":true}')$q$, '1', true),
    (21, 'B18 : 250 unites, 100 lignes', U, 'authenticated', $q$SELECT 1 FROM public.kr_completions WHERE kr_id=%11$L::uuid$q$, '100', false),
    (22, 'terminer : date posee', U, 'authenticated', $q$SELECT 1 FROM public.key_results WHERE id=%11$L::uuid AND completed AND completed_at IS NOT NULL$q$, '1', false),
    (23, 'B17 : cible a zero, 0 pour cent et jamais atteint', U, 'authenticated', $q$SELECT 1 FROM public.advance_key_result(%9$L::uuid, '%11$s', '{"targetValue":0}') x WHERE x.progress=10 AND NOT x.completed$q$, '1', false),
    (24, 'un ecart ne passe pas sous zero', U, 'authenticated', $q$SELECT 1 FROM public.advance_key_result(%9$L::uuid, '%10$s', '{}', -50) x WHERE (x.key_results #>> '{0,currentValue}')='0'$q$, '1', false),
    (25, 'modifier : ouverte a 3, la base est a 4, le renommage garde 4', U, 'authenticated', $q$SELECT public.update_okr(%9$L::uuid, '{"title":"P1b"}', '[{"id":"%11$s","title":"K2","currentValue":251,"targetValue":4,"completed":true,"weight":3},{"id":"%10$s","title":"K1b","currentValue":3,"targetValue":10,"estimatedTime":30,"completed":false,"weight":1}]', '{"%10$s":3,"%11$s":251}')$q$, '1', true),
    (26, 'modifier : valeur, ordre, titre et journal', U, 'authenticated', $q$SELECT 1 FROM public.okrs o WHERE id=%9$L::uuid AND title='P1b' AND key_results #>> '{1,title}'='K1b' AND key_results #>> '{1,currentValue}'='4' AND (SELECT count(*) FROM public.kr_completions WHERE kr_id=%10$L::uuid)=1$q$, '1', false),
    (27, 'modifier : un resultat cle illisible refuse le tout', U, 'authenticated', $q$SELECT public.update_okr(%9$L::uuid, '{"title":"Coupe"}', '[{"id":"%10$s","title":"K1c","currentValue":9,"targetValue":10},{"title":"n","completedAt":"non"}]')$q$, 'invalid input syntax for type timestamp', true),
    (28, 'modifier : rien n a bouge', U, 'authenticated', $q$SELECT 1 FROM public.okrs o WHERE id=%9$L::uuid AND title='P1b' AND (SELECT count(*) FROM public.key_results WHERE okr_id=o.id)=2 AND (SELECT count(*) FROM public.kr_completions WHERE okr_id=o.id)=101$q$, '1', false),
    (29, 'modifier : un champ seul ne touche pas aux resultats cles', U, 'authenticated', $q$SELECT 1 FROM public.update_okr(%9$L::uuid, '{"description":"d","progress":12}') x WHERE x.description='d' AND x.progress=12 AND x.title='P1b' AND jsonb_array_length(x.key_results)=2$q$, '1', false),
    (30, NULL, U, 'authenticated', $q$INSERT INTO public.key_results(id,okr_id,user_id,title) VALUES (%18$L::uuid,%9$L::uuid,%1$L::uuid,'Ajoute ailleurs')$q$, '1', true),
    (31, 'modifier : retirer K2, garder celui ajoute ailleurs', U, 'authenticated', $q$SELECT public.update_okr(%9$L::uuid, '{}', '[{"id":"%10$s","title":"K1b","currentValue":4,"targetValue":10,"weight":1}]', '{"%10$s":4,"%11$s":251}')$q$, '1', true),
    (32, 'modifier : K2 parti avec son journal', U, 'authenticated', $q$SELECT 1 FROM public.okrs o WHERE id=%9$L::uuid AND jsonb_array_length(key_results)=2 AND key_results #>> '{1,title}'='Ajoute ailleurs' AND NOT EXISTS (SELECT 1 FROM public.kr_completions WHERE kr_id=%11$L::uuid)$q$, '1', false),
    (33, NULL, U, 'authenticated', $q$SELECT public.advance_key_result(%12$L::uuid, 'kr-17', '{"currentValue":3}', 1)$q$, '1', true),
    (34, 'objectif ancien : verse dans la table et avance', U, 'authenticated', $q$SELECT 1 FROM public.key_results k WHERE okr_id=%12$L::uuid AND current_value=3 AND (SELECT count(*) FROM public.kr_completions WHERE kr_id=k.id)=1$q$, '1', false),
    (35, NULL, U, 'authenticated', $q$DELETE FROM public.okrs WHERE id=%9$L::uuid$q$, '1', true),
    (36, 'annuler : objectif et journal reviennent ensemble', U, 'authenticated', $q$SELECT public.create_okr('{"title":"P1b","start_date":"2026-01-01","end_date":"2026-12-31"}', '[{"id":"%10$s","title":"K1b","currentValue":4,"targetValue":10}]', %9$L::uuid, (SELECT jsonb_agg(jsonb_build_object('kr_id', CASE WHEN g=1 THEN %11$L ELSE %10$L END, 'completed_at', '2026-02-03T10:00:00Z', 'kr_title','K1','okr_title','P1')) FROM generate_series(1,150) g))$q$, '1', true),
    (37, 'annuler : 100 lignes au plus, a leur date, sans resultat cle etranger', U, 'authenticated', $q$SELECT 1 FROM public.kr_completions WHERE okr_id=%9$L::uuid AND kr_id=%10$L::uuid AND completed_at='2026-02-03T10:00:00Z'$q$, '99', false),
    (38, 'annuler : prendre l identifiant d un autre compte', V, 'authenticated', $q$SELECT public.create_okr('{"title":"V","start_date":"2026-01-01","end_date":"2026-12-31"}', '[]', %9$L::uuid)$q$, 'duplicate key value', false),
    -- ── Équipe ──
    (50, 'equipe, creer : C pour une equipe dont il n est pas', C, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"E1","audience":"teams"}', ARRAY[%8$L::uuid], '{}', '[{"title":"a","current_value":5,"target_value":5,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]},{"title":"b","current_value":0,"target_value":5,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":["%4$s"]}]')$q$, '1', true),
    (51, 'equipe, creer : liens, resultats cles et ordre', NULL::uuid, NULL, $q$SELECT 1 FROM public.team_okrs o WHERE title='E1' AND audience='teams' AND created_by=%3$L::uuid AND (SELECT count(*) FROM public.team_okr_teams WHERE okr_id=o.id)=1 AND (SELECT string_agg(title || completed::text, ',' ORDER BY created_at) FROM public.team_key_results WHERE okr_id=o.id)='atrue,bfalse'$q$, '1', false),
    (52, 'equipe, creer : personnes nommees', C, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"E2","audience":"custom"}', '{}', ARRAY[%5$L::uuid], '[]')$q$, '1', false),
    (53, 'equipe, creer : responsable hors de l organisation', C, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"Coupe"}', '{}', '{}', '[{"title":"a","current_value":0,"target_value":5,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[],"assignee_id":"%6$s"}]')$q$, 'Assignee must be a member', true),
    (54, 'equipe, creer : aucune trace', NULL::uuid, NULL, $q$SELECT 1 FROM public.team_okrs WHERE title='Coupe'$q$, '0', false),
    (55, 'equipe, creer : membre sans droit', N, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"Z"}', '{}', '{}', '[]')$q$, '42501', false),
    (56, 'equipe, creer : suspendu', S, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"Z"}', '{}', '{}', '[]')$q$, '42501', false),
    (57, 'equipe, creer : hors de l organisation', X, 'authenticated', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"Z"}', '{}', '{}', '[]')$q$, '42501', false),
    (58, 'equipe, creer : anonyme', NULL::uuid, 'anon', $q$SELECT public.create_team_okr(%7$L::uuid, '{"title":"Z"}', '{}', '{}', '[]')$q$, 'permission denied for function create_team_okr', false),
    (60, 'equipe, modifier : membre sans droit', N, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'not_allowed', false),
    (61, 'equipe, modifier : suspendu', S, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'not_allowed', false),
    (62, 'equipe, modifier : hors de l organisation', X, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'not_allowed', false),
    (63, 'equipe, modifier : anonyme', NULL::uuid, 'anon', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'permission denied for function update_team_okr', false),
    (64, 'audience : membre sans droit', N, 'authenticated', $q$SELECT public.set_team_okr_audience(%13$L::uuid, 'org', NULL, NULL)$q$, 'not_allowed', false),
    (65, 'audience : suspendu', S, 'authenticated', $q$SELECT public.set_team_okr_audience(%13$L::uuid, 'org', NULL, NULL)$q$, 'not_allowed', false),
    (66, 'audience : hors de l organisation', X, 'authenticated', $q$SELECT public.set_team_okr_audience(%13$L::uuid, 'org', NULL, NULL)$q$, 'not_allowed', false),
    (67, 'audience : anonyme', NULL::uuid, 'anon', $q$SELECT public.set_team_okr_audience(%13$L::uuid, 'org', NULL, NULL)$q$, 'permission denied for function set_team_okr_audience', false),
    (70, 'un collegue avance R1 de 2 a 5', N, 'authenticated', $q$UPDATE public.team_key_results SET current_value=5 WHERE id=%14$L::uuid AND current_value=2$q$, '1', true),
    (71, 'avancer depuis une valeur perimee ne touche rien', G, 'authenticated', $q$UPDATE public.team_key_results SET current_value=3 WHERE id=%14$L::uuid AND current_value=2$q$, '0', false),
    (72, 'equipe, modifier : fiche ouverte a 2, renommer garde 5', G, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"T1b"}', NULL, NULL, '[{"id":"%14$s","title":"R1b","current_value":2,"target_value":10,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]},{"id":"%15$s","title":"R2","current_value":5,"target_value":5,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]},{"title":"R3","current_value":0,"target_value":5,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]}]', '{"%14$s":2,"%15$s":0}')$q$, '1', true),
    (73, 'equipe, modifier : tout y est', G, 'authenticated', $q$SELECT 1 FROM public.team_okrs WHERE id=%13$L::uuid AND title='T1b' AND (SELECT string_agg(title || current_value || completed::text, ',' ORDER BY title) FROM public.team_key_results WHERE okr_id=%13$L::uuid)='R1b5false,R25true,R30false'$q$, '1', false),
    (74, 'equipe, modifier : changer une valeur avancee entre-temps', G, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Coupe"}', NULL, NULL, '[{"id":"%14$s","title":"R1","current_value":3,"target_value":10,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]}]', '{"%14$s":2}')$q$, 'kr_value_changed', true),
    (75, 'equipe, modifier : R3 ajoute entre-temps n est pas retire', C, 'authenticated', $q$SELECT 1 FROM public.update_team_okr(%13$L::uuid, '{}', NULL, NULL, '[{"id":"%14$s","title":"R1b","current_value":5,"target_value":10,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]}]', '{"%14$s":5,"%15$s":5}') WHERE (SELECT count(*) FROM public.team_key_results WHERE okr_id=%13$L::uuid)=3$q$, '1', true),
    (76, 'equipe, modifier : R2 retire, R3 reste, titre intact', C, 'authenticated', $q$SELECT 1 FROM public.team_okrs WHERE id=%13$L::uuid AND title='T1b' AND (SELECT string_agg(title, ',' ORDER BY title) FROM public.team_key_results WHERE okr_id=%13$L::uuid)='R1b,R3'$q$, '1', false),
    (77, 'equipe, modifier : retirer sans okr.delete', G, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Coupe"}', NULL, NULL, '[]')$q$, 'not_allowed', true),
    (78, NULL, NULL::uuid, NULL, $q$UPDATE public.team_key_results SET current_value=10, completed=true, completed_at='2026-01-02T00:00:00Z' WHERE id=%14$L::uuid$q$, '1', true),
    (79, NULL, C, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{}', NULL, NULL, '[{"id":"%14$s","title":"R1b","current_value":10,"target_value":10,"weight":1,"estimated_time":30,"progress_mode":"manual","contributor_ids":[]}]', '{"%14$s":10}')$q$, '1', true),
    (80, 'equipe, modifier : la date d achevement reste', C, 'authenticated', $q$SELECT 1 FROM public.team_key_results WHERE id=%14$L::uuid AND completed AND completed_at='2026-01-02T00:00:00Z'$q$, '1', false),
    (81, 'audience : un responsable non createur la reserve a N', G, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"T1c","audience":"custom"}', '{}', ARRAY[%5$L::uuid])$q$, '1', true),
    (82, 'audience : N le voit, lien et titre ecrits', N, 'authenticated', $q$SELECT 1 FROM public.team_okrs o WHERE id=%13$L::uuid AND title='T1c' AND audience='custom' AND EXISTS (SELECT 1 FROM public.team_okr_members WHERE okr_id=o.id AND user_id=%5$L::uuid)$q$, '1', false),
    (83, 'audience : G ne le voit plus et ne le modifie plus', G, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'not_allowed', false),
    (84, 'audience : G ne se la rouvre pas', G, 'authenticated', $q$SELECT public.set_team_okr_audience(%13$L::uuid, 'org', '{}', '{}')$q$, 'not_allowed', false),
    (85, 'audience : l admin la rouvre a tous', A, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"audience":"org"}', '{}', '{}')$q$, '1', true),
    (86, 'audience : G le revoit', G, 'authenticated', $q$SELECT 1 FROM public.team_okrs WHERE id=%13$L::uuid AND audience='org'$q$, '1', false),
    (87, NULL, A, 'authenticated', $q$SELECT public.trash_team_okr(%13$L::uuid)$q$, '1', true),
    (88, 'equipe, modifier : objectif a la corbeille', A, 'authenticated', $q$SELECT public.update_team_okr(%13$L::uuid, '{"title":"Z"}')$q$, 'not_allowed', false),
    (90, 'aucune fonction ouverte a l anonyme', NULL::uuid, NULL, $q$SELECT 1 FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('okr_num','okr_kr_id','okr_kr_rows','okr_kr_snapshot','okr_progress','okr_journal','okr_lock','create_okr','update_okr','advance_key_result','set_team_okr_audience','create_team_okr','update_team_okr') AND NOT has_function_privilege('anon', p.oid, 'EXECUTE') AND has_function_privilege('authenticated', p.oid, 'EXECUTE') AND (NOT p.prosecdef OR p.proname='set_team_okr_audience')$q$, '13', false)
  ) c(rang, cas, qui, role_sql, requete, attendu, garder) ORDER BY rang LOOP
    BEGIN
      PERFORM set_config('request.jwt.claim.sub', COALESCE(r.qui::text, ''), true);
      IF r.role_sql IS NOT NULL THEN EXECUTE format('SET LOCAL ROLE %I', r.role_sql); END IF;
      EXECUTE format(r.requete, U, V, C, G, N, X, O, EQ, P1, K1, K2, P0, T1, R1, R2, A, S, K3);
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_got := v_n::text;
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
