-- Preuve de la mig. 285 (liens sur les projets et les tâches), acteur par acteur.
--
-- Même forme que `275.proof.sql` : un bloc `DO` toujours annulé, migration
-- embarquée (texte identique, sans son `BEGIN` / `COMMIT`), à jouer en
-- préproduction AVANT application.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- Passe témoin : retirer l'`EXECUTE $mig$`, tout échoue (table absente).
--
-- Acteurs de O : A admin · R propriétaire de P1 · L co-responsable (`lead`) ·
--   V lecteur de P1 · C membre sans rôle, hors de EQ · S suspendu ·
--   X admin d'une AUTRE organisation · anon.
-- P1 ouvert à toute l'entreprise (tâche T1) ; P2 réservé à l'équipe EQ
-- (tâche T2) ; PA archivé.
--
-- Non prouvé ici : deux ajouts simultanés sur la 20e place (deux sessions).

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-0000000a0285';
  R   constant uuid := '00000000-0000-0000-0000-0000000b0285';
  L   constant uuid := '00000000-0000-0000-0000-0000000c0285';
  V   constant uuid := '00000000-0000-0000-0000-0000000d0285';
  C   constant uuid := '00000000-0000-0000-0000-0000000e0285';
  S   constant uuid := '00000000-0000-0000-0000-0000000f0285';
  X   constant uuid := '00000000-0000-0000-0000-000000100285';
  O   constant uuid := '10000000-0000-0000-0000-000000000285';
  O2  constant uuid := '10000000-0000-0000-0000-000000001285';
  EQ  constant uuid := '20000000-0000-0000-0000-000000000285';
  P1  constant uuid := '30000000-0000-0000-0000-000000000285';
  P2  constant uuid := '30000000-0000-0000-0000-000000001285';
  PA  constant uuid := '30000000-0000-0000-0000-000000002285';
  T1  constant uuid := '40000000-0000-0000-0000-000000000285';
  T2  constant uuid := '40000000-0000-0000-0000-000000001285';
  ok_url constant text := 'https://figma.com/x';
  v_who uuid;
  v_url text;
  lien  uuid;
  lien_t uuid;
  n     int;
BEGIN
  EXECUTE $mig$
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
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p285.invalid' FROM unnest(ARRAY[A,R,L,V,C,S,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p285.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P285','P285J',A),(O2,'P285B','P285K',X);
  INSERT INTO public.organization_members(org_id,user_id,role,manager_id) VALUES
    (O,A,'admin',NULL),(O,R,'member',A),(O,L,'member',A),(O,V,'member',A),(O,C,'member',A),(O,S,'member',A),(O2,X,'admin',NULL)
    ON CONFLICT DO NOTHING;
  UPDATE public.organization_members SET suspended_at = now() WHERE org_id = O AND user_id = S;
  INSERT INTO public.org_teams(id,org_id,name) VALUES (EQ,O,'EQ');
  INSERT INTO public.org_team_members(team_id,org_id,user_id) VALUES (EQ,O,R);
  INSERT INTO public.team_projects(id,org_id,name,team_id,created_by,owner_id) VALUES
    (P1,O,'P1',NULL,A,R),(P2,O,'P2',EQ,A,R),(PA,O,'PA',NULL,A,R);
  PERFORM set_config('request.jwt.claim.sub', A::text, true);
  UPDATE public.team_projects SET archived_at = now() WHERE id = PA;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  INSERT INTO public.team_project_members(project_id,org_id,user_id,role) VALUES (P1,O,L,'lead'),(P1,O,V,'viewer')
    ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role;
  INSERT INTO public.team_tasks(id,org_id,project_id,name,created_by) VALUES (T1,O,P1,'T1',A),(T2,O,P2,'T2',A);
  INSERT INTO public.team_attachments(org_id,task_id,url,author_id) VALUES (O,T2,ok_url,A);

  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 01 · un membre sans rôle ajoute sur le projet et sur la tâche, à son nom
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  BEGIN
    INSERT INTO public.team_attachments(org_id,project_id,title,url) VALUES (O,P1,'Maquettes',ok_url) RETURNING id INTO lien;
    INSERT INTO public.team_attachments(org_id,task_id,url) VALUES (O,T1,ok_url) RETURNING id INTO lien_t;
    SELECT count(*) INTO n FROM public.team_attachments WHERE id IN (lien, lien_t) AND author_id = C;
    IF n = 2 THEN res := res || 'ok 01 membre : ajoute, auteur pose par la base'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 01 ' || n); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko+1; res := res || ('ECHEC 01 ' || SQLSTATE || ' ' || SQLERRM);
  END;

  -- 02 · auteur falsifié : colonne non accordée
  BEGIN
    INSERT INTO public.team_attachments(org_id,project_id,url,author_id) VALUES (O,P1,ok_url,A);
    ko := ko+1; res := res || 'ECHEC 02 auteur falsifie'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 02 auteur non falsifiable'::text;
  END;

  -- 03 · adresses refusées, acceptées
  FOREACH v_url IN ARRAY ARRAY[
    'javascript:alert(1)', 'data:text/html,x', 'ftp://figma.com/x', 'figma.com/x', 'https://', 'https:///x',
    'https://moi:secret@figma.com/x', 'https://figma.com@pirate.test', 'https://pirate.test\@figma.com',
    'https://figma.com/a b', E'https://figma.com/a\nb', E'\njavascript:alert(1)//https://figma.com', '',
    'https://figma.com/' || repeat('a', 1983)] LOOP
    BEGIN
      INSERT INTO public.team_attachments(org_id,project_id,url) VALUES (O,P1,v_url);
      ko := ko+1; res := res || ('ECHEC 03 acceptee : ' || left(v_url, 40));
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;
  BEGIN
    INSERT INTO public.team_attachments(org_id,project_id,url) VALUES
      (O,P1,'http://intranet:8080'),(O,P1,'HTTPS://figma.com?u=a@b.fr'),(O,P1,'https://figma.com/@equipe#x'),
      (O,P1,'https://figma.com/' || repeat('a', 1982));
    DELETE FROM public.team_attachments WHERE project_id = P1 AND id <> lien;
    res := res || 'ok 03 adresses jugees'::text;
  EXCEPTION WHEN OTHERS THEN ko := ko+1; res := res || ('ECHEC 03 bonne adresse refusee ' || SQLERRM);
  END;

  -- 04 · titre vide ou trop long ; 05 · deux parents, aucun parent
  FOR n IN 1..4 LOOP
    BEGIN
      INSERT INTO public.team_attachments(org_id,project_id,task_id,title,url) VALUES
        (O, CASE WHEN n < 4 THEN P1 END, CASE WHEN n = 3 THEN T1 END,
         CASE n WHEN 1 THEN '  ' WHEN 2 THEN repeat('t', 161) END, ok_url);
      ko := ko+1; res := res || ('ECHEC 04 accepte ' || n);
    EXCEPTION WHEN check_violation OR insufficient_privilege THEN res := res || ('ok 04 refus ' || n);
    END;
  END LOOP;

  -- 06 · équipe voisine : ni lire, ni ajouter ; 07 · organisation mentie ; 08 · archivé
  IF NOT EXISTS (SELECT 1 FROM public.team_attachments WHERE task_id = T2) THEN res := res || 'ok 06a equipe voisine : rien'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 06a'::text; END IF;
  FOR n IN 1..4 LOOP
    BEGIN
      INSERT INTO public.team_attachments(org_id,project_id,task_id,url) VALUES
        (CASE n WHEN 3 THEN O2 ELSE O END, CASE n WHEN 1 THEN P2 WHEN 3 THEN P1 WHEN 4 THEN PA END, CASE n WHEN 2 THEN T2 END, ok_url);
      ko := ko+1; res := res || ('ECHEC 06-08 ajout accepte ' || n);
    EXCEPTION WHEN insufficient_privilege THEN res := res || ('ok 06-08 ajout refuse ' || n);
    END;
  END LOOP;

  -- 09 · le lecteur lit, n'ajoute rien, ne retire pas le lien d'un autre
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  SELECT count(*) INTO n FROM public.team_attachments WHERE id IN (lien, lien_t);
  IF n = 2 THEN res := res || 'ok 09a lecteur : lit'::text; ELSE ko := ko+1; res := res || ('ECHEC 09a ' || n); END IF;
  FOR n IN 1..2 LOOP
    BEGIN
      INSERT INTO public.team_attachments(org_id,project_id,task_id,url) VALUES (O, CASE n WHEN 1 THEN P1 END, CASE n WHEN 2 THEN T1 END, ok_url);
      ko := ko+1; res := res || ('ECHEC 09b lecteur ajoute ' || n);
    EXCEPTION WHEN insufficient_privilege THEN res := res || ('ok 09b lecteur : ajout refuse ' || n);
    END;
  END LOOP;
  DELETE FROM public.team_attachments WHERE id IN (lien, lien_t);
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN res := res || 'ok 09c lecteur : 0 ligne retiree'::text; ELSE ko := ko+1; res := res || 'ECHEC 09c'::text; END IF;

  -- 10 · suspendu et autre organisation : rien à lire, rien à ajouter
  FOREACH v_who IN ARRAY ARRAY[S, X] LOOP
    PERFORM set_config('request.jwt.claim.sub', v_who::text, true);
    IF NOT EXISTS (SELECT 1 FROM public.team_attachments) THEN res := res || 'ok 10a rien de lisible'::text;
    ELSE ko := ko+1; res := res || 'ECHEC 10a'::text; END IF;
    BEGIN
      INSERT INTO public.team_attachments(org_id,project_id,url) VALUES (O,P1,ok_url);
      ko := ko+1; res := res || 'ECHEC 10b'::text;
    EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 10b ajout refuse'::text;
    END;
  END LOOP;

  -- 11 · propriétaire, co-responsable et admin retirent le lien d'un autre
  FOREACH v_who IN ARRAY ARRAY[R, L, A] LOOP
    PERFORM set_config('request.jwt.claim.sub', v_who::text, true);
    BEGIN
      DELETE FROM public.team_attachments WHERE id IN (lien, lien_t);
      GET DIAGNOSTICS n = ROW_COUNT;
      RAISE EXCEPTION 'temoin';
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM = 'temoin' AND n = 2 THEN res := res || 'ok 11 responsable ou admin : retire'::text;
      ELSE ko := ko+1; res := res || ('ECHEC 11 ' || SQLERRM || ' ' || n); END IF;
    END;
  END LOOP;

  -- 12 · l'auteur retire le sien ; personne ne modifie
  PERFORM set_config('request.jwt.claim.sub', C::text, true);
  BEGIN
    UPDATE public.team_attachments SET url = ok_url WHERE id = lien;
    ko := ko+1; res := res || 'ECHEC 12a modification acceptee'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 12a aucune modification'::text;
  END;
  DELETE FROM public.team_attachments WHERE id = lien;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 1 THEN res := res || 'ok 12b auteur : retire le sien'::text; ELSE ko := ko+1; res := res || 'ECHEC 12b'::text; END IF;

  -- 13 · le 21e est refusé, un par un ou en lot ; l'autre élément n'est pas touché
  BEGIN
    INSERT INTO public.team_attachments(org_id,project_id,url) SELECT O,P1,ok_url FROM generate_series(1,21);
    ko := ko+1; res := res || 'ECHEC 13a lot de 21'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'attachment_limit' THEN res := res || 'ok 13a lot de 21 refuse'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 13a ' || SQLERRM); END IF;
  END;
  INSERT INTO public.team_attachments(org_id,project_id,url) SELECT O,P1,ok_url FROM generate_series(1,20);
  BEGIN
    INSERT INTO public.team_attachments(org_id,project_id,url) VALUES (O,P1,ok_url);
    ko := ko+1; res := res || 'ECHEC 13b 21e accepte'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'attachment_limit' THEN res := res || 'ok 13b 21e refuse'::text;
    ELSE ko := ko+1; res := res || ('ECHEC 13b ' || SQLERRM); END IF;
  END;
  INSERT INTO public.team_attachments(org_id,task_id,url) VALUES (O,T1,ok_url);

  -- 14 · corbeille : invisible, puis de retour
  EXECUTE 'RESET ROLE';
  UPDATE public.team_tasks SET deleted_at = now() WHERE id = T1;
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO n FROM public.team_attachments WHERE task_id = T1;
  IF n = 0 THEN res := res || 'ok 14a corbeille : invisible'::text; ELSE ko := ko+1; res := res || 'ECHEC 14a'::text; END IF;
  EXECUTE 'RESET ROLE';
  UPDATE public.team_tasks SET deleted_at = NULL WHERE id = T1;
  EXECUTE 'SET LOCAL ROLE authenticated';
  SELECT count(*) INTO n FROM public.team_attachments WHERE task_id = T1;
  IF n = 2 THEN res := res || 'ok 14b restauree : de retour'::text; ELSE ko := ko+1; res := res || ('ECHEC 14b ' || n); END IF;

  -- 15 · anon : rien
  EXECUTE 'RESET ROLE';
  IF NOT has_table_privilege('anon', 'public.team_attachments', 'SELECT')
     AND NOT has_table_privilege('anon', 'public.team_attachments', 'INSERT')
     AND NOT has_function_privilege('authenticated', 'public.enforce_team_attachment_limit()', 'EXECUTE')
  THEN res := res || 'ok 15 anon ferme'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 15'::text; END IF;

  -- 16 · compte supprimé : le lien reste, sans auteur ; 17 · cascades
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = C;
  DELETE FROM public.org_audit_log WHERE org_id = O;
  DELETE FROM auth.users WHERE id = C;
  SELECT count(*) INTO n FROM public.team_attachments WHERE project_id = P1 AND author_id IS NULL;
  IF n = 20 THEN res := res || 'ok 16 compte supprime : liens sans nom'::text; ELSE ko := ko+1; res := res || ('ECHEC 16 ' || n); END IF;
  DELETE FROM public.team_tasks WHERE id = T1;
  IF NOT EXISTS (SELECT 1 FROM public.team_attachments WHERE task_id = T1) THEN res := res || 'ok 17a tache effacee'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 17a'::text; END IF;
  DELETE FROM public.team_projects WHERE id IN (P1, P2);
  IF NOT EXISTS (SELECT 1 FROM public.team_attachments WHERE org_id = O) THEN res := res || 'ok 17b projet efface, liens de ses taches compris'::text;
  ELSE ko := ko+1; res := res || 'ECHEC 17b'::text; END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END $proof$;
