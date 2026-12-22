-- ═══════════════════════════════════════════════════════════════════
-- 274 · Historique des points de santé d'un projet, et dernière lecture
--       de sa discussion
-- ═══════════════════════════════════════════════════════════════════
--
-- Preuve : `supabase/proofs/274.proof.sql`.
--
--   · `team_project_health_points` : une ligne par point (santé, date, auteur),
--     écrite par le SERVEUR quand la santé ou la note est écrite. Lisible par qui
--     voit le projet ; aucune écriture pour un client, ni à la main ni par RPC.
--     🔴 Jamais la note : elle vit sur le projet, où son auteur peut l'effacer.
--     Ici personne ne pourrait la corriger.
--   · `team_project_message_reads` : jusqu'où chacun a lu la discussion. Chacun
--     ne lit et n'écrit que sa ligne : personne ne sait qui a lu quoi. Rien
--     n'est « non lu » avant l'application de cette migration, ni avant
--     l'arrivée de la personne.
--   · RGPD : le projet supprimé emporte les deux ; le compte supprimé emporte
--     ses lectures et anonymise ses points (`author_id` NULL, comme les
--     messages de la mig. 220).
--
-- Ordre : indifférent par rapport au front, qui masque la frise et le repère
-- tant que ces objets manquent. Idempotente. À appliquer hors heures de travail :
-- une attente de verrou de plus de 5 s annule tout.
--
-- Au rangement dans `supabase/migration/`, dans le même commit que le contrat
-- régénéré : `team_project_message_reads` en `cascade` dans les DECISIONS de
-- `check-erasure-coverage.mjs`, et sa décision d'export dans
-- `check-portability-export.mjs` ; les deux tables dans la matrice RLS.

BEGIN;

SET LOCAL lock_timeout = '5s';

-- ── 1. L'historique ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.team_project_health_points (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.team_projects(id) ON DELETE CASCADE,
  health     TEXT NOT NULL CHECK (health IN ('on_track', 'at_risk', 'off_track')),
  author_id  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_project_health_points_project
  ON public.team_project_health_points (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_team_project_health_points_author
  ON public.team_project_health_points (author_id);

ALTER TABLE public.team_project_health_points ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "team_project_health_points_select" ON public.team_project_health_points;
CREATE POLICY "team_project_health_points_select" ON public.team_project_health_points FOR SELECT
  TO authenticated
  USING (public.can_access_team_project(project_id));

-- Aucune policy d'écriture, et aucun privilège : deux verrous.
REVOKE ALL ON public.team_project_health_points FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.team_project_health_points TO authenticated;

-- ── 2. Chaque point est daté, même à santé et note identiques ──────
--
-- `team_project_health_stamp` (mig. 190) ne date que les CHANGEMENTS. Son corps
-- n'est pas réécrit : ce trigger passe APRÈS lui (ordre alphabétique des noms).
CREATE OR REPLACE FUNCTION public.team_project_health_stamp_point()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.health IS NOT NULL THEN
    NEW.health_updated_at := now();
    NEW.health_updated_by := (SELECT auth.uid());
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.team_project_health_stamp_point() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_project_health_stamp_point ON public.team_projects;
CREATE TRIGGER trg_team_project_health_stamp_point
  BEFORE UPDATE OF health, health_note ON public.team_projects
  FOR EACH ROW EXECUTE FUNCTION public.team_project_health_stamp_point();

-- ── 3. Écrire le point ─────────────────────────────────────────────
--
-- Un trigger ne peut pas être DEFINER (checklist, règle 9) : il reste INVOKER
-- et appelle `record_team_project_health`, qui relit le projet en base. 🔴 Elle
-- est donc exécutable par `authenticated` : hors trigger elle ne fait rien
-- (`pg_trigger_depth()`, règle W-3, comme les mig. 207 et 276). AFTER : la
-- policy UPDATE de `team_projects` a déjà jugé l'auteur.
--
-- Une écriture rejouée après une coupure (`src/lib/query-retry.ts`) n'ajoute
-- rien : le DERNIER point du projet, s'il a moins de 30 secondes, le même auteur
-- et la même santé, est ce point-là. Un aller-retour rapide garde ses points.
CREATE OR REPLACE FUNCTION public.record_team_project_health(p_project uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF pg_trigger_depth() = 0 THEN
    RETURN;
  END IF;
  INSERT INTO public.team_project_health_points (project_id, health, author_id)
  SELECT p.id, p.health, (SELECT auth.uid())
    FROM public.team_projects p
   WHERE p.id = p_project AND p.health IS NOT NULL AND NOT p.is_template
     AND NOT EXISTS (
       SELECT 1 FROM (
         SELECT h.health, h.author_id, h.created_at
           FROM public.team_project_health_points h
          WHERE h.project_id = p.id
          ORDER BY h.created_at DESC
          LIMIT 1) dernier
        WHERE dernier.health = p.health
          AND dernier.author_id IS NOT DISTINCT FROM (SELECT auth.uid())
          AND dernier.created_at > now() - interval '30 seconds');
END;
$function$;

REVOKE ALL ON FUNCTION public.record_team_project_health(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_team_project_health(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.on_team_project_health_point()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.health IS NOT NULL THEN
    PERFORM public.record_team_project_health(NEW.id);
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.on_team_project_health_point() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_project_health_point ON public.team_projects;
CREATE TRIGGER trg_team_project_health_point
  AFTER INSERT OR UPDATE OF health, health_note ON public.team_projects
  FOR EACH ROW EXECUTE FUNCTION public.on_team_project_health_point();

-- Reprise : la dernière déclaration connue ouvre l'historique. Rien d'autre
-- n'est reconstitué, les points plus anciens n'ont laissé aucune trace.
INSERT INTO public.team_project_health_points (project_id, health, author_id, created_at)
SELECT p.id, p.health, p.health_updated_by, p.health_updated_at
  FROM public.team_projects p
 WHERE p.health IS NOT NULL AND p.health_updated_at IS NOT NULL AND NOT p.is_template
   AND NOT EXISTS (SELECT 1 FROM public.team_project_health_points h WHERE h.project_id = p.id);

-- ── 4. Dernière lecture de la discussion ───────────────────────────

CREATE TABLE IF NOT EXISTS public.team_project_message_reads (
  project_id   UUID NOT NULL REFERENCES public.team_projects(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_project_message_reads_user
  ON public.team_project_message_reads (user_id);

ALTER TABLE public.team_project_message_reads ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_team_project_message_reads_user_id_immutable ON public.team_project_message_reads;
CREATE TRIGGER trg_team_project_message_reads_user_id_immutable
  BEFORE UPDATE ON public.team_project_message_reads
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

DROP POLICY IF EXISTS "team_project_message_reads_select" ON public.team_project_message_reads;
CREATE POLICY "team_project_message_reads_select" ON public.team_project_message_reads FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.can_access_team_project(project_id));

DROP POLICY IF EXISTS "team_project_message_reads_insert" ON public.team_project_message_reads;
CREATE POLICY "team_project_message_reads_insert" ON public.team_project_message_reads FOR INSERT
  TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.can_access_team_project(project_id));

DROP POLICY IF EXISTS "team_project_message_reads_update" ON public.team_project_message_reads;
CREATE POLICY "team_project_message_reads_update" ON public.team_project_message_reads FOR UPDATE
  TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.can_access_team_project(project_id));

REVOKE ALL ON public.team_project_message_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.team_project_message_reads TO authenticated;
GRANT INSERT (project_id, user_id, last_read_at) ON public.team_project_message_reads TO authenticated;
GRANT UPDATE (last_read_at) ON public.team_project_message_reads TO authenticated;

-- Reprise : tout ce qui précède l'application est lu, pour chaque membre et
-- chaque projet qui a déjà des messages. Une seule fois : rejouée plus tard, elle
-- marquerait lus de vrais messages. Une ligne sur un projet que la personne ne
-- voit pas lui reste cachée (policy de lecture ci-dessus).
INSERT INTO public.team_project_message_reads (project_id, user_id, last_read_at)
SELECT p.id, m.user_id, now()
  FROM public.team_projects p
  JOIN public.organization_members m ON m.org_id = p.org_id
 WHERE EXISTS (SELECT 1 FROM public.team_project_messages x WHERE x.project_id = p.id)
   AND NOT EXISTS (SELECT 1 FROM public.team_project_message_reads)
ON CONFLICT (project_id, user_id) DO NOTHING;

-- `p_upto` : date du dernier message AFFICHÉ, pour qu'un message arrivé
-- entre-temps reste non lu. Jamais dans le futur, jamais en arrière. INVOKER :
-- les policies ci-dessus restent seules juges.
CREATE OR REPLACE FUNCTION public.mark_team_project_read(p_project uuid, p_upto timestamptz)
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $function$
  INSERT INTO public.team_project_message_reads AS r (project_id, user_id, last_read_at)
  VALUES (p_project, (SELECT auth.uid()), LEAST(p_upto, now()))
  ON CONFLICT (project_id, user_id)
  DO UPDATE SET last_read_at = GREATEST(r.last_read_at, EXCLUDED.last_read_at);
$function$;

REVOKE ALL ON FUNCTION public.mark_team_project_read(uuid, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_team_project_read(uuid, timestamptz) TO authenticated;

-- Messages des autres depuis la plus tardive de ma dernière lecture et de mon
-- arrivée dans l'organisation, comptés jusqu'à 100. Un message daté du futur
-- (`created_at` est libre à l'insertion) ne compte pas : `mark_team_project_read`
-- ne pourrait jamais l'effacer. `GREATEST` ignore un NULL.
CREATE OR REPLACE FUNCTION public.team_project_unread_count(p_project uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
  SELECT count(*)::integer FROM (
    SELECT 1
      FROM public.team_project_messages m
     WHERE m.project_id = p_project
       AND m.author_id IS DISTINCT FROM (SELECT auth.uid())
       AND m.created_at <= now()
       AND m.created_at > (
         SELECT GREATEST(om.joined_at, r.last_read_at)
           FROM public.team_projects p
           JOIN public.organization_members om
             ON om.org_id = p.org_id AND om.user_id = (SELECT auth.uid())
           LEFT JOIN public.team_project_message_reads r
             ON r.project_id = p.id AND r.user_id = om.user_id
          WHERE p.id = p_project)
     LIMIT 100
  ) unread;
$function$;

REVOKE ALL ON FUNCTION public.team_project_unread_count(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.team_project_unread_count(uuid) TO authenticated;

COMMIT;
