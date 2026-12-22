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

BEGIN;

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

COMMIT;
