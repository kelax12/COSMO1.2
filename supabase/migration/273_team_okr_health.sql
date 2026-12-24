-- ═══════════════════════════════════════════════════════════════════
-- 273 · Santé déclarée d'un objectif d'entreprise
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175319), relue au catalogue.
--
-- Preuve : `supabase/proofs/273.proof.sql`.
--
--   · Une santé et sa date, rien d'autre : ni note, ni confiance, ni rythme.
--   · Droit : aucune policy nouvelle. `team_okrs_update` (mig. 212) reste seule
--     juge (`okr.create` ET objectif visible) : déclarer = modifier.
--   · La date se déduit au serveur. Redéclarer la même santé la rafraîchit :
--     `UPDATE OF health` se déclenche dès que la colonne est écrite, même à
--     l'identique.
--
-- Ordre : indifférent par rapport au front, qui masque la santé tant que la
-- colonne manque. Idempotente. Une attente de verrou de plus de 5 s annule tout.

BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.team_okrs
  ADD COLUMN IF NOT EXISTS health            TEXT,
  ADD COLUMN IF NOT EXISTS health_updated_at TIMESTAMPTZ;

ALTER TABLE public.team_okrs
  DROP CONSTRAINT IF EXISTS team_okrs_health_check;
ALTER TABLE public.team_okrs
  ADD CONSTRAINT team_okrs_health_check
    CHECK (health IS NULL OR health IN ('on_track', 'at_risk', 'off_track'));

-- INVOKER : ne lit ni n'écrit aucune autre ligne.
CREATE OR REPLACE FUNCTION public.team_okr_health_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  -- La date envoyée par un client n'est jamais retenue.
  NEW.health_updated_at := CASE WHEN NEW.health IS NULL THEN NULL ELSE now() END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.team_okr_health_stamp() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_okr_health_stamp ON public.team_okrs;
CREATE TRIGGER trg_team_okr_health_stamp
  BEFORE INSERT OR UPDATE OF health, health_updated_at ON public.team_okrs
  FOR EACH ROW EXECUTE FUNCTION public.team_okr_health_stamp();

COMMIT;
