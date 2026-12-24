-- ═══════════════════════════════════════════════════════════════════
-- 292 · Index de la clé étrangère composée d'`org_absences`
-- ═══════════════════════════════════════════════════════════════════
--
-- Appliquée le 2026-12-24 (ledger 20261224020329), relue au catalogue.
-- `org_absences_member_fkey (org_id, user_id)` (mig. 275) n'avait pas d'index
-- qui commence par ces deux colonnes : retirer un membre parcourait toutes les
-- absences de l'organisation. `idx_org_absences_user` reste nécessaire à la clé
-- vers `auth.users` (suppression d'un compte).
--
-- Vérification après application :
--   SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_org_absences_member';
--
-- Ordre : libre. Idempotente.

CREATE INDEX IF NOT EXISTS idx_org_absences_member
  ON public.org_absences (org_id, user_id);
