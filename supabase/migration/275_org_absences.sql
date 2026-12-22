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
