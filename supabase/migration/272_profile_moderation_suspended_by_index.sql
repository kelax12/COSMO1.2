-- ═══════════════════════════════════════════════════════════════════
-- 272 · Index de la clé étrangère `profile_moderation.suspended_by`
-- ═══════════════════════════════════════════════════════════════════
-- Appliquée le 2026-12-24 (ledger 20261224175313), relue au catalogue.
--
-- Pourquoi : la mig. 270 crée `profile_moderation.suspended_by REFERENCES
-- auth.users(id) ON DELETE SET NULL` sans index. L'advisor de performance
-- `unindexed_foreign_keys` le signale (1 occurrence, relevé du 2026-12-21) et
-- la garde Posture le bloque : une FK sans index est un défaut de conception
-- (`PERF_BLOQUANTS` de `scripts/check-supabase-posture.mjs`). La suppression
-- d'un compte admin parcourrait toute la table pour poser les NULL.
--
-- Effet : un index, rien d'autre. Aucune donnée, aucun droit, aucune policy.
-- Table petite (une ligne par profil suspendu) : pas de CONCURRENTLY.
--
-- À appliquer : la déplacer dans `supabase/migration/` dans le commit qui
-- consigne son entrée au ledger et la relecture au catalogue (`pg_indexes`).
-- ═══════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_profile_moderation_suspended_by
  ON public.profile_moderation (suspended_by);
