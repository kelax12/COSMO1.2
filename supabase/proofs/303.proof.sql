-- Preuve de la mig. 303 (avancer un résultat clé n'archive plus l'objectif).
--
-- Même forme que `296.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans son BEGIN/COMMIT), jamais jouée en production.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, les cas 02 et 05 échouent.
-- U propriétaire · V autre compte.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  U   constant uuid := '00000000-0000-0000-0000-0000000a0303';
  V   constant uuid := '00000000-0000-0000-0000-0000000b0303';
  P1  constant uuid := '20000000-0000-0000-0000-000000001303';
  K1  constant uuid := '20000000-0000-0000-0000-000000002303';
  K2  constant uuid := '20000000-0000-0000-0000-000000003303';
  r   public.okrs;
  v_n int;
BEGIN
  EXECUTE $mig$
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

  UPDATE public.okrs
     SET key_results = public.okr_kr_snapshot(p_okr, v_order),
         progress = (public.okr_progress(p_okr)).progress
   WHERE id = p_okr
  RETURNING * INTO v_row;
  RETURN v_row;
END;
$function$;
$mig$;

  INSERT INTO auth.users (id, email) VALUES (U, 'u303@p303.invalid'), (V, 'v303@p303.invalid');
  PERFORM set_config('request.jwt.claim.sub', U::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM public.create_okr(
    jsonb_build_object('title', 'Preuve 303', 'start_date', '2026-01-01', 'end_date', '2026-12-31'),
    jsonb_build_array(
      jsonb_build_object('id', K1, 'title', 'A', 'currentValue', 0, 'targetValue', 2),
      jsonb_build_object('id', K2, 'title', 'B', 'currentValue', 1, 'targetValue', 1, 'completed', true)),
    P1);

  -- 01 · un résultat avance : progression recalculée, pas d'archivage
  r := public.advance_key_result(P1, K1::text, '{}'::jsonb, 1);
  IF r.progress = 75 AND NOT r.completed THEN res := res || 'ok 01 progression'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 01 %s %s', r.progress, r.completed); END IF;

  -- 02 · tout est atteint : 100 %, toujours pas archivé
  r := public.advance_key_result(P1, K1::text, '{}'::jsonb, 1);
  IF r.progress = 100 AND NOT r.completed THEN res := res || 'ok 02 atteint sans archiver'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 02 %s %s', r.progress, r.completed); END IF;

  -- 03 · le journal suit toujours : deux unités gagnées
  SELECT count(*) INTO v_n FROM public.kr_completions WHERE kr_id = K1;
  IF v_n = 2 THEN res := res || 'ok 03 journal'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 03 %s', v_n); END IF;

  -- 04 · la personne archive
  r := public.update_okr(P1, '{"completed": true}'::jsonb);
  IF r.completed THEN res := res || 'ok 04 archive'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 04'::text; END IF;

  -- 05 · une valeur qui baisse ne désarchive pas
  r := public.advance_key_result(P1, K1::text, '{}'::jsonb, -1);
  IF r.progress = 75 AND r.completed THEN res := res || 'ok 05 reste archive'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 05 %s %s', r.progress, r.completed); END IF;

  -- 06 · un autre compte n'avance rien
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.advance_key_result(P1, K1::text, '{}'::jsonb, 1);
    ko := ko+1; res := res || 'ECHEC 06 autre compte accepte'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'not_found' THEN res := res || 'ok 06 autre compte refuse'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 06 ' || SQLERRM); END IF;
  END;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END;
$proof$;
