-- Preuve de la mig. 270 (profil social), acteur par acteur.
--
-- Forme de `208-210.proof.sql` : un SEUL bloc `DO` qui se termine TOUJOURS
-- par `RAISE EXCEPTION`. La migration est EMBARQUÉE (texte identique à
-- `supabase/migration/270_profil_social.sql`) : la preuve se joue
-- AVANT application et s'annule avec elle.
--   → « PREUVE-ANNULEE 0 ECHEC | ok 01 … »
--
-- Acteurs : U (propriétaire, « Élodie Martin »), V (ami de U), W (inconnu,
-- même nom), X (sans nom), anon. Comptes fabriqués, annulés avec le bloc.
--
-- Ce qui est vérifié, APRÈS la migration :
--   · pseudo dérivé du nom, suffixe en cas de doublon, `user_NNNNN` sans nom
--     (et jamais le début de l'e-mail, que la création de profil prend pour nom) ;
--   · pseudo réservé et format invalide refusés ; proposition pour un compte existant ;
--   · visibilité initiale d'une habitude = préférence du propriétaire ;
--   · `get_profile` : anon OFF (identité seule), anon ON (public seul), ami
--     (amis + public), inconnu (public, sans id), propriétaire (tout) ;
--     par id refusé à l'inconnu ; profil suspendu = NULL pour tous ;
--   · séries de `_profile_habits` = `get_my_habits` pour le propriétaire ;
--   · stats 7 jours : tâche terminée, occurrences d'un événement quotidien ;
--     une visibilité par stat (seule la stat rendue publique est montrée) ;
--   · demande d'ami par pseudo sans e-mail ; signalement unique ; admin refusé ;
--   · catégories : un OKR ou une tâche faite suit sa catégorie (héritée de la
--     parente), son réglage propre l'emporte ; tâche sans catégorie privée ;
--     un éditeur d'une tâche partagée n'en change pas la visibilité ;
--   · droits : tables de modération fermées, fonctions internes non exécutables ;
--   · signalements traités purgés après 1 an, ouverts et récents gardés.
--
-- Procédure d'application en production (après accord d'Axel, phase 6) :
--   1. relire le ledger et `ls supabase/migration` : renuméroter si 270 est pris ;
--   2. jouer CETTE preuve sur la préprod : « PREUVE-ANNULEE 0 ECHEC » ;
--   3. déplacer le fichier dans `supabase/migration/`, l'appliquer sous son nom ;
--   4. relire au catalogue : colonnes `profiles.username`, `habits.visibility`,
--      `okrs.visibility`, `tasks.visibility`, `categories.visibility`, `get_profile`.
--
-- Passe témoin, jouée SANS la migration (retirer l'`EXECUTE $mig$`) : chaque
-- vérification échoue (colonnes et fonctions absentes).

DO $proof$
DECLARE
  r   text[] := '{}';
  ko  int := 0;
  U   constant uuid := '00000000-0000-0000-0000-00000000a269';
  V   constant uuid := '00000000-0000-0000-0000-00000000b269';
  W   constant uuid := '00000000-0000-0000-0000-00000000c269';
  X   constant uuid := '00000000-0000-0000-0000-00000000d269';
  hpub  uuid; hfri uuid; hpri uuid;
  cpar  uuid; cchi uuid; okc uuid; okp uuid; okn uuid; tchi uuid; tfri uuid;
  n   int;
  s   text;
  sx  text;
  b   boolean;
  j   jsonb;
BEGIN
  EXECUTE $mig$
-- ═══════════════════════════════════════════════════════════════════
-- 270 · Profil social : pseudo, visibilité par élément, profil @pseudo,
--       ajout d'ami par pseudo, signalement et suspension, « Votre activité »
--
-- Proposition : docs/propositions/2026-11-29-menu-compte-et-profil.md
-- (phase 1 tranchée par Axel, phase 2 = ce fichier). Numéro PROVISOIRE :
-- relire le ledger ET `ls supabase/migration` le jour de l'application.
--
-- ── CE QUI CHANGE ──────────────────────────────────────────────────
--
--   1. `profiles` : `username` (3 à 20, a-z 0-9 _, unique, mots réservés
--      refusés), `public_profile` (interrupteur global, OFF par défaut),
--      préférences de visibilité des nouveaux éléments, une visibilité par
--      stat (tâches, habitudes, KR, agenda : maquette 390), une pour la
--      grille du temps travaillé (maquette 410).
--      Nouveau compte : pseudo dérivé du nom à la création du profil
--      (`user_NNNNN` sans nom). Compte existant : NULL jusqu'au choix.
--   2. Visibilité private | friends | public : `habits.visibility` (réglage
--      propre, préférence à l'INSERT) ; `okrs`, `tasks`, `categories` :
--      NULL = suivre la catégorie (héritée des parentes), sinon réglage propre
--      qui l'emporte. Tâches montrées : faites sur 7 jours.
--   3. Lecture d'un profil : RPC `get_profile` seule (anon compris), liste
--      blanche de champs, niveau calculé (propriétaire, ami, visiteur).
--      Aucune table ni vue nouvelle n'est lisible par `anon`.
--   4. `send_friend_request_by_username` : demande d'ami sans révéler l'e-mail.
--   5. `profile_reports`, `profile_moderation` : aucune policy, aucun GRANT ;
--      écriture par `report_profile` (compte connecté, 5 par jour), lecture
--      et suspension par les RPC admin gardées par `is_admin()`.
--   6. « Votre activité » reprend le rapport hebdo existant, calculé côté
--      client : aucune fonction ici.
--
-- ── CE QUI NE CHANGE PAS ───────────────────────────────────────────
--
--   · `get_my_habits`, `create_profile_for_new_user`,
--     `enforce_profile_integrity` ne sont pas réécrites (sessions
--     concurrentes) : tout passe par des fonctions et triggers dédiés.
--   · `friend_requests` garde sa forme ; une demande par pseudo porte
--     `email = '@<pseudo>'` (marqueur d'affichage, jamais une adresse).
--
-- Idempotente / rejouable.
-- ═══════════════════════════════════════════════════════════════════

-- ─── 1. profiles : colonnes et contraintes ─────────────────────────

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS username                  text,
  ADD COLUMN IF NOT EXISTS public_profile            boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS default_visibility_habits text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS default_visibility_okrs   text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS stats_tasks_visibility    text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS stats_habits_visibility   text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS stats_kr_visibility       text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS stats_agenda_visibility   text    NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS worktime_visibility       text    NOT NULL DEFAULT 'private';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_username_format;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_username_format
  CHECK (username IS NULL OR username ~ '^[a-z0-9_]{3,20}$');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_visibility_values;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_visibility_values
  CHECK (default_visibility_habits IN ('private', 'friends', 'public')
     AND default_visibility_okrs   IN ('private', 'friends', 'public')
     AND stats_tasks_visibility    IN ('private', 'friends', 'public')
     AND stats_habits_visibility   IN ('private', 'friends', 'public')
     AND stats_kr_visibility       IN ('private', 'friends', 'public')
     AND stats_agenda_visibility   IN ('private', 'friends', 'public')
     AND worktime_visibility       IN ('private', 'friends', 'public'));

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key
  ON public.profiles (username) WHERE username IS NOT NULL;

-- Le propriétaire écrit ces colonnes (policy UPDATE existante : id = auth.uid()).
GRANT UPDATE (username, public_profile, default_visibility_habits,
              default_visibility_okrs, stats_tasks_visibility, stats_habits_visibility,
              stats_kr_visibility, stats_agenda_visibility, worktime_visibility)
  ON public.profiles TO authenticated;

-- ─── 2. Pseudos réservés (routes, marque, insultes fr/en) ──────────
-- Liste fixe : la modifier = une migration suivante. Mots exacts, plus
-- quelques racines injurieuses refusées partout dans le pseudo (choisies
-- pour ne pas toucher de mots courants : ni « con », ni « pute »).

CREATE OR REPLACE FUNCTION public.is_reserved_username(p text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT lower(p) = ANY (ARRAY[
      -- routes et pages
      'admin','api','app','assets','auth','blog','guide','login','logout','signup',
      'register','settings','parametres','dashboard','tasks','taches','agenda',
      'habits','habitudes','okr','okrs','statistics','statistiques','entreprise',
      'enterprise','organization','organisation','premium','invite','hebdo',
      'profil','profile','u','user','users','me','moi','help','aide','support',
      'contact','legal','cgu','privacy','about','a_propos','status','www','mail',
      'email','billing','stripe','webhook','security','securite',
      -- marque et autorité
      'cosmo','thecosmo','cosmo_app','team','equipe','root','system','staff',
      'official','officiel','moderator','moderateur','null','undefined','anonymous',
      -- insultes, mots exacts
      'con','conne','pute','putain','merde','batard','nique','fdp','pd','shit',
      'cunt','dick','slut','nazi'
    ])
    OR lower(p) ~ '(fuck|salope|connard|connasse|encul|nigger|nigga|faggot|hitler|whore|bitch|asshole)';
$$;

-- Trigger INVOKER (jamais DEFINER sur un trigger, mig. 108) : normalise et
-- refuse un pseudo réservé. Format : contrainte CHECK ; doublon : index unique.
CREATE OR REPLACE FUNCTION public.enforce_username_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.username IS NOT NULL THEN
    NEW.username := lower(btrim(NEW.username));
    IF (TG_OP = 'INSERT' OR NEW.username IS DISTINCT FROM OLD.username)
       AND public.is_reserved_username(NEW.username) THEN
      RAISE EXCEPTION 'username_reserved' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_username_rules ON public.profiles;
CREATE TRIGGER profiles_username_rules
  BEFORE INSERT OR UPDATE OF username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.enforce_username_rules();

-- ─── 3. Pseudo dérivé du nom ───────────────────────────────────────

-- « Élodie Martin » → « elodie_martin » ; NULL si moins de 3 caractères utiles.
-- 17 caractères au plus : la place d'un suffixe numérique (20 au total).
CREATE OR REPLACE FUNCTION public.username_from_name(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE WHEN length(s) >= 3 THEN s END
    FROM (
      SELECT btrim(left(btrim(regexp_replace(
               translate(lower(coalesce(p_name, '')),
                         'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ',
                         'aaaaaaceeeeiiiinooooouuuuyy'),
               '[^a-z0-9]+', '_', 'g'), '_'), 17), '_') AS s
    ) x;
$$;

-- Premier pseudo libre à partir d'une base : base, base2, base3… ; sans base
-- (ou après 999 essais), `user_` + 5 chiffres. DEFINER : voit tous les
-- pseudos, la RLS de `profiles` ne montrant que soi, ses amis et son org.
CREATE OR REPLACE FUNCTION public.available_username(p_base text)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_try text;
  i     int;
BEGIN
  IF p_base IS NOT NULL AND p_base ~ '^[a-z0-9_]{3,17}$' THEN
    FOR i IN 1..999 LOOP
      v_try := CASE WHEN i = 1 THEN p_base ELSE p_base || i::text END;
      IF NOT public.is_reserved_username(v_try)
         AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = v_try) THEN
        RETURN v_try;
      END IF;
    END LOOP;
  END IF;
  LOOP
    v_try := 'user_' || lpad((floor(random() * 100000))::int::text, 5, '0');
    IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.username = v_try) THEN
      RETURN v_try;
    END IF;
  END LOOP;
END;
$$;

-- Appelée par le trigger de création de profil, qui peut tourner sous
-- `authenticated` (policy « Users can insert own profile ») : EXECUTE gardé
-- pour authenticated, retiré à anon. Elle ne rend qu'un pseudo libre.
REVOKE ALL ON FUNCTION public.available_username(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.available_username(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.available_username(text) TO authenticated;

-- Nouveau compte : pseudo posé à la création du profil (décision d'Axel).
-- Les profils existants ne passent pas par ici (fenêtre « Choisis ton pseudo »).
-- Sans nom, la création de profil prend le début de l'e-mail comme nom : il
-- ne doit pas devenir le pseudo (il le révélerait). Il vaut alors « sans nom ».
CREATE OR REPLACE FUNCTION public.name_for_username(p_display_name text, p_email text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_display_name IS NULL THEN NULL
    WHEN p_email IS NOT NULL
         AND lower(btrim(p_display_name)) = lower(split_part(p_email, '@', 1)) THEN NULL
    ELSE p_display_name
  END;
$$;

CREATE OR REPLACE FUNCTION public.assign_username_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.username IS NULL THEN
    NEW.username := public.available_username(
      public.username_from_name(public.name_for_username(NEW.display_name, NEW.email)));
  END IF;
  RETURN NEW;
END;
$$;

-- Nom alphabétique avant `profiles_username_rules` : le pseudo posé ici est
-- ensuite normalisé et contrôlé par l'autre trigger.
DROP TRIGGER IF EXISTS profiles_assign_username ON public.profiles;
CREATE TRIGGER profiles_assign_username
  BEFORE INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.assign_username_on_insert();

-- Nom posé depuis le début de l'e-mail (compte sans nom, ou synchronisation OAuth
-- sans nom) : marqué au moment où il est ÉCRIT, avec l'e-mail de ce moment ; un
-- changement d'adresse ultérieur ne le démasque donc pas. `get_profile` ne le
-- montre qu'au propriétaire. Pas de GRANT : la personne ne pose pas ce drapeau.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name_auto boolean NOT NULL DEFAULT false;

-- Rattrapage : l'e-mail courant, ET ceux des identités (une adresse changée depuis
-- la création garde son ancienne forme dans `auth.identities`).
UPDATE public.profiles p
   SET display_name_auto = true
 WHERE NOT p.display_name_auto
   AND p.display_name IS NOT NULL
   AND (public.name_for_username(p.display_name, p.email) IS NULL
        OR EXISTS (SELECT 1 FROM auth.identities i
                    WHERE i.user_id = p.id
                      AND public.name_for_username(p.display_name, i.identity_data->>'email') IS NULL));

CREATE OR REPLACE FUNCTION public.mark_display_name_auto()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- Un drapeau posé explicitement (service, migration) est respecté.
  IF TG_OP = 'INSERT'
     OR (NEW.display_name IS DISTINCT FROM OLD.display_name
         AND NEW.display_name_auto IS NOT DISTINCT FROM OLD.display_name_auto) THEN
    NEW.display_name_auto := NEW.display_name IS NOT NULL
      AND public.name_for_username(NEW.display_name, NEW.email) IS NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_display_name_auto ON public.profiles;
CREATE TRIGGER profiles_display_name_auto
  BEFORE INSERT OR UPDATE OF display_name ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.mark_display_name_auto();

REVOKE ALL ON FUNCTION public.mark_display_name_auto() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_display_name_auto() FROM anon, authenticated;

-- Proposition préremplie de la fenêtre « Choisis ton pseudo » (comptes existants).
CREATE OR REPLACE FUNCTION public.suggest_my_username()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid  uuid := auth.uid();
  v_name text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  SELECT public.name_for_username(p.display_name, p.email) INTO v_name
    FROM public.profiles p WHERE p.id = v_uid;
  RETURN public.available_username(public.username_from_name(v_name));
END;
$$;

REVOKE ALL ON FUNCTION public.suggest_my_username() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.suggest_my_username() FROM anon;
GRANT EXECUTE ON FUNCTION public.suggest_my_username() TO authenticated;

-- ─── 4. Visibilité : habitudes, OKR, tâches, catégories ────────────
-- Niveau effectif d'un élément = son réglage propre s'il en a un, sinon
-- celui de sa catégorie (hérité de la plus proche catégorie parente réglée),
-- sinon privé. Les habitudes n'ont pas de catégorie : réglage propre seul.

ALTER TABLE public.habits     ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';
ALTER TABLE public.okrs       ADD COLUMN IF NOT EXISTS visibility text;
ALTER TABLE public.tasks      ADD COLUMN IF NOT EXISTS visibility text;
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS visibility text;

ALTER TABLE public.habits DROP CONSTRAINT IF EXISTS habits_visibility_check;
ALTER TABLE public.habits ADD CONSTRAINT habits_visibility_check
  CHECK (visibility IN ('private', 'friends', 'public'));
ALTER TABLE public.okrs DROP CONSTRAINT IF EXISTS okrs_visibility_check;
ALTER TABLE public.okrs ADD CONSTRAINT okrs_visibility_check
  CHECK (visibility IS NULL OR visibility IN ('private', 'friends', 'public'));
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_visibility_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_visibility_check
  CHECK (visibility IS NULL OR visibility IN ('private', 'friends', 'public'));
ALTER TABLE public.categories DROP CONSTRAINT IF EXISTS categories_visibility_check;
ALTER TABLE public.categories ADD CONSTRAINT categories_visibility_check
  CHECK (visibility IS NULL OR visibility IN ('private', 'friends', 'public'));

-- À la création : une habitude reçoit la préférence du propriétaire ; un OKR
-- sans catégorie aussi ; un OKR rangé dans une catégorie la suit (NULL) ; une
-- tâche suit toujours sa catégorie (NULL), son réglage propre se pose ensuite
-- dans la fiche tâche. INVOKER : lit la ligne `profiles` du propriétaire.
CREATE OR REPLACE FUNCTION public.set_initial_visibility()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'habits' THEN
    NEW.visibility := coalesce((SELECT p.default_visibility_habits FROM public.profiles p
                                 WHERE p.id = NEW.user_id), 'private');
  ELSIF TG_TABLE_NAME = 'okrs' THEN
    NEW.visibility := CASE WHEN NEW.category IS NOT NULL THEN NULL
                           ELSE coalesce((SELECT p.default_visibility_okrs FROM public.profiles p
                                           WHERE p.id = NEW.user_id), 'private') END;
  ELSE
    NEW.visibility := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS habits_initial_visibility ON public.habits;
CREATE TRIGGER habits_initial_visibility
  BEFORE INSERT ON public.habits
  FOR EACH ROW EXECUTE FUNCTION public.set_initial_visibility();

DROP TRIGGER IF EXISTS okrs_initial_visibility ON public.okrs;
CREATE TRIGGER okrs_initial_visibility
  BEFORE INSERT ON public.okrs
  FOR EACH ROW EXECUTE FUNCTION public.set_initial_visibility();

DROP TRIGGER IF EXISTS tasks_initial_visibility ON public.tasks;
CREATE TRIGGER tasks_initial_visibility
  BEFORE INSERT ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_initial_visibility();

-- Un collaborateur éditeur peut modifier une tâche partagée (RLS de `tasks`) :
-- il ne doit pas en changer la visibilité, qui appartient au propriétaire.
CREATE OR REPLACE FUNCTION public.task_visibility_owner_only()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.visibility IS DISTINCT FROM OLD.visibility
     AND OLD.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'visibility_owner_only' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tasks_visibility_owner_only ON public.tasks;
CREATE TRIGGER tasks_visibility_owner_only
  BEFORE UPDATE OF visibility ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.task_visibility_owner_only();

-- Fonctions de trigger : jamais appelables en direct (mig. 064b, 094b).
REVOKE ALL ON FUNCTION public.enforce_username_rules()     FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assign_username_on_insert()  FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_initial_visibility()     FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_visibility_owner_only() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_username_rules()     FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assign_username_on_insert()  FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_initial_visibility()     FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.task_visibility_owner_only() FROM anon, authenticated;

-- Niveau d'une catégorie : le sien, sinon celui de la plus proche parente
-- réglée (profondeur bornée à 20). NULL si aucune n'est réglée.
CREATE OR REPLACE FUNCTION public._category_visibility(p_category uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH RECURSIVE up AS (
    SELECT c.id, c.parent_id, c.visibility, 0 AS depth
      FROM public.categories c WHERE c.id = p_category
    UNION ALL
    SELECT c.id, c.parent_id, c.visibility, up.depth + 1
      FROM public.categories c JOIN up ON c.id = up.parent_id
     WHERE up.visibility IS NULL AND up.depth < 20
  )
  SELECT visibility FROM up WHERE visibility IS NOT NULL ORDER BY depth LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public._category_visibility(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public._category_visibility(uuid) FROM anon, authenticated;

-- ─── 5. Modération : tables fermées ────────────────────────────────

CREATE TABLE IF NOT EXISTS public.profile_moderation (
  user_id      uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  suspended_at timestamptz NOT NULL DEFAULT now(),
  suspended_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.profile_reports (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_id   uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason      text NOT NULL CHECK (reason IN ('offensive', 'impersonation', 'spam', 'other')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  handled_at  timestamptz
);

-- Un signalement ouvert par couple (auteur, cible).
CREATE UNIQUE INDEX IF NOT EXISTS profile_reports_open_once
  ON public.profile_reports (reporter_id, target_id) WHERE handled_at IS NULL;
CREATE INDEX IF NOT EXISTS profile_reports_target ON public.profile_reports (target_id);

ALTER TABLE public.profile_moderation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_reports    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profile_moderation FROM anon, authenticated;
REVOKE ALL ON public.profile_reports    FROM anon, authenticated;

-- Une suspension ne change jamais de compte (checklist mass-assignment V1).
DROP TRIGGER IF EXISTS profile_moderation_prevent_user_id_change ON public.profile_moderation;
CREATE TRIGGER profile_moderation_prevent_user_id_change
  BEFORE UPDATE ON public.profile_moderation
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_id_change();

-- ─── 6. Calculs internes (DEFINER, aucun client ne les appelle) ────

-- Séries et calendrier des habitudes d'UN utilisateur, filtrés par niveaux.
-- Séries : même calcul que `get_my_habits` (mig. 254), restreint à p_user ;
-- la preuve compare les deux pour le propriétaire.
CREATE OR REPLACE FUNCTION public._profile_habits(p_user uuid, p_levels text[], p_today date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH hab AS (
    SELECT h.id, h.name, h.icon, h.color, h.visibility, h.created_at,
           h.scheduled_days, h.schedule_history,
           (h.scheduled_days IS NOT NULL OR jsonb_array_length(h.schedule_history) > 0) AS planned
      FROM public.habits h
     WHERE h.user_id = p_user AND h.visibility = ANY (p_levels)
  ),
  days AS (
    SELECT c.habit_id, c.day AS d
      FROM public.habit_completions c
      JOIN hab ON hab.id = c.habit_id
     WHERE c.user_id = p_user AND c.day <= p_today
  ),
  totals AS (
    SELECT habit_id, MIN(d) AS first_day FROM days GROUP BY habit_id
  ),
  grouped AS (
    SELECT dy.habit_id, dy.d,
           dy.d - (row_number() OVER (PARTITION BY dy.habit_id ORDER BY dy.d))::int AS island
      FROM days dy JOIN hab ON hab.id = dy.habit_id AND NOT hab.planned
  ),
  runs AS (
    SELECT habit_id, island, COUNT(*)::int AS len, MAX(d) AS last_day
      FROM grouped GROUP BY habit_id, island
  ),
  agg_plain AS (
    SELECT r.habit_id, MAX(r.len) AS best,
           COALESCE(MAX(r.len) FILTER (WHERE r.last_day >= p_today - 1), 0) AS current
      FROM runs r GROUP BY r.habit_id
  ),
  sched AS (
    SELECT hab.id AS habit_id, g.d::date AS d, (dy.d IS NOT NULL) AS is_done,
           row_number() OVER (PARTITION BY hab.id ORDER BY g.d) AS rn
      FROM hab
      JOIN totals t ON t.habit_id = hab.id
      CROSS JOIN LATERAL generate_series(GREATEST(t.first_day, p_today - 3650), p_today, interval '1 day') AS g(d)
      LEFT JOIN days dy ON dy.habit_id = hab.id AND dy.d = g.d::date
     WHERE hab.planned
       AND public.habit_day_scheduled(hab.scheduled_days, hab.schedule_history, g.d::date)
  ),
  last_sched AS (
    SELECT DISTINCT ON (habit_id) habit_id, rn AS last_rn, d AS last_d, is_done AS last_done
      FROM sched ORDER BY habit_id, rn DESC
  ),
  islands AS (
    SELECT habit_id, rn, rn - row_number() OVER (PARTITION BY habit_id ORDER BY rn) AS island
      FROM sched WHERE is_done
  ),
  sruns AS (
    SELECT habit_id, island, COUNT(*)::int AS len, MAX(rn) AS end_rn
      FROM islands GROUP BY habit_id, island
  ),
  agg_planned AS (
    SELECT r.habit_id, MAX(r.len) AS best,
           COALESCE(MAX(r.len) FILTER (
             WHERE r.end_rn >= ls.last_rn
                   - CASE WHEN ls.last_d = p_today AND NOT ls.last_done THEN 1 ELSE 0 END
           ), 0) AS current
      FROM sruns r JOIN last_sched ls ON ls.habit_id = r.habit_id
     GROUP BY r.habit_id
  ),
  agg AS (
    SELECT habit_id, best, current FROM agg_plain
    UNION ALL
    SELECT habit_id, best, current FROM agg_planned
  ),
  -- Taux sur 30 jours : jours cochés parmi les jours prévus depuis la création.
  rate AS (
    SELECT hab.id AS habit_id,
           COUNT(*) FILTER (WHERE public.habit_day_scheduled(hab.scheduled_days, hab.schedule_history, g.d::date)) AS planned_n,
           COUNT(dy.d) FILTER (WHERE public.habit_day_scheduled(hab.scheduled_days, hab.schedule_history, g.d::date)) AS done_n
      FROM hab
      CROSS JOIN LATERAL generate_series(GREATEST(hab.created_at::date, p_today - 29), p_today, interval '1 day') AS g(d)
      LEFT JOIN days dy ON dy.habit_id = hab.id AND dy.d = g.d::date
     GROUP BY hab.id
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id',             hab.id,
           'name',           hab.name,
           'icon',           hab.icon,
           'color',          hab.color,
           'visibility',     hab.visibility,
           'streak_current', coalesce(a.current, 0),
           'streak_best',    coalesce(a.best, 0),
           'success_rate_30', CASE WHEN coalesce(rt.planned_n, 0) = 0 THEN NULL
                                   ELSE round(100.0 * rt.done_n / rt.planned_n)::int END,
           -- Calendrier des coches : 12 semaines.
           'calendar', coalesce((SELECT jsonb_agg(dy.d ORDER BY dy.d)
                                   FROM days dy
                                  WHERE dy.habit_id = hab.id AND dy.d > p_today - 84), '[]'::jsonb)
         ) ORDER BY hab.created_at), '[]'::jsonb)
    FROM hab
    LEFT JOIN agg a  ON a.habit_id = hab.id
    LEFT JOIN rate rt ON rt.habit_id = hab.id;
$$;

CREATE OR REPLACE FUNCTION public._profile_okrs(p_user uuid, p_levels text[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id',          o.id,
           'title',       o.title,
           'visibility',  o.visibility,
           'effective',   coalesce(o.visibility, public._category_visibility(o.category), 'private'),
           'progress',    o.progress,
           'completed',   o.completed,
           'end_date',    o.end_date,
           'key_results', coalesce((
             SELECT jsonb_agg(jsonb_build_object(
                      'title', k.title, 'unit', k.unit,
                      'current_value', k.current_value, 'target_value', k.target_value,
                      'completed', k.completed) ORDER BY k.created_at)
               FROM public.key_results k
              WHERE k.okr_id = o.id AND k.user_id = p_user), '[]'::jsonb)
         ) ORDER BY o.end_date, o.created_at), '[]'::jsonb)
    FROM public.okrs o
   WHERE o.user_id = p_user
     AND coalesce(o.visibility, public._category_visibility(o.category), 'private') = ANY (p_levels);
$$;

-- Tâches terminées ces 7 derniers jours, au niveau effectif autorisé.
CREATE OR REPLACE FUNCTION public._profile_tasks(p_user uuid, p_levels text[])
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'id',           t.id,
           'name',         t.name,
           'completed_at', t.completed_at,
           'visibility',   t.visibility,
           'effective',    coalesce(t.visibility, public._category_visibility(t.category), 'private')
         ) ORDER BY t.completed_at DESC), '[]'::jsonb)
    FROM public.tasks t
   WHERE t.user_id = p_user AND t.completed
     AND t.completed_at >= now() - interval '7 days'
     AND coalesce(t.visibility, public._category_visibility(t.category), 'private') = ANY (p_levels);
$$;

-- Stats des 7 derniers jours glissants (décision d'Axel), en UTC.
--   tasks_done      : tâches du propriétaire terminées ;
--   habits_done / habits_planned : coches sur les jours prévus ;
--   kr_advanced     : résultats clés distincts ayant progressé ;
--   agenda_minutes  : durée des occurrences commençant dans la fenêtre,
--                     récurrences dépliées comme `src/modules/events/recurrence.ts`
--                     (daily, weekly, custom par jour de semaine, exceptions).
CREATE OR REPLACE FUNCTION public._weekly_stats(p_user uuid, p_now timestamptz)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH w AS (
    SELECT p_now - interval '7 days' AS w_from, p_now AS w_to,
           (p_now - interval '6 days')::date AS d_from, p_now::date AS d_to
  ),
  hab_days AS (
    SELECT h.id, g.d::date AS d,
           EXISTS (SELECT 1 FROM public.habit_completions c
                    WHERE c.habit_id = h.id AND c.day = g.d::date) AS done
      FROM public.habits h
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(GREATEST(w.d_from, h.created_at::date), w.d_to, interval '1 day') AS g(d)
     WHERE h.user_id = p_user
       AND public.habit_day_scheduled(h.scheduled_days, h.schedule_history, g.d::date)
  ),
  occ AS (
    -- Événement simple
    SELECT e.end_time - e.start_time AS dur
      FROM public.events e, w
     WHERE e.user_id = p_user AND e.recurrence = 'none'
       AND e.start_time >= w.w_from AND e.start_time <= w.w_to
    UNION ALL
    -- Récurrent : occurrences start + k pas, dans la fenêtre
    SELECT e.end_time - e.start_time
      FROM public.events e
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(
        e.start_time + (GREATEST(0, ceil(extract(epoch FROM (w.w_from - e.start_time))
                                         / (86400 * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END)))
                        * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END) * interval '1 day',
        w.w_to,
        CASE e.recurrence WHEN 'weekly' THEN interval '7 days' ELSE interval '1 day' END
      ) AS o(s)
     WHERE e.user_id = p_user
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND NOT (e.recurrence = 'custom' AND cardinality(e.recurrence_days) = 0)
       AND (e.recurrence <> 'custom' OR extract(dow FROM o.s)::int = ANY (e.recurrence_days))
       AND NOT (to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ANY (e.exceptions))
  )
  SELECT jsonb_build_object(
    'tasks_done', (SELECT COUNT(*) FROM public.tasks t, w
                    WHERE t.user_id = p_user AND t.completed
                      AND t.completed_at >= w.w_from AND t.completed_at <= w.w_to),
    'habits_done',    (SELECT COUNT(*) FILTER (WHERE done) FROM hab_days),
    'habits_planned', (SELECT COUNT(*) FROM hab_days),
    'kr_advanced', (SELECT COUNT(DISTINCT k.kr_id) FROM public.kr_completions k, w
                     WHERE k.user_id = p_user
                       AND k.completed_at >= w.w_from AND k.completed_at <= w.w_to),
    'agenda_minutes', (SELECT coalesce(round(extract(epoch FROM sum(dur)) / 60), 0)::int FROM occ)
  );
$$;

-- Grille du temps travaillé (maquettes 408 à 410) : minutes par jour sur
-- 26 semaines (182 jours finissant à p_today), en UTC. Même définition que
-- `get_work_time_stats` (page Statistiques) : temps estimé des tâches faites,
-- des habitudes cochées, des KR avancés (table `key_results`, JSONB des OKR
-- en repli), durée des événements ; ici CHAQUE occurrence d'un événement
-- récurrent compte (décision d'Axel). Tout compte, privé compris : la grille
-- ne montre qu'un total par jour, jamais un élément (décision d'Axel).
-- Ne rend que les jours non nuls : {"total_minutes": n, "days": {"AAAA-MM-JJ": m}}.
CREATE OR REPLACE FUNCTION public._work_time_days(p_user uuid, p_today date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH w AS (
    SELECT p_today - 181 AS d_from, p_today AS d_to,
           (p_today - 181)::timestamp AT TIME ZONE 'UTC' AS t_from,
           (p_today + 1)::timestamp   AT TIME ZONE 'UTC' AS t_to
  ),
  kr_minutes_raw AS (
    SELECT kr.id AS kr_id, kr.estimated_time::numeric AS minutes, 1 AS src
      FROM public.key_results kr
     WHERE kr.user_id = p_user
    UNION ALL
    SELECT (e.elem->>'id')::uuid,
           coalesce(nullif(e.elem->>'estimatedTime', '')::numeric, 0),
           2
      FROM public.okrs o
      CROSS JOIN LATERAL jsonb_array_elements(o.key_results) AS e(elem)
     WHERE o.user_id = p_user
       AND e.elem->>'id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       AND (e.elem->>'estimatedTime' IS NULL OR (e.elem->>'estimatedTime') ~ '^\d+(\.\d+)?$')
  ),
  kr_minutes AS (
    SELECT DISTINCT ON (kr_id) kr_id, minutes FROM kr_minutes_raw ORDER BY kr_id, src
  ),
  parts AS (
    SELECT (t.completed_at AT TIME ZONE 'UTC')::date AS d, coalesce(t.estimated_time, 0)::numeric AS m
      FROM public.tasks t, w
     WHERE t.user_id = p_user AND t.completed
       AND t.completed_at >= w.t_from AND t.completed_at < w.t_to
    UNION ALL
    SELECT c.day, h.estimated_time::numeric
      FROM public.habit_completions c
      JOIN public.habits h ON h.id = c.habit_id AND h.user_id = c.user_id, w
     WHERE c.user_id = p_user AND c.day BETWEEN w.d_from AND w.d_to
    UNION ALL
    SELECT (k.completed_at AT TIME ZONE 'UTC')::date, coalesce(m.minutes, 0)
      FROM public.kr_completions k
      LEFT JOIN kr_minutes m ON m.kr_id = k.kr_id, w
     WHERE k.user_id = p_user
       AND k.completed_at >= w.t_from AND k.completed_at < w.t_to
    UNION ALL
    -- Événement simple
    SELECT (e.start_time AT TIME ZONE 'UTC')::date,
           extract(epoch FROM (e.end_time - e.start_time)) / 60
      FROM public.events e, w
     WHERE e.user_id = p_user AND e.recurrence = 'none'
       AND e.start_time >= w.t_from AND e.start_time < w.t_to
    UNION ALL
    -- Récurrent : occurrences start + k pas, dépliées comme `_weekly_stats`
    SELECT (o.s AT TIME ZONE 'UTC')::date,
           extract(epoch FROM (e.end_time - e.start_time)) / 60
      FROM public.events e
      CROSS JOIN w
      CROSS JOIN LATERAL generate_series(
        e.start_time + (GREATEST(0, ceil(extract(epoch FROM (w.t_from - e.start_time))
                                         / (86400 * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END)))
                        * CASE e.recurrence WHEN 'weekly' THEN 7 ELSE 1 END) * interval '1 day',
        w.t_to - interval '1 microsecond',
        CASE e.recurrence WHEN 'weekly' THEN interval '7 days' ELSE interval '1 day' END
      ) AS o(s)
     WHERE e.user_id = p_user
       AND e.recurrence IN ('daily', 'weekly', 'custom')
       AND NOT (e.recurrence = 'custom' AND cardinality(e.recurrence_days) = 0)
       AND (e.recurrence <> 'custom' OR extract(dow FROM o.s)::int = ANY (e.recurrence_days))
       AND NOT (to_char(o.s AT TIME ZONE 'UTC', 'YYYY-MM-DD') = ANY (e.exceptions))
  ),
  per_day AS (
    SELECT d, round(sum(m))::int AS m FROM parts GROUP BY d HAVING round(sum(m)) > 0
  )
  SELECT jsonb_build_object(
    'total_minutes', coalesce((SELECT sum(m) FROM per_day), 0)::int,
    'days', coalesce((SELECT jsonb_object_agg(to_char(d, 'YYYY-MM-DD'), m) FROM per_day), '{}'::jsonb)
  );
$$;

REVOKE ALL ON FUNCTION public._profile_habits(uuid, text[], date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public._profile_okrs(uuid, text[])         FROM PUBLIC;
REVOKE ALL ON FUNCTION public._profile_tasks(uuid, text[])        FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public._profile_tasks(uuid, text[])    FROM anon, authenticated;
REVOKE ALL ON FUNCTION public._weekly_stats(uuid, timestamptz)    FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public._profile_habits(uuid, text[], date) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._profile_okrs(uuid, text[])         FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._weekly_stats(uuid, timestamptz)    FROM anon, authenticated;
REVOKE ALL ON FUNCTION public._work_time_days(uuid, date)        FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public._work_time_days(uuid, date)    FROM anon, authenticated;

-- ─── 7. Lecture d'un profil ────────────────────────────────────────
-- Par pseudo (tout le monde) ou par id (propriétaire ou ami seulement : pas
-- d'énumération par id ; sert aux amis qui n'ont pas encore de pseudo).
-- Niveaux : propriétaire → tout ; ami → friends + public ; visiteur →
-- public si l'interrupteur est ON, sinon identité seule (« profil privé »).
-- Profil suspendu, pseudo ou id inconnu : NULL (404 pour tous).
CREATE OR REPLACE FUNCTION public.get_profile(p_username text DEFAULT NULL,
                                              p_user     uuid DEFAULT NULL,
                                              p_today    date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_viewer uuid := auth.uid();
  v_today  date := GREATEST(CURRENT_DATE - 1, LEAST(coalesce(p_today, CURRENT_DATE), CURRENT_DATE + 1));
  t        public.profiles%ROWTYPE;
  v_owner  boolean;
  v_friend boolean;
  v_levels text[];
  v_stats  jsonb;
  v_shown  jsonb := '{}'::jsonb;
BEGIN
  IF p_username IS NOT NULL THEN
    SELECT * INTO t FROM public.profiles p WHERE p.username = lower(btrim(p_username));
  ELSIF p_user IS NOT NULL AND v_viewer IS NOT NULL THEN
    IF p_user = v_viewer OR EXISTS (SELECT 1 FROM public.friends f
                                     WHERE f.user_id = v_viewer AND f.friend_user_id = p_user) THEN
      SELECT * INTO t FROM public.profiles p WHERE p.id = p_user;
    END IF;
  END IF;

  IF t.id IS NULL OR EXISTS (SELECT 1 FROM public.profile_moderation m WHERE m.user_id = t.id) THEN
    RETURN NULL;
  END IF;

  v_owner  := v_viewer IS NOT NULL AND t.id = v_viewer;
  v_friend := v_viewer IS NOT NULL AND NOT v_owner AND EXISTS (
                SELECT 1 FROM public.friends f
                 WHERE f.user_id = v_viewer AND f.friend_user_id = t.id);
  v_levels := CASE
                WHEN v_owner  THEN ARRAY['private', 'friends', 'public']
                WHEN v_friend THEN ARRAY['friends', 'public']
                WHEN t.public_profile THEN ARRAY['public']
                ELSE ARRAY[]::text[]
              END;

  -- Chaque stat a son propre niveau (maquette 390) : on ne garde que les visibles.
  IF cardinality(v_levels) > 0 THEN
    v_stats := public._weekly_stats(t.id, now());
    IF t.stats_tasks_visibility = ANY (v_levels) THEN
      v_shown := v_shown || jsonb_build_object('tasks_done', v_stats->'tasks_done');
    END IF;
    IF t.stats_habits_visibility = ANY (v_levels) THEN
      v_shown := v_shown || jsonb_build_object('habits_done', v_stats->'habits_done',
                                               'habits_planned', v_stats->'habits_planned');
    END IF;
    IF t.stats_kr_visibility = ANY (v_levels) THEN
      v_shown := v_shown || jsonb_build_object('kr_advanced', v_stats->'kr_advanced');
    END IF;
    IF t.stats_agenda_visibility = ANY (v_levels) THEN
      v_shown := v_shown || jsonb_build_object('agenda_minutes', v_stats->'agenda_minutes');
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'id',             CASE WHEN v_owner OR v_friend THEN t.id END,
    'username',       t.username,
    -- Hors propriétaire : jamais un nom posé depuis le début de l'e-mail
    -- (`display_name_auto`), il le révélerait à qui énumère les pseudos `user_NNNNN`.
    'display_name',   coalesce(CASE WHEN v_owner OR NOT t.display_name_auto THEN t.display_name END,
                               t.username),
    'avatar_url',     t.avatar_url,
    'is_owner',       v_owner,
    'is_friend',      v_friend,
    'public_profile', t.public_profile,
    'indexable',      t.public_profile,
    'private',        cardinality(v_levels) = 0,
    'preferences',    CASE WHEN v_owner THEN jsonb_build_object(
                        'default_visibility_habits', t.default_visibility_habits,
                        'default_visibility_okrs',   t.default_visibility_okrs,
                        'stats_tasks_visibility',    t.stats_tasks_visibility,
                        'stats_habits_visibility',   t.stats_habits_visibility,
                        'stats_kr_visibility',       t.stats_kr_visibility,
                        'stats_agenda_visibility',   t.stats_agenda_visibility,
                        'worktime_visibility',       t.worktime_visibility) END,
    'habits',         CASE WHEN cardinality(v_levels) > 0
                           THEN public._profile_habits(t.id, v_levels, v_today) ELSE '[]'::jsonb END,
    'okrs',           CASE WHEN cardinality(v_levels) > 0
                           THEN public._profile_okrs(t.id, v_levels) ELSE '[]'::jsonb END,
    'tasks',          CASE WHEN cardinality(v_levels) > 0
                           THEN public._profile_tasks(t.id, v_levels) ELSE '[]'::jsonb END,
    'weekly_stats',   CASE WHEN v_shown <> '{}'::jsonb THEN v_shown END,
    -- Élément principal du profil (maquette 408) : son propre niveau.
    'work_time',      CASE WHEN t.worktime_visibility = ANY (v_levels)
                           THEN public._work_time_days(t.id, v_today) END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_profile(text, uuid, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_profile(text, uuid, date) TO anon, authenticated;

-- ─── 8. Demande d'ami par pseudo ───────────────────────────────────
-- L'expéditeur lit ses demandes (policy SELECT) : `email` porte donc
-- `@<pseudo>`, jamais l'adresse du destinataire. `receiver_id` est posé ici,
-- le trigger `set_friend_request_receiver_id` ne cherche donc rien.
CREATE OR REPLACE FUNCTION public.send_friend_request_by_username(p_username text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_target public.profiles%ROWTYPE;
  v_id     uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_target FROM public.profiles p
   WHERE p.username = lower(btrim(p_username))
     AND NOT EXISTS (SELECT 1 FROM public.profile_moderation m WHERE m.user_id = p.id);
  IF v_target.id IS NULL OR v_target.id = v_uid THEN
    RAISE EXCEPTION 'friend_user_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.friends f WHERE f.user_id = v_uid AND f.friend_user_id = v_target.id) THEN
    RAISE EXCEPTION 'already_friends' USING ERRCODE = 'P0001';
  END IF;
  SELECT r.id INTO v_id FROM public.friend_requests r
   WHERE r.status = 'pending'
     AND ((r.sender_id = v_uid AND r.receiver_id = v_target.id)
       OR (r.sender_id = v_target.id AND r.receiver_id = v_uid))
   LIMIT 1;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  IF NOT public.consume_rate_limit('friend_request:' || v_uid::text, 20, interval '1 day') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.friend_requests (email, sender_id, receiver_id)
  VALUES ('@' || v_target.username, v_uid, v_target.id)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.send_friend_request_by_username(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.send_friend_request_by_username(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.send_friend_request_by_username(text) TO authenticated;

-- ─── 9. Signalement (compte connecté) et alerte Discord ────────────
CREATE OR REPLACE FUNCTION public.report_profile(p_username text, p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid    uuid := auth.uid();
  v_target uuid;
  v_name   text;
  v_hook   text;
  v_row    uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = 'P0001';
  END IF;
  IF p_reason IS NULL OR p_reason NOT IN ('offensive', 'impersonation', 'spam', 'other') THEN
    RAISE EXCEPTION 'invalid_input' USING ERRCODE = 'P0001';
  END IF;
  SELECT p.id, p.username INTO v_target, v_name FROM public.profiles p
   WHERE p.username = lower(btrim(p_username));
  IF v_target IS NULL OR v_target = v_uid THEN
    RAISE EXCEPTION 'friend_user_not_found' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.consume_rate_limit('profile_report:' || v_uid::text, 5, interval '1 day') THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.profile_reports (reporter_id, target_id, reason)
  VALUES (v_uid, v_target, p_reason)
  ON CONFLICT (reporter_id, target_id) WHERE handled_at IS NULL DO NOTHING
  RETURNING id INTO v_row;

  -- Alerte seulement pour un signalement nouveau. Sans secret Vault, le
  -- signalement reste enregistré : la console admin fait foi, Discord prévient.
  IF v_row IS NOT NULL THEN
    SELECT d.decrypted_secret INTO v_hook
      FROM vault.decrypted_secrets d WHERE d.name = 'cosmo_ops_webhook';
    IF coalesce(v_hook, '') <> '' THEN
      PERFORM net.http_post(
        url := v_hook,
        body := jsonb_build_object('content',
                  format(E'🚩 [cosmo/profil] Signalement de @%s (motif : %s). Console admin, section Signalements.',
                         v_name, p_reason)),
        headers := jsonb_build_object('Content-Type', 'application/json', 'User-Agent', 'cosmo-profil'),
        timeout_milliseconds := 10000
      );
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.report_profile(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.report_profile(text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.report_profile(text, text) TO authenticated;

-- ─── 10. Console admin : signalements et suspension ────────────────
CREATE OR REPLACE FUNCTION public.get_admin_profile_reports()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = 'P0001';
  END IF;
  RETURN coalesce((
    SELECT jsonb_agg(jsonb_build_object(
             'target_id',    r.target_id,
             'username',     p.username,
             'display_name', p.display_name,
             'open_reports', r.n_open,
             'reasons',      r.reasons,
             'last_at',      r.last_at,
             'suspended',    EXISTS (SELECT 1 FROM public.profile_moderation m WHERE m.user_id = r.target_id)
           ) ORDER BY r.last_at DESC)
      FROM (
        SELECT target_id,
               COUNT(*) FILTER (WHERE handled_at IS NULL) AS n_open,
               jsonb_agg(DISTINCT reason) AS reasons,
               MAX(created_at) AS last_at
          FROM public.profile_reports
         GROUP BY target_id
      ) r
      LEFT JOIN public.profiles p ON p.id = r.target_id
  ), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_profile_suspension(p_user uuid, p_suspend boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'admin_required' USING ERRCODE = 'P0001';
  END IF;
  IF p_suspend THEN
    INSERT INTO public.profile_moderation (user_id, suspended_by)
    VALUES (p_user, auth.uid())
    ON CONFLICT (user_id) DO NOTHING;
  ELSE
    DELETE FROM public.profile_moderation WHERE user_id = p_user;
  END IF;
  UPDATE public.profile_reports SET handled_at = now()
   WHERE target_id = p_user AND handled_at IS NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_profile_reports() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_profile_suspension(uuid, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_admin_profile_reports() FROM anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_profile_suspension(uuid, boolean) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_admin_profile_reports() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_suspension(uuid, boolean) TO authenticated;

-- ─── 11. Péremption des signalements traités (art. 5.1.e) ─────────
-- Décision d'Axel (lot 7) : un signalement traité (Masquer ou Rétablir pose
-- `handled_at`) se garde 1 an, assez pour repérer un récidiviste, puis
-- disparaît. Un signalement ouvert reste (action en cours) ; tous tombent
-- avec le compte de l'auteur ou de la cible (`ON DELETE CASCADE`).
-- SECURITY DEFINER : tourne sous pg_cron, sans utilisateur ; le périmètre ne
-- tient qu'au WHERE. Renvoie le nombre de lignes, visible dans
-- `cron.job_run_details`. Réversible : `cron.unschedule('cosmo-prune-profile-reports')`.
CREATE OR REPLACE FUNCTION public.prune_handled_profile_reports()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.profile_reports
   WHERE handled_at IS NOT NULL
     AND handled_at < now() - INTERVAL '1 year';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$fn$;

-- Aucun client ne l'appelle ; `authenticated` nommé (REVOKE PUBLIC ne le retire pas).
REVOKE ALL ON FUNCTION public.prune_handled_profile_reports() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 03:52 UTC : creux d'usage, entre les purges de 03:50 et 03:55.
SELECT cron.unschedule('cosmo-prune-profile-reports')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cosmo-prune-profile-reports');

SELECT cron.schedule(
  'cosmo-prune-profile-reports',
  '52 3 * * *',
  $cron$SELECT public.prune_handled_profile_reports();$cron$
);
$mig$;

  -- ── Fixtures (rôle propriétaire) ──────────────────────────────────
  INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
    (U, 'u269@proof.invalid', '{"name":"Élodie Martin"}'),
    (V, 'v269@proof.invalid', '{"name":"Victor"}'),
    (W, 'w269@proof.invalid', '{"name":"Élodie Martin"}'),
    (X, 'x269@proof.invalid', '{}');
  -- Le profil naît du trigger d'auth en production ; sinon on le crée.
  INSERT INTO public.profiles (id, email, display_name) VALUES
    (U, 'u269@proof.invalid', 'Élodie Martin'),
    (V, 'v269@proof.invalid', 'Victor'),
    (W, 'w269@proof.invalid', 'Élodie Martin'),
    (X, 'x269@proof.invalid', NULL)
  ON CONFLICT (id) DO NOTHING;

  -- 01-03 : pseudo dérivé du nom
  SELECT username INTO s FROM public.profiles WHERE id = U;
  IF s = 'elodie_martin' THEN r := r || 'ok 01 pseudo derive du nom (elodie_martin)'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 01 pseudo de U : %s', s); END IF;
  SELECT username INTO s FROM public.profiles WHERE id = W;
  IF s = 'elodie_martin2' THEN r := r || 'ok 02 doublon suffixe (elodie_martin2)'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 02 pseudo de W : %s', s); END IF;
  SELECT username INTO s FROM public.profiles WHERE id = X;
  IF s ~ '^user_[0-9]{5}$' THEN r := r || 'ok 03 sans nom : user_NNNNN'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 03 pseudo de X : %s', s); END IF;

  -- Amitié U <-> V, habitudes de U (une par niveau), tâche et événement
  INSERT INTO public.friends (user_id, name, email, friend_user_id) VALUES
    (U, 'Victor', 'v269@proof.invalid', V),
    (V, 'Élodie Martin', 'u269@proof.invalid', U);
  UPDATE public.profiles SET default_visibility_habits = 'friends' WHERE id = U;
  INSERT INTO public.habits (user_id, name) VALUES (U, 'H amis') RETURNING id INTO hfri;
  UPDATE public.profiles SET default_visibility_habits = 'private' WHERE id = U;
  INSERT INTO public.habits (user_id, name) VALUES (U, 'H public') RETURNING id INTO hpub;
  INSERT INTO public.habits (user_id, name) VALUES (U, 'H prive') RETURNING id INTO hpri;
  UPDATE public.habits SET visibility = 'public', created_at = now() - interval '30 days' WHERE id = hpub;
  INSERT INTO public.habit_completions (habit_id, user_id, day) VALUES
    (hpub, U, CURRENT_DATE - 2), (hpub, U, CURRENT_DATE - 1), (hpub, U, CURRENT_DATE),
    (hpub, U, CURRENT_DATE - 5);
  INSERT INTO public.tasks (user_id, name, completed, completed_at, estimated_time)
    VALUES (U, 'T faite', true, now() - interval '1 day', 45),
           (W, 'T de W', true, now() - interval '1 day', 99);
  INSERT INTO public.events (user_id, title, start_time, end_time, recurrence)
    VALUES (U, 'E quotidien', now() - interval '10 days', now() - interval '10 days' + interval '30 minutes', 'daily');

  -- Catégories : parente Public, fille sans réglage (hérite). OKR et tâches rangés.
  INSERT INTO public.categories (user_id, name, visibility) VALUES (U, 'Sport', 'public') RETURNING id INTO cpar;
  INSERT INTO public.categories (user_id, name, parent_id) VALUES (U, 'Course', cpar) RETURNING id INTO cchi;
  INSERT INTO public.okrs (user_id, title, category, start_date, end_date)
    VALUES (U, 'O categorie', cchi, CURRENT_DATE, CURRENT_DATE + 30) RETURNING id INTO okc;
  INSERT INTO public.okrs (user_id, title, category, start_date, end_date)
    VALUES (U, 'O prive force', cpar, CURRENT_DATE, CURRENT_DATE + 30) RETURNING id INTO okp;
  UPDATE public.okrs SET visibility = 'private' WHERE id = okp;
  INSERT INTO public.okrs (user_id, title, start_date, end_date)
    VALUES (U, 'O sans categorie', CURRENT_DATE, CURRENT_DATE + 30) RETURNING id INTO okn;
  INSERT INTO public.tasks (user_id, name, category, completed, completed_at)
    VALUES (U, 'T course', cchi, true, now() - interval '1 day') RETURNING id INTO tchi;
  INSERT INTO public.tasks (user_id, name, category, completed, completed_at)
    VALUES (U, 'T amis', cpar, true, now() - interval '2 days') RETURNING id INTO tfri;
  UPDATE public.tasks SET visibility = 'friends' WHERE id = tfri;
  INSERT INTO public.tasks (user_id, name, category, completed, completed_at)
    VALUES (U, 'T ancienne', cpar, true, now() - interval '9 days');
  INSERT INTO public.shared_tasks (task_id, friend_id, role, accepted_at, shared_by)
    VALUES (tchi, V, 'editor', now(), U);

  -- 26 : visibilité initiale d'un OKR (catégorie = la suivre ; sans = préférence)
  IF (SELECT visibility FROM public.okrs WHERE id = okc) IS NULL
     AND (SELECT visibility FROM public.okrs WHERE id = okn) = 'private' THEN
    r := r || 'ok 26 OKR range suit sa categorie, OKR sans categorie = preference'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 26 visibilite initiale des OKR'::text; END IF;

  -- 04 : visibilité initiale = préférence
  SELECT visibility INTO s FROM public.habits WHERE id = hfri;
  IF s = 'friends' THEN r := r || 'ok 04 visibilite initiale = preference (friends)'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 04 visibilite initiale : %s', s); END IF;

  -- 05 : stats 7 jours (calcul interne, rôle propriétaire)
  j := public._weekly_stats(U, now());
  IF (j->>'tasks_done')::int = 3 AND (j->>'agenda_minutes')::int = 240 AND (j->>'habits_done')::int = 4
     AND (j->>'habits_planned')::int = 9 THEN
    r := r || 'ok 05 stats 7 jours (3 taches, 240 min, 4 coches sur 9 jours prevus)'::text;
  ELSE ko := ko + 1; r := r || format('ECHEC 05 stats : %s', j); END IF;

  -- Compte sans nom : la création de profil (ou la synchro OAuth) y met le début de l'e-mail.
  UPDATE public.profiles SET display_name = 'x269' WHERE id = X;
  SELECT username INTO sx FROM public.profiles WHERE id = X;
  SELECT display_name_auto INTO b FROM public.profiles WHERE id = X;
  IF b THEN r := r || 'ok 06a nom egal au debut de l e-mail : marque automatique'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 06a display_name_auto non pose'::text; END IF;
  -- L'adresse change ensuite : le nom reste masqué (marqué à l'écriture).
  UPDATE public.profiles SET email = 'autre269@proof.invalid' WHERE id = X;

  -- ── anon, interrupteur OFF ────────────────────────────────────────
  EXECUTE 'SET LOCAL ROLE anon';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin');
    IF (j->>'private')::boolean AND jsonb_array_length(j->'habits') = 0 AND j->>'id' IS NULL
       AND (j->>'indexable')::boolean IS FALSE AND j->>'display_name' = 'Élodie Martin' THEN
      r := r || 'ok 06 anon, OFF : identite seule, noindex'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 06 anon OFF : %s', j); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 06 (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    j := public.get_profile(sx);
    IF j->>'display_name' = sx THEN
      r := r || 'ok 06b anon : le debut de l e-mail n est jamais rendu comme nom, meme apres changement d adresse'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 06b fuite du nom par l e-mail : %s', j->>'display_name'); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 06b (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    SELECT count(*) INTO n FROM public.profile_reports;
    ko := ko + 1; r := r || 'ECHEC 07 anon lit profile_reports'::text;
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'ok 07 anon ne lit pas profile_reports (42501)'::text;
  END;
  BEGIN
    PERFORM public.report_profile('elodie_martin', 'spam');
    ko := ko + 1; r := r || 'ECHEC 08 anon signale'::text;
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'ok 08 anon ne signale pas (42501)'::text;
  END;

  -- ── anon, interrupteur ON ─────────────────────────────────────────
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET display_name = 'Xavier' WHERE id = X;
  SELECT display_name_auto INTO b FROM public.profiles WHERE id = X;
  IF NOT b THEN r := r || 'ok 06c nom choisi : plus marque automatique'::text;
  ELSE ko := ko + 1; r := r || 'ECHEC 06c display_name_auto reste vrai apres un nom choisi'::text; END IF;
  UPDATE public.profiles SET public_profile = true WHERE id = U;
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    j := public.get_profile('ELODIE_MARTIN');
    SELECT string_agg(e->>'name', ',' ORDER BY e->>'name') INTO s FROM jsonb_array_elements(j->'habits') e;
    IF s = 'H public' AND (j->>'indexable')::boolean AND j->'weekly_stats' = 'null'::jsonb THEN
      r := r || 'ok 09 anon, ON : habitude publique seule, indexable, stats privees absentes'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 09 anon ON : %s / %s', s, j); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 09 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- 25 : une stat rendue publique apparaît seule
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET stats_tasks_visibility = 'public' WHERE id = U;
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    j := public.get_profile('elodie_martin');
    IF (j->'weekly_stats'->>'tasks_done')::int = 3 AND NOT (j->'weekly_stats' ? 'agenda_minutes')
       AND NOT (j->'weekly_stats' ? 'habits_done') THEN
      r := r || 'ok 25 stat publique seule (taches), les autres masquees'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 25 stats par section : %s', j->'weekly_stats'); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 25 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- 27-28 : catégories (anon, interrupteur ON)
  BEGIN
    j := public.get_profile('elodie_martin');
    SELECT string_agg(e->>'title', ',' ORDER BY e->>'title') INTO s FROM jsonb_array_elements(j->'okrs') e;
    IF s = 'O categorie' THEN r := r || 'ok 27 OKR de sous-categorie publique visible, OKR force prive masque'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 27 OKR visibles : %s', s); END IF;
    SELECT string_agg(e->>'name', ',' ORDER BY e->>'name') INTO s FROM jsonb_array_elements(j->'tasks') e;
    IF s = 'T course' THEN r := r || 'ok 28 tache faite de sous-categorie publique seule (ni sans categorie, ni amis, ni > 7 j)'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 28 taches visibles : %s', s); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 27-28 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- 31-33 : grille du temps travaillé (26 semaines), son propre niveau.
  -- U : tâches 45 + 3 x 30, habitude 4 x 15, événement quotidien 11 x 30 = 525 min ;
  -- la tâche de W (99) ne compte pas ; tout compte, privé compris.
  BEGIN
    j := public.get_profile('elodie_martin');
    IF j->'work_time' = 'null'::jsonb THEN r := r || 'ok 31 grille privee : absente pour anon'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 31 grille privee vue : %s', j->'work_time'); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 31 (%s %s)', SQLSTATE, SQLERRM);
  END;
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET worktime_visibility = 'friends' WHERE id = U;
  EXECUTE 'SET LOCAL ROLE anon';
  BEGIN
    j := public.get_profile('elodie_martin');
    EXECUTE 'SET LOCAL ROLE authenticated';
    PERFORM set_config('request.jwt.claim.sub', V::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
    IF j->'work_time' = 'null'::jsonb
       AND (public.get_profile('elodie_martin')->'work_time'->>'total_minutes')::int = 525 THEN
      r := r || 'ok 32 grille Amis : vue par l ami (525 min), pas par anon'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 32 grille amis : anon %s / ami %s', j->'work_time',
                                        public.get_profile('elodie_martin')->'work_time'); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 32 (%s %s)', SQLSTATE, SQLERRM);
  END;
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET worktime_visibility = 'public' WHERE id = U;
  EXECUTE 'SET LOCAL ROLE anon';
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin')->'work_time';
    IF (j->>'total_minutes')::int = 525
       AND (j->'days'->>to_char(CURRENT_DATE - 10, 'YYYY-MM-DD'))::int = 30
       AND (j->'days'->>to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'))::int = 30 + 15 + 45 + 30 THEN
      r := r || 'ok 33 grille publique : 525 min, chaque occurrence comptee, total par jour'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 33 grille publique : %s', j); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 33 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- ── V, ami ────────────────────────────────────────────────────────
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin');
    SELECT string_agg(e->>'name', ',' ORDER BY e->>'name') INTO s FROM jsonb_array_elements(j->'habits') e;
    IF s = 'H amis,H public' AND (j->>'is_friend')::boolean AND (j->>'id')::uuid = U THEN
      r := r || 'ok 10 ami : amis + public, pas le prive'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 10 ami : %s', s); END IF;
    SELECT string_agg(e->>'name', ',' ORDER BY e->>'name') INTO s FROM jsonb_array_elements(j->'tasks') e;
    IF s = 'T amis,T course' THEN r := r || 'ok 29 ami : tache reglee Amis visible'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 29 taches vues par l ami : %s', s); END IF;
    j := public.get_profile(p_user := U);
    IF j IS NOT NULL THEN r := r || 'ok 11 ami : lecture par id'::text;
    ELSE ko := ko + 1; r := r || 'ECHEC 11 ami : lecture par id refusee'::text; END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 10-11 (%s %s)', SQLSTATE, SQLERRM);
  END;

  BEGIN
    UPDATE public.tasks SET visibility = 'public' WHERE id = tchi;
    ko := ko + 1; r := r || 'ECHEC 30 un editeur change la visibilite'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'visibility_owner_only' THEN r := r || 'ok 30 editeur : visibilite reservee au proprietaire'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 30 (%s %s)', SQLSTATE, SQLERRM); END IF;
  END;

  -- ── W, inconnu ────────────────────────────────────────────────────
  PERFORM set_config('request.jwt.claim.sub', W::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', W, 'role', 'authenticated')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin');
    SELECT string_agg(e->>'name', ',') INTO s FROM jsonb_array_elements(j->'habits') e;
    IF s = 'H public' AND j->>'id' IS NULL AND NOT (j->>'is_friend')::boolean THEN
      r := r || 'ok 12 inconnu : public seul, sans id'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 12 inconnu : %s', j); END IF;
    j := public.get_profile(p_user := U);
    IF j IS NULL THEN r := r || 'ok 13 inconnu : lecture par id refusee'::text;
    ELSE ko := ko + 1; r := r || 'ECHEC 13 inconnu lit par id'::text; END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 12-13 (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    PERFORM public.send_friend_request_by_username('elodie_martin');
    SELECT email INTO s FROM public.friend_requests WHERE sender_id = W AND receiver_id = U AND status = 'pending';
    IF s = '@elodie_martin' THEN r := r || 'ok 14 demande par pseudo, sans e-mail'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 14 demande : %s', s); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 14 (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    PERFORM public.report_profile('elodie_martin', 'spam');
    PERFORM public.report_profile('elodie_martin', 'offensive');
    r := r || 'ok 15 signalement accepte (doublon ignore)'::text;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 15 (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    PERFORM public.get_admin_profile_reports();
    ko := ko + 1; r := r || 'ECHEC 16 non-admin lit les signalements'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'admin_required' THEN r := r || 'ok 16 non-admin refuse (admin_required)'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 16 (%s %s)', SQLSTATE, SQLERRM); END IF;
  END;
  BEGIN
    PERFORM public._weekly_stats(U, now());
    ko := ko + 1; r := r || 'ECHEC 17 authenticated execute _weekly_stats'::text;
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'ok 17 fonctions internes fermees (42501)'::text;
  END;
  BEGIN
    PERFORM public._work_time_days(U, CURRENT_DATE);
    ko := ko + 1; r := r || 'ECHEC 34 authenticated execute _work_time_days'::text;
  EXCEPTION WHEN insufficient_privilege THEN r := r || 'ok 34 grille : calcul interne ferme (42501)'::text;
  END;

  -- ── U, propriétaire ───────────────────────────────────────────────
  PERFORM set_config('request.jwt.claim.sub', U::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', U, 'role', 'authenticated')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin');
    IF jsonb_array_length(j->'habits') = 3 AND (j->>'is_owner')::boolean AND j->'preferences' IS NOT NULL
       AND (j->'weekly_stats'->>'tasks_done')::int = 3 THEN
      r := r || 'ok 18 proprietaire : tout, preferences et stats'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 18 proprietaire : %s', j); END IF;
    -- Séries : même résultat que get_my_habits
    SELECT count(*) INTO n
      FROM public.get_my_habits(400, CURRENT_DATE) g
      JOIN jsonb_array_elements(j->'habits') e ON (e->>'id')::uuid = g.id
     WHERE g.streak_current = (e->>'streak_current')::int AND g.streak_best = (e->>'streak_best')::int;
    IF n = 3 THEN r := r || 'ok 19 series = get_my_habits (3 habitudes)'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 19 series concordantes : %s sur 3', n); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 18-19 (%s %s)', SQLSTATE, SQLERRM);
  END;
  BEGIN
    UPDATE public.profiles SET username = 'admin' WHERE id = U;
    ko := ko + 1; r := r || 'ECHEC 20 pseudo reserve accepte'::text;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'username_reserved' THEN r := r || 'ok 20 pseudo reserve refuse'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 20 (%s %s)', SQLSTATE, SQLERRM); END IF;
  END;
  BEGIN
    UPDATE public.profiles SET username = 'Ab' WHERE id = U;
    ko := ko + 1; r := r || 'ECHEC 21 pseudo invalide accepte'::text;
  EXCEPTION WHEN check_violation THEN r := r || 'ok 21 format invalide refuse (23514)'::text;
  END;

  -- ── Compte existant sans pseudo : proposition ─────────────────────
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET username = NULL WHERE id = U;
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
    s := public.suggest_my_username();
    IF s = 'elodie_martin' THEN r := r || 'ok 23 proposition pour un compte existant'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 23 proposition : %s', s); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 23 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- ── Suspension : 404 pour tous ────────────────────────────────────
  EXECUTE 'RESET ROLE';
  UPDATE public.profiles SET username = 'elodie_martin' WHERE id = U;
  INSERT INTO public.profile_moderation (user_id) VALUES (U);
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claim.sub', V::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  BEGIN
    j := public.get_profile('elodie_martin');
    IF j IS NULL THEN r := r || 'ok 24 profil suspendu : NULL meme pour un ami'::text;
    ELSE ko := ko + 1; r := r || 'ECHEC 24 profil suspendu lisible'::text; END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 24 (%s %s)', SQLSTATE, SQLERRM);
  END;

  -- ── Péremption des signalements traités (1 an) ───────────────────
  EXECUTE 'RESET ROLE';
  DELETE FROM public.profile_moderation WHERE user_id = U;
  DELETE FROM public.profile_reports;
  INSERT INTO public.profile_reports (reporter_id, target_id, reason, created_at, handled_at) VALUES
    (V, U, 'spam',  now() - INTERVAL '400 days', now() - INTERVAL '370 days'),
    (W, U, 'spam',  now() - INTERVAL '40 days',  now() - INTERVAL '30 days'),
    (X, U, 'other', now() - INTERVAL '500 days', NULL);
  BEGIN
    n := public.prune_handled_profile_reports();
    IF n = 1 AND (SELECT count(*) FROM public.profile_reports) = 2
       AND NOT EXISTS (SELECT 1 FROM public.profile_reports WHERE reporter_id = V) THEN
      r := r || 'ok 25 purge : traite depuis plus d''un an seulement'::text;
    ELSE ko := ko + 1; r := r || format('ECHEC 25 purge : %s supprime(s)', n); END IF;
  EXCEPTION WHEN OTHERS THEN ko := ko + 1; r := r || format('ECHEC 25 (%s %s)', SQLSTATE, SQLERRM);
  END;
  IF has_function_privilege('authenticated', 'public.prune_handled_profile_reports()', 'EXECUTE') THEN
    ko := ko + 1; r := r || 'ECHEC 26 purge executable par authenticated'::text;
  ELSE r := r || 'ok 26 purge fermee aux clients'::text; END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION '%', format('PREUVE-ANNULEE %s ECHEC | %s', ko, array_to_string(r, ' | '));
END
$proof$;
