-- ═══════════════════════════════════════════════════════════════════
-- 274 · Dernière lecture de la discussion d'un projet
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175321), relue au catalogue.
--
-- Preuve : `supabase/proofs/274.proof.sql`.
--
--   · `team_project_message_reads` : jusqu'où chacun a lu la discussion. Chacun
--     ne lit et n'écrit que sa ligne : personne ne sait qui a lu quoi. Rien
--     n'est « non lu » avant l'application de cette migration, ni avant
--     l'arrivée de la personne.
--   · RGPD : le projet ou le compte supprimé emporte ses lectures.
--   · L'historique de santé d'un projet, prévu au départ ici, est abandonné :
--     la fiche montre la santé actuelle, aucun écran ne lirait l'historique.
--
-- Ordre : indifférent par rapport au front. Idempotente. Une attente de verrou
-- de plus de 5 s annule tout.

BEGIN;

SET LOCAL lock_timeout = '5s';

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
