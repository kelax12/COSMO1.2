-- ═══════════════════════════════════════════════════════════════════
-- 303 · Avancer un résultat clé n'archive plus l'objectif
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-26 (ledger 20261226190634), relue au catalogue. Preuve : `supabase/proofs/303.proof.sql`.
--
-- `advance_key_result` (mig. 296) recopiait « tous les résultats clés atteints »
-- dans `okrs.completed`, que l'app lit comme « archivé » : l'objectif quittait la
-- liste tout seul. Seul `update_okr` écrit désormais `completed`, sur le geste de
-- la personne. Le reste du corps est celui de la 296, droits conservés.
--
-- ORDRE : la migration d'abord. Seule, elle laisse un objectif atteint dans la
-- liste, sans bouton « Archiver » tant que le front n'est pas en ligne.
-- Idempotente. Aucune donnée modifiée : les objectifs déjà archivés le restent.

BEGIN;

SET LOCAL lock_timeout = '5s';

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

COMMIT;
