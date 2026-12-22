-- ═══════════════════════════════════════════════════════════════════
-- 281 · Planification des e-mails programmés (ACTIVATION, lot 12)
-- ═══════════════════════════════════════════════════════════════════
--
-- C'est le seul geste qui met K1 et J3 en marche. À appliquer APRÈS la 280
-- et APRÈS le déploiement d'`org-scheduled-mail` et d'`org-mail-unsubscribe`.
--
-- Toutes les demi-heures, à :02 et :32 : la FONCTION décide, dans le fuseau de
-- chaque organisation, si c'est lundi 7 h 30 (ou le 1er du mois). Aucune
-- heure locale ni changement d'heure ne sont codés ici.
--
-- ⚠️ `cron_invoke` est reprise de la mig. 245, à une ligne près. Relire le
--    corps vivant (`pg_get_functiondef`) avant d'appliquer : s'il a changé
--    depuis le 2026-12-22, reporter la ligne ajoutée sur le corps vivant.
-- ⚠️ À faire dans le même commit : ajouter le job à `scripts/check-cron-runs.mjs`
--    une fois son premier `ok` lu dans `cron_runs`, et la fonction au témoin
--    `src/edge-cron-lease.guard.test.ts`.
-- Retour arrière : SELECT cron.unschedule('cosmo-org-scheduled-mail');
-- ═══════════════════════════════════════════════════════════════════

BEGIN;

CREATE OR REPLACE FUNCTION public.cron_invoke(p_job text)
RETURNS bigint
LANGUAGE plpgsql
SET search_path TO ''
AS $$
DECLARE
  v_path   text;
  v_url    text;
  v_secret text;
  v_req    bigint;
  v_id     bigint;
BEGIN
  v_path := CASE p_job
    WHEN 'org-webhook-dispatch' THEN 'org-webhook-dispatch'
    WHEN 'org-digest-hourly'    THEN 'org-digest?mode=hourly'
    WHEN 'org-digest-daily'     THEN 'org-digest?mode=daily'
    WHEN 'renewal-notice'       THEN 'renewal-notice'
    WHEN 'seat-alert'           THEN 'seat-alert'
    WHEN 'inactive-accounts'    THEN 'inactive-accounts'
    WHEN 'org-scheduled-mail'   THEN 'org-scheduled-mail'
  END;
  IF v_path IS NULL THEN
    RAISE EXCEPTION 'cron_invoke : job inconnu (%)', p_job USING ERRCODE = '22023';
  END IF;

  SELECT s.decrypted_secret INTO v_url
    FROM vault.decrypted_secrets s WHERE s.name = 'cosmo_project_url';
  SELECT s.decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets s WHERE s.name = 'cosmo_cron_secret';

  -- Secret absent = une ligne en échec, jamais un silence.
  IF coalesce(v_url, '') = '' OR coalesce(v_secret, '') = '' THEN
    INSERT INTO public.cron_runs (job, finished_at, status, detail)
    VALUES (p_job, now(), 'config_missing',
            'secret Vault absent : cosmo_project_url ou cosmo_cron_secret')
    RETURNING id INTO v_id;
    RETURN v_id;
  END IF;

  -- 300 s : au-delà de la limite d'exécution d'une Edge Function (150 s en
  -- Free, 400 s au-dessus), pour que ce soit la fonction qui tranche, pas le
  -- client. Corps vide : chaque fonction lit sa sélection en base.
  v_req := net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/' || v_path,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    timeout_milliseconds := 300000
  );

  INSERT INTO public.cron_runs (job, request_id) VALUES (p_job, v_req) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname = 'cosmo-org-scheduled-mail';
SELECT cron.schedule('cosmo-org-scheduled-mail', '2,32 * * * *', $cron$SELECT public.cron_invoke('org-scheduled-mail');$cron$);

COMMIT;
