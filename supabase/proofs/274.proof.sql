-- Preuve de la mig. 274 (points de santé d'un projet, lecture de sa
-- discussion), acteur par acteur.
--
-- Même forme que `275.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (sans BEGIN ni COMMIT), à jouer en préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, tout échoue (tables absentes).
--
-- Acteurs de O : A admin · R responsable de P1 et P2, membre de EQ · C membre
--   hors de EQ · S suspendu · X admin d'une AUTRE organisation · anon.
-- P1 ouvert à toute l'entreprise ; P2 réservé à l'équipe EQ ; MO un modèle ;
-- P0 ouvert, avec un message ANTÉRIEUR à la migration. `now()` est figé dans la
-- transaction : un point se vieillit à la main pour simuler le temps.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0274';
  R   constant uuid := '00000000-0000-0000-0000-0000000b0274';
  C   constant uuid := '00000000-0000-0000-0000-0000000c0274';
  S   constant uuid := '00000000-0000-0000-0000-0000000d0274';
  X   constant uuid := '00000000-0000-0000-0000-0000000e0274';
  O   constant uuid := '10000000-0000-0000-0000-000000000274';
  O2  constant uuid := '10000000-0000-0000-0000-000000001274';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000274';
  P0  constant uuid := '30000000-0000-0000-0000-000000003274';
  P1  constant uuid := '30000000-0000-0000-0000-000000000274';
  P2  constant uuid := '30000000-0000-0000-0000-000000001274';
  MO  constant uuid := '30000000-0000-0000-0000-000000002274';
  t0  constant timestamptz := now() - interval '2 hours';
  v_who uuid;
  v_sql text;
  n   int;
  n2  int;
BEGIN
  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p274.invalid' FROM unnest(ARRAY[A,R,C,S,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p274.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P274','P274J',A),(O2,'P274B','P274K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id,joined_at) VALUES
    (O,A,'admin',NULL,now()),(O,R,'member',A,now() - interval '1 day'),(O,C,'member',A,now() - interval '1 day'),
    (O,S,'member',A,now()),(O2,X,'admin',NULL,now())
    ON CONFLICT DO NOTHING;
  INSERT INTO public.org_member_permissions(org_id,user_id,can_edit_project) VALUES (O,R,false),(O,C,false)
    ON CONFLICT (org_id,user_id) DO UPDATE SET can_edit_project = EXCLUDED.can_edit_project;
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,R);
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by,owner_id,is_template) VALUES
    (P0,O,'P0',NULL,A,R,false),(P1,O,'P1',NULL,A,R,false),(P2,O,'P2',EQ,A,R,false),(MO,O,'Modele',NULL,A,A,true);
  INSERT INTO public.team_project_messages(project_id,org_id,author_id,body,created_at) VALUES (P0,O,R,'ancien',t0);

  EXECUTE $mig$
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
$mig$;

  -- 00 · le jour de l'application, un ancien message n'est non lu pour personne
  SELECT count(*) INTO n FROM public.team_project_message_reads WHERE project_id = P0;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  n2 := public.team_project_unread_count(P0);
  IF n = 4 AND n2 = 0 THEN res := res || 'ok 00 anciens messages lus'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 00 %s reperes, %s non lus', n, n2); END IF;

  -- 01 · l'écriture rejouée n'ajoute rien ; un vrai second point compte
  PERFORM set_config('request.jwt.claim.sub', R::text, true);
  UPDATE public.team_projects SET health = 'at_risk', health_note = NULL WHERE id = P1;
  UPDATE public.team_projects SET health = 'at_risk', health_note = NULL WHERE id = P1;
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id = P1;
  EXECUTE 'RESET ROLE';
  UPDATE public.team_project_health_points SET created_at = now() - interval '31 seconds' WHERE project_id = P1;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET health = 'at_risk', health_note = NULL WHERE id = P1;
  SELECT count(*) INTO n2 FROM public.team_project_health_points WHERE project_id = P1 AND health = 'at_risk' AND author_id = R;
  IF n = 1 AND n2 = 2 THEN res := res || 'ok 01 rejeu sans effet, point suivant compte'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 01 %s puis %s', n, n2); END IF;

  -- 01b · aller-retour en moins de 30 secondes : trois points, le dernier est juste
  UPDATE public.team_projects SET health = 'on_track', health_note = 'ok' WHERE id = P2;
  EXECUTE 'RESET ROLE';
  UPDATE public.team_project_health_points SET created_at = now() - interval '20 seconds' WHERE project_id = P2;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET health = 'at_risk' WHERE id = P2;
  EXECUTE 'RESET ROLE';
  UPDATE public.team_project_health_points SET created_at = now() - interval '10 seconds' WHERE project_id = P2 AND health = 'at_risk';
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET health = 'on_track' WHERE id = P2;
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id = P2;
  IF n = 3 THEN res := res || 'ok 01b aller-retour garde'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 01b ' || n); END IF;

  -- 02 · republier à l'identique redate le projet ; 03 · autre champ : aucun point
  EXECUTE 'RESET ROLE';
  ALTER TABLE public.team_projects DISABLE TRIGGER trg_team_project_health_stamp;
  UPDATE public.team_projects SET health_updated_at = t0 WHERE id = P1;
  UPDATE public.team_project_health_points SET created_at = created_at - interval '1 minute' WHERE project_id = P1;
  ALTER TABLE public.team_projects ENABLE TRIGGER trg_team_project_health_stamp;
  EXECUTE 'SET LOCAL ROLE authenticated';
  UPDATE public.team_projects SET description = 'autre' WHERE id = P1;
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id = P1;
  IF n = 2 AND EXISTS (SELECT 1 FROM public.team_projects WHERE id = P1 AND health_updated_at = t0)
  THEN res := res || 'ok 03 un autre champ n ecrit aucun point'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 03 ' || n); END IF;
  UPDATE public.team_projects SET health = 'at_risk', health_note = NULL WHERE id = P1;
  IF EXISTS (SELECT 1 FROM public.team_projects WHERE id = P1 AND health_updated_at = now() AND health_updated_by = R)
  THEN res := res || 'ok 02 republier redate le projet'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 02'::text; END IF;

  -- 04 · retirer la santé, ou la poser sur un modèle : aucun point
  UPDATE public.team_projects SET health = NULL, health_note = NULL WHERE id = P1;
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  UPDATE public.team_projects SET health = 'on_track' WHERE id = MO;
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id IN (P1, MO);
  IF n = 3 THEN res := res || 'ok 04 ni retrait ni modele'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 04 ' || n); END IF;

  -- 05 · lecture = visibilité du projet (points de P1, puis de P2)
  FOREACH v_who IN ARRAY ARRAY[A,R,C,S,X] LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', v_who::text, true);
    SELECT count(*) FILTER (WHERE project_id = P1), count(*) FILTER (WHERE project_id = P2)
      INTO n, n2 FROM public.team_project_health_points;
    EXECUTE 'RESET ROLE';
    IF (n, n2) = (CASE WHEN v_who IN (A,R,C) THEN 3 ELSE 0 END, CASE WHEN v_who IN (A,R) THEN 3 ELSE 0 END)
    THEN res := res || ('ok 05 lecture ' || right(v_who::text, 5));
    ELSE ko := ko+1; res := res || format('ECHEC 05 %s lit %s et %s', right(v_who::text, 5), n, n2); END IF;
  END LOOP;

  -- 06 · personne n'écrit, ne modifie ni ne supprime un point, pas même l'admin
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  FOREACH v_sql IN ARRAY ARRAY[
    format('INSERT INTO public.team_project_health_points(project_id,health) VALUES (%L,''on_track'')', P1),
    'UPDATE public.team_project_health_points SET health = ''on_track''',
    'DELETE FROM public.team_project_health_points'] LOOP
    BEGIN
      EXECUTE v_sql;
      ko := ko+1; res := res || ('ECHEC 06 accepte : ' || left(v_sql, 6));
    EXCEPTION WHEN insufficient_privilege THEN res := res || ('ok 06 refuse : ' || left(v_sql, 6));
    END;
  END LOOP;

  -- 07 · la fonction d'écriture, appelée à la main, ne fait rien
  PERFORM public.record_team_project_health(P2);
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id = P2;
  IF n = 3 THEN res := res || 'ok 07 appel direct : rien'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 07 ' || n); END IF;

  -- 08 · qui ne peut pas modifier le projet n'écrit aucun point
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  UPDATE public.team_projects SET health = 'off_track' WHERE id = P1;
  EXECUTE 'RESET ROLE';
  SELECT count(*) INTO n FROM public.team_project_health_points WHERE project_id = P1;
  IF n = 3 THEN res := res || 'ok 08 simple lecteur : aucun point'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 08 ' || n); END IF;

  -- 09 · non lus : ceux des autres, pas les siens, jamais un message daté du futur
  INSERT INTO public.team_project_messages(project_id,org_id,author_id,body,created_at) VALUES
    (P1,O,R,'un',t0),(P1,O,R,'deux',t0 + interval '1 hour'),(P1,O,C,'trois',t0 + interval '30 minutes'),
    (P1,O,R,'futur',now() + interval '70 years');
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  n := public.team_project_unread_count(P1);
  PERFORM public.mark_team_project_read(P1, t0);
  n2 := public.team_project_unread_count(P1);
  IF n = 2 AND n2 = 1 THEN res := res || 'ok 09 non lus : les autres, jusqu au dernier affiche'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 09 %s puis %s', n, n2); END IF;

  -- 09b · arrivé après ces messages (A vient d'arriver) : rien n'est non lu
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  n := public.team_project_unread_count(P1);
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  IF n = 0 THEN res := res || 'ok 09b nouvel arrivant : zero'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 09b ' || n); END IF;

  -- 10 · jamais en arrière ni dans le futur
  PERFORM public.mark_team_project_read(P1, now() + interval '1 year');
  PERFORM public.mark_team_project_read(P1, t0);
  IF EXISTS (SELECT 1 FROM public.team_project_message_reads WHERE project_id = P1 AND user_id = C AND last_read_at = now())
     AND public.team_project_unread_count(P1) = 0
  THEN res := res || 'ok 10 ni futur ni retour en arriere'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 10'::text; END IF;

  -- 11 · la lecture d'un autre ne se lit pas (même admin), ne s'écrit pas
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  SELECT count(*) INTO n FROM public.team_project_message_reads WHERE user_id <> A;
  UPDATE public.team_project_message_reads SET last_read_at = t0 WHERE user_id = C;
  GET DIAGNOSTICS n2 = ROW_COUNT;
  IF n = 0 AND n2 = 0 THEN res := res || 'ok 11 lecture d autrui invisible et intouchable'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 11 %s %s', n, n2); END IF;
  BEGIN
    INSERT INTO public.team_project_message_reads(project_id,user_id,last_read_at) VALUES (P1,R,now());
    ko := ko+1; res := res || 'ECHEC 11b ecrit pour autrui'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 11b ecrire pour autrui refuse'::text;
  END;

  -- 12 · un projet qu'on ne voit pas : ni marque, ni compte
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  BEGIN
    PERFORM public.mark_team_project_read(P2, now());
    ko := ko+1; res := res || 'ECHEC 12 projet invisible marque'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 12 projet invisible refuse'::text;
  END;

  -- 13 · anon n'a rien
  EXECUTE 'RESET ROLE';
  IF NOT has_table_privilege('anon', 'public.team_project_health_points', 'SELECT')
     AND NOT has_table_privilege('anon', 'public.team_project_message_reads', 'SELECT')
     AND NOT has_function_privilege('anon', 'public.record_team_project_health(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.mark_team_project_read(uuid,timestamptz)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.team_project_unread_count(uuid)', 'EXECUTE')
  THEN res := res || 'ok 13 anon ferme'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 13'::text; END IF;

  -- 14 · compte supprimé : lectures parties, points gardés sans auteur
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = C;
  DELETE FROM auth.users WHERE id = C;
  SELECT count(*) INTO n FROM public.team_project_message_reads WHERE user_id = C;
  UPDATE public.team_projects SET owner_id = A WHERE owner_id = R;
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = R;
  DELETE FROM auth.users WHERE id = R;
  SELECT count(*) INTO n2 FROM public.team_project_health_points WHERE project_id = P1 AND author_id IS NULL;
  IF n = 0 AND n2 = 3 THEN res := res || 'ok 14 compte supprime : lectures parties, points anonymes'::text;
  ELSE ko := ko+1; res := res || format('ECHEC 14 %s %s', n, n2); END IF;

  -- 15 · projet supprimé : rien ne reste
  INSERT INTO public.team_project_message_reads(project_id,user_id,last_read_at) VALUES (P1,A,now());
  DELETE FROM public.team_projects WHERE id = P1;
  SELECT (SELECT count(*) FROM public.team_project_health_points WHERE project_id = P1)
       + (SELECT count(*) FROM public.team_project_message_reads WHERE project_id = P1) INTO n;
  IF n = 0 THEN res := res || 'ok 15 projet supprime : tout part'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 15 ' || n); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
