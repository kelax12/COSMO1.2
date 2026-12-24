-- ═══════════════════════════════════════════════════════════════════
-- 285 · Liens sur les projets et les tâches d'équipe
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175328), relue au catalogue.
--
-- Proposition : docs/propositions/2026-12-22-liens-et-fichiers.md (étape liens).
-- Preuve : `supabase/proofs/285.proof.sql`.
--
--   · Voir l'élément donne le droit de voir ses liens, rien d'autre.
--   · Ajoute : qui voit l'élément, sauf le rôle « lecteur » du projet (un
--     administrateur n'est pas bridé, comme pour une tâche, mig. 190) et sauf
--     sur un projet archivé. Retire : l'auteur, un responsable, un admin.
--   · Aucun UPDATE : on retire et on ajoute.
--   · 🔴 L'adresse est jugée ICI aussi : `http` ou `https`, sans identifiants.
--   · 20 liens par élément, comptés sous verrou.
--
-- Fichiers, plus tard : `url` deviendra facultative et les colonnes du fichier
-- s'ajouteront, avec une contrainte « l'un ou l'autre ». Rien à refaire ici.
--
-- Ordre : libre, le client masque le bloc tant que la table manque. Idempotente.

BEGIN;

CREATE TABLE IF NOT EXISTS public.team_attachments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  -- Corbeille : la ligne reste, `can_access_team_task` la cache avec la tâche.
  task_id    uuid REFERENCES public.team_tasks(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.team_projects(id) ON DELETE CASCADE,
  -- Posé par la base, jamais reçu du client. NULL : compte supprimé.
  author_id  uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  -- NULL : l'écran affiche le nom du site.
  title      text,
  url        text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_attachments_one_parent CHECK (num_nonnulls(task_id, project_id) = 1),
  CONSTRAINT team_attachments_title CHECK (char_length(title) <= 160 AND btrim(title) <> ''),
  CONSTRAINT team_attachments_url_length CHECK (char_length(url) <= 2000),
  -- Miroir de `normalizeUrl` (src/modules/team-attachments/rules.ts). Ni `@` ni
  -- `\` avant le chemin : pas d'identifiants, pas de site déguisé.
  CONSTRAINT team_attachments_url_safe
    CHECK (url ~* '^https?://[^/?#@\\[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$')
);

CREATE INDEX IF NOT EXISTS idx_team_attachments_task ON public.team_attachments (task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_team_attachments_project ON public.team_attachments (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_team_attachments_org ON public.team_attachments (org_id);
CREATE INDEX IF NOT EXISTS idx_team_attachments_author ON public.team_attachments (author_id);

ALTER TABLE public.team_attachments ENABLE ROW LEVEL SECURITY;

-- Lue un élément à la fois (20 lignes) : le prédicat par ligne ne coûte rien.
DROP POLICY IF EXISTS "team_attachments_select" ON public.team_attachments;
CREATE POLICY "team_attachments_select" ON public.team_attachments FOR SELECT
  TO authenticated
  USING (CASE WHEN task_id IS NOT NULL
    THEN public.can_access_team_task(task_id)
    ELSE public.can_access_team_project(project_id) END);

DROP POLICY IF EXISTS "team_attachments_insert" ON public.team_attachments;
CREATE POLICY "team_attachments_insert" ON public.team_attachments FOR INSERT
  TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND (CASE WHEN task_id IS NOT NULL
      THEN public.can_access_team_task(task_id)
      ELSE public.can_access_team_project(project_id) END)
    AND EXISTS (
      SELECT 1 FROM public.team_projects p
       WHERE p.id = COALESCE(team_attachments.project_id,
               (SELECT t.project_id FROM public.team_tasks t WHERE t.id = team_attachments.task_id))
         AND p.org_id = team_attachments.org_id
         AND p.archived_at IS NULL
         AND (public.is_org_admin(p.org_id)
           OR public.my_project_role(p.id) IS DISTINCT FROM 'viewer'))
  );

-- Un projet archivé n'est pas bloqué ici : l'écran y est en lecture seule, mais
-- un retrait lancé juste avant l'archivage doit aboutir.
DROP POLICY IF EXISTS "team_attachments_delete" ON public.team_attachments;
CREATE POLICY "team_attachments_delete" ON public.team_attachments FOR DELETE
  TO authenticated
  USING (
    (CASE WHEN task_id IS NOT NULL
      THEN public.can_access_team_task(task_id)
      ELSE public.can_access_team_project(project_id) END)
    AND (author_id = (SELECT auth.uid())
      OR public.is_org_admin(org_id)
      OR EXISTS (
        SELECT 1 FROM public.team_projects p
         WHERE p.id = COALESCE(team_attachments.project_id,
                 (SELECT t.project_id FROM public.team_tasks t WHERE t.id = team_attachments.task_id))
           AND (p.owner_id = (SELECT auth.uid()) OR public.my_project_role(p.id) = 'lead')))
  );

REVOKE ALL ON public.team_attachments FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.team_attachments TO authenticated;
GRANT INSERT (org_id, task_id, project_id, title, url) ON public.team_attachments TO authenticated;

-- ── Plafond de 20 par élément ───────────────────────────────────────
-- Le verrou met deux ajouts simultanés l'un derrière l'autre ; la fonction est
-- VOLATILE, donc le comptage qui suit voit la ligne de l'autre, une fois validée.
-- INVOKER : qui ne voit pas l'élément compte 0, puis la policy le refuse.
CREATE OR REPLACE FUNCTION public.enforce_team_attachment_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_count integer;
BEGIN
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(COALESCE(NEW.task_id, NEW.project_id)::text, 285));
  IF NEW.task_id IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM public.team_attachments a WHERE a.task_id = NEW.task_id;
  ELSE
    SELECT count(*) INTO v_count FROM public.team_attachments a WHERE a.project_id = NEW.project_id;
  END IF;
  IF v_count >= 20 THEN
    RAISE EXCEPTION 'attachment_limit';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_team_attachment_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_team_attachments_limit ON public.team_attachments;
CREATE TRIGGER trg_team_attachments_limit
  BEFORE INSERT ON public.team_attachments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_team_attachment_limit();

COMMIT;
