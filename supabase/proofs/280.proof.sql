-- Preuve de la mig. 280 (abonnements aux e-mails programmés), acteur par acteur.
--
-- Un seul bloc `DO` dont la seule issue est `RAISE EXCEPTION` : rien ne reste.
-- La migration est EMBARQUÉE (texte identique, sans BEGIN ni COMMIT) : la preuve
-- se joue AVANT application et s'annule avec elle.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
-- ⚠️ Écrite, jamais jouée.
--
-- Acteurs : A (administrateur), L (responsable de l'équipe T), M (membre),
-- X (administrateur d'une autre organisation, équipe T2), anon.
--
-- Passe témoin, SANS la migration (retirer l'`EXECUTE $mig$`) : tout échoue.

DO $proof$
DECLARE
  res text[] := '{}';
  ko  int := 0;
  A   constant uuid := '00000000-0000-0000-0000-00000000a280';
  L   constant uuid := '00000000-0000-0000-0000-00000000b280';
  M   constant uuid := '00000000-0000-0000-0000-00000000c280';
  X   constant uuid := '00000000-0000-0000-0000-00000000d280';
  O   constant uuid := '00000000-0000-0000-0000-000000000280';
  O2  constant uuid := '00000000-0000-0000-0000-000000001280';
  T   constant uuid := '00000000-0000-0000-0000-000000002280';
  T2  constant uuid := '00000000-0000-0000-0000-000000003280';
  sub uuid;
  n   int;
  c   record;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 280 · Abonnements aux e-mails programmés de l'entreprise (lot 12 : K1, J3)
-- ═══════════════════════════════════════════════════════════════════
--
-- Deux e-mails, DÉSACTIVÉS par défaut : aucune ligne = aucun envoi.
--   · `monday`          : le point du lundi, administrateurs ;
--   · `report_weekly`   : le rapport de la semaine passée, chaque lundi ;
--   · `report_monthly`  : le rapport du mois passé, le 1er.
--
-- La désinscription ne demande aucun secret d'environnement : chaque
-- abonnement porte un jeton aléatoire (122 bits), connu du seul destinataire.
--
-- Le droit est revérifié à l'ENVOI par `org-scheduled-mail` ; la policy
-- d'insertion n'est que la première barrière.
--
-- Preuve : `supabase/proofs/280.proof.sql`.
--
-- ⚠️ Non appliquée. Le jour de l'application : la déplacer dans
--    `supabase/migration/`, régénérer `schema.sql` et les types, inscrire la
--    ligne au ledger. Additive : rien d'existant n'est modifié.
-- ═══════════════════════════════════════════════════════════════════


CREATE TABLE IF NOT EXISTS public.org_mail_subscriptions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            UUID NOT NULL,
  user_id           UUID NOT NULL,
  kind              TEXT NOT NULL CHECK (kind IN ('monday', 'report_weekly', 'report_monthly')),
  -- NULL : toute l'entreprise. Toujours NULL pour `monday`.
  team_id           UUID REFERENCES public.org_teams(id) ON DELETE CASCADE,
  unsubscribe_token UUID NOT NULL DEFAULT gen_random_uuid(),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT org_mail_subscriptions_monday_scope CHECK (kind <> 'monday' OR team_id IS NULL),
  -- Quitter l'organisation emporte les abonnements.
  CONSTRAINT org_mail_subscriptions_member_fkey FOREIGN KEY (org_id, user_id)
    REFERENCES public.organization_members (org_id, user_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_org_mail_subscriptions_scope
  ON public.org_mail_subscriptions (org_id, user_id, kind, COALESCE(team_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE UNIQUE INDEX IF NOT EXISTS ux_org_mail_subscriptions_token
  ON public.org_mail_subscriptions (unsubscribe_token);
CREATE INDEX IF NOT EXISTS idx_org_mail_subscriptions_member
  ON public.org_mail_subscriptions (org_id, user_id);
CREATE INDEX IF NOT EXISTS idx_org_mail_subscriptions_team
  ON public.org_mail_subscriptions (team_id);

DROP TRIGGER IF EXISTS org_mail_subscriptions_prevent_user_id_change ON public.org_mail_subscriptions;
CREATE TRIGGER org_mail_subscriptions_prevent_user_id_change
  BEFORE UPDATE ON public.org_mail_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

-- Une période ne s'envoie qu'une fois : la ligne est posée AVANT l'envoi (la
-- clé primaire arbitre deux passages), retirée sur un refus net du fournisseur.
-- Ni `sent_at` ni `skipped_at` : issue inconnue, signalée une fois (`alerted_at`).
CREATE TABLE IF NOT EXISTS public.org_mail_sends (
  subscription_id UUID NOT NULL REFERENCES public.org_mail_subscriptions(id) ON DELETE CASCADE,
  period_key      TEXT NOT NULL CHECK (char_length(period_key) <= 40),
  claimed_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at         TIMESTAMPTZ,
  skipped_at      TIMESTAMPTZ,
  alerted_at      TIMESTAMPTZ,
  PRIMARY KEY (subscription_id, period_key)
);

ALTER TABLE public.org_mail_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_mail_sends ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.org_mail_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.org_mail_sends FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.org_mail_subscriptions TO authenticated;
-- Ni `id` ni `unsubscribe_token` : le client ne les choisit pas.
GRANT INSERT (org_id, user_id, kind, team_id) ON public.org_mail_subscriptions TO authenticated;
GRANT ALL ON public.org_mail_subscriptions TO service_role;
GRANT ALL ON public.org_mail_sends TO service_role;

DROP POLICY IF EXISTS "org_mail_subscriptions_select" ON public.org_mail_subscriptions;
CREATE POLICY "org_mail_subscriptions_select" ON public.org_mail_subscriptions FOR SELECT
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "org_mail_subscriptions_insert" ON public.org_mail_subscriptions;
CREATE POLICY "org_mail_subscriptions_insert" ON public.org_mail_subscriptions FOR INSERT
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_org_member(org_id)
    AND (
      public.is_org_admin(org_id)
      OR (
        kind <> 'monday'
        AND team_id IN (
          SELECT tm.team_id FROM public.org_team_members tm
           WHERE tm.user_id = (SELECT auth.uid()) AND tm.is_lead
          UNION
          SELECT t.id FROM public.org_teams t WHERE t.created_by = (SELECT auth.uid())
        )
      )
    )
    AND (team_id IS NULL OR team_id IN (SELECT t.id FROM public.org_teams t WHERE t.org_id = org_mail_subscriptions.org_id))
  );

DROP POLICY IF EXISTS "org_mail_subscriptions_delete" ON public.org_mail_subscriptions;
CREATE POLICY "org_mail_subscriptions_delete" ON public.org_mail_subscriptions FOR DELETE
  USING (user_id = (SELECT auth.uid()));
$mig$;

  INSERT INTO auth.users(id,email)
    SELECT u, 'u' || right(u::text, 8) || '@p280.invalid' FROM unnest(ARRAY[A,L,M,X]) u;
  INSERT INTO public.profiles(id,email,display_name)
    SELECT id,email,split_part(email,'@',1) FROM auth.users WHERE email LIKE '%@p280.invalid'
    ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.organizations(id,name,join_code,owner_id) VALUES (O,'P280','P280J',A),(O2,'P280B','P280K',X);
  INSERT INTO public.organization_members(org_id,user_id,role) VALUES
    (O,A,'admin'),(O,L,'member'),(O,M,'member'),(O2,X,'admin')
    ON CONFLICT DO NOTHING;
  INSERT INTO public.org_teams(id,org_id,name,created_by) VALUES (T,O,'T',A),(T2,O2,'T2',X);
  INSERT INTO public.org_team_members(org_id,team_id,user_id,is_lead) VALUES (O,T,L,true),(O,T,M,false);

  -- Chaque cas : acteur, ordre, SQLSTATE attendu ('' = réussit), lignes attendues.
  FOR c IN SELECT * FROM (VALUES
    ('01 admin : point du lundi', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''monday'')', O, A), '', 1),
    ('02 responsable : rapport de son equipe', L,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind,team_id) VALUES (%L,%L,''report_weekly'',%L)', O, L, T), '', 1),
    ('03 responsable : point du lundi refuse', L,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''monday'')', O, L), '42501', 0),
    ('04 responsable : rapport de toute l entreprise refuse', L,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''report_weekly'')', O, L), '42501', 0),
    ('05 membre : rapport d equipe refuse', M,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind,team_id) VALUES (%L,%L,''report_weekly'',%L)', O, M, T), '42501', 0),
    ('06 admin : equipe d une autre organisation refusee', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind,team_id) VALUES (%L,%L,''report_weekly'',%L)', O, A, T2), '42501', 0),
    ('07 admin : abonner quelqu un d autre refuse', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''report_weekly'')', O, M), '42501', 0),
    ('08 etranger a l organisation refuse', X,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''monday'')', O, X), '42501', 0),
    ('09 jeton choisi par le client refuse', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind,unsubscribe_token) VALUES (%L,%L,''report_monthly'',gen_random_uuid())', O, A), '42501', 0),
    ('10 point du lundi avec une equipe refuse', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind,team_id) VALUES (%L,%L,''monday'',%L)', O, A, T), '23514', 0),
    ('11 meme abonnement deux fois refuse', A,
      format('INSERT INTO public.org_mail_subscriptions(org_id,user_id,kind) VALUES (%L,%L,''monday'')', O, A), '23505', 0),
    ('12 modification refusee', A,
      'UPDATE public.org_mail_subscriptions SET kind = ''report_weekly''', '42501', 0),
    ('13 traces d envoi illisibles', A,
      'SELECT 1 FROM public.org_mail_sends', '42501', 0),
    ('14 chacun ne lit que les siens', A,
      'SELECT 1 FROM public.org_mail_subscriptions', '', 1),
    ('15 supprimer celui d un autre ne touche rien', M,
      'DELETE FROM public.org_mail_subscriptions', '', 0)
  ) AS v(label, actor, stmt, expected, affected)
  LOOP
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', c.actor::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', c.actor, 'role', 'authenticated')::text, true);
    BEGIN
      EXECUTE c.stmt;
      GET DIAGNOSTICS n = ROW_COUNT;
      IF c.expected = '' AND n = c.affected THEN res := res || ('ok ' || c.label);
      ELSE ko := ko+1; res := res || ('ECHEC ' || c.label || ' : reussi, lignes=' || n); END IF;
    EXCEPTION WHEN OTHERS THEN
      IF SQLSTATE = c.expected THEN res := res || ('ok ' || c.label);
      ELSE ko := ko+1; res := res || ('ECHEC ' || c.label || ' : ' || SQLSTATE || ' ' || SQLERRM); END IF;
    END;
    EXECUTE 'RESET ROLE';
  END LOOP;

  -- 16 · anon ne lit rien
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    PERFORM 1 FROM public.org_mail_subscriptions;
    ko := ko+1; res := res || 'ECHEC 16 anon lit les abonnements'::text;
  EXCEPTION WHEN insufficient_privilege THEN res := res || 'ok 16 anon refuse'::text;
  END;
  EXECUTE 'RESET ROLE';

  -- 17 · le compte d un abonnement ne change pas, meme hors RLS
  BEGIN
    UPDATE public.org_mail_subscriptions SET user_id = M WHERE user_id = A AND org_id = O;
    ko := ko+1; res := res || 'ECHEC 17 user_id modifie'::text;
  EXCEPTION WHEN OTHERS THEN res := res || 'ok 17 user_id immuable'::text;
  END;

  -- 18 · une periode ne se reserve qu une fois
  SELECT id INTO sub FROM public.org_mail_subscriptions WHERE org_id = O AND user_id = L;
  INSERT INTO public.org_mail_sends(subscription_id,period_key) VALUES (sub,'W:p280');
  BEGIN
    INSERT INTO public.org_mail_sends(subscription_id,period_key) VALUES (sub,'W:p280');
    ko := ko+1; res := res || 'ECHEC 18 double reservation'::text;
  EXCEPTION WHEN unique_violation THEN res := res || 'ok 18 reservation unique'::text;
  END;

  -- 19 · quitter l organisation emporte abonnements et traces
  DELETE FROM public.organization_members WHERE org_id = O AND user_id = L;
  SELECT (SELECT count(*) FROM public.org_mail_subscriptions WHERE org_id = O AND user_id = L)
       + (SELECT count(*) FROM public.org_mail_sends WHERE subscription_id = sub) INTO n;
  IF n = 0 THEN res := res || 'ok 19 cascade au depart'::text;
  ELSE ko := ko+1; res := res || ('ECHEC 19 lignes restantes=' || n); END IF;

  RAISE EXCEPTION 'PREUVE-ANNULEE % ECHEC | %', ko, array_to_string(res, ' | ');
END
$proof$;
