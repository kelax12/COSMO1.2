// ═══════════════════════════════════════════════════════════════════
// Preuves des mig. 242, 243, 244, 248 à 251, 253, 254, 256 et 259, rejouées sur la base fraîche du job
// `rls-integration`.
//
// Une preuve de `supabase/proofs/` est un bloc `DO` qui se termine TOUJOURS
// par `RAISE EXCEPTION 'PREUVE-ANNULEE <n> ECHEC | …'` (forme de
// `208-210.proof.sql`). Elle embarque le texte de sa migration
// (`EXECUTE $mig$ … $mig$`) pour se jouer en production AVANT application.
// Jusqu'ici, une preuve ne tournait qu'une fois, à la main. Ce fichier la
// fait tourner à chaque commit, et vérifie deux choses qu'un geste manuel ne
// vérifie pas :
//   · le texte embarqué EST celui du fichier de migration (sinon la preuve
//     prouverait une autre migration que celle qu'on applique) ;
//   · le verdict est « 0 ECHEC », et l'annulation a bien tout emporté.
//
// La base a déjà toutes les migrations : la preuve les rejoue (elles sont
// idempotentes), puis juge l'état. Rôle : `postgres`, celui qui applique.
// ═══════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, afterAll } from 'vitest';
import { connecter } from './catalogue';

// `dossier` : `supabase/migration-differee` pour une migration écrite mais pas
// encore rejouée (aucune à ce jour).
// `depassee` : une migration suivante change le TYPE DE RETOUR d'une fonction
// qu'elle crée (la rejouer par-dessus lève « cannot change return type »), ou
// fond sa policy dans une policy commune (la rejouer en recréerait une seconde
// pour la même action). Son texte reste vérifié, son exécution non : jouée en
// production avant application (0 ECHEC), et la suivante reprend ses
// garanties dans SA preuve.
const PREUVES: { preuve: string; migration: string; dossier?: string; depassee?: string }[] = [
  { preuve: '242.proof.sql', migration: '242_ferme_par_defaut_anon.sql' },
  { preuve: '243.proof.sql', migration: '243_regle_unique_projet_equipe.sql' },
  { preuve: '244.proof.sql', migration: '244_select_permissive_unique.sql',
    depassee: 'mig. 298 : la lecture de `events` est resserrée ; la preuve 298 rejoue cette lecture.' },
  // DAT-02 (V13.3, V13.4) : séries, totaux et temps investi inchangés par le
  // passage de `habits.completions` à `habit_completions`.
  { preuve: '248.proof.sql', migration: '248_habit_completions.sql',
    depassee: 'mig. 254 : get_my_habits et toggle_habit_completion_v2 rendent deux colonnes de plus ; '
      + 'la preuve 254 compare chaque habitude sans jours prévus au calcul de la 248, avant et après.' },
  // Échéance et priorité facultatives (PAR-01, PAR-02), décision du 2026-11-09.
  { preuve: '249.proof.sql', depassee: 'mig. 253 : tasks.deadline est retirée ; verte sur base rejouée jusqu’à ce retrait', migration: '249_taches_echeance_priorite_facultatives.sql' },
  // `friend_requests` à la forme de la production (divergence FRIENDS-USER-ID).
  { preuve: '250.proof.sql', migration: '250_friend_requests_forme_prod.sql' },
  { preuve: '251.proof.sql', depassee: 'mig. 253 : tasks.deadline est retirée ; verte sur base rejouée jusqu’à ce retrait', migration: '251_taches_due_date.sql' },
  { preuve: '253.proof.sql', depassee: 'elle-même : la base rejouée n’a plus tasks.deadline ; jouée en préproduction éphémère (0 ECHEC) avant application', migration: '253_taches_retrait_deadline.sql' },
  // Jours prévus des habitudes : séries sur les seuls jours prévus, rien ne bouge sans réglage.
  { preuve: '254.proof.sql', depassee: 'mig. 256 : habits.completions est retirée ; verte sur base rejouée jusqu’à ce retrait', migration: '254_habit_scheduled_days.sql' },
  // DAT-02, phase « contract » : retrait de `habits.completions`, après bascule du front et du CLI.
  { preuve: '256.proof.sql', depassee: 'elle-même : la base rejouée n’a plus habits.completions ; jouée en préproduction éphémère (0 ECHEC) avant application', migration: '256_habits_retrait_completions_json.sql' },
  // TST-06 : le dépôt rejoué et la production convergent (NOT NULL, horodatages, index).
  { preuve: '259.proof.sql', depassee: 'mig. 256 : habits.completions et la v1 du toggle sont retirées ; verte sur base rejouée jusqu’à ce retrait', migration: '259_depot_egal_prod.sql' },
  // `org_settings.locale` admet le croate (`hr`).
  { preuve: '263.proof.sql', migration: '263_org_settings_locale_hr.sql' },
  { preuve: '264.proof.sql', migration: '264_avatars_sans_listage.sql',
    depassee: 'mig. 269 : avatars_owner_read est fondue dans storage_owner_read ; '
      + 'la preuve 269 rejoue les quatre vérifications avatars de la 264.' },
  // Tâche créée par une habitude les jours prévus : réservation du jour, RLS propriétaire.
  { preuve: '265.proof.sql', migration: '265_habit_auto_tasks.sql' },
  // Usage par fonctionnalité (PRD-01) : agrégats admin, seuil de 3, gardes aal2.
  { preuve: '266.proof.sql', migration: '266_admin_usage_by_feature.sql' },
  // Image du partage hebdo relue par son seul propriétaire (upsert, remove), sans listage.
  { preuve: '269.proof.sql', migration: '269_partage_hebdo_lecture_image.sql' },
  // Profil social (pseudo, visibilité, profil @pseudo, signalement, activité) : rangée, pas encore appliquée.
  { preuve: '270.proof.sql', migration: '270_profil_social.sql' },
  // Agenda personnel d'un membre : « Occupé » pour l'entreprise, jamais le contenu.
  { preuve: '298.proof.sql', migration: '298_agenda_personnel_occupe.sql' },
  { preuve: '301.proof.sql', migration: '301_agenda_occupe_bornes.sql' },
];

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), 'utf8').replace(/\r\n/g, '\n');
/** Un bloc `DO` ne porte ni BEGIN ni COMMIT : le texte se compare sans eux. */
const sansTransaction = (sql: string) => sql.split('\n').filter((l) => l !== 'BEGIN;' && l !== 'COMMIT;').join('\n').trim();
const db = await connecter();

afterAll(async () => {
  await db.end();
});

describe('supabase/proofs : preuves 242 à 244, 248 à 251, 253, 254, 256, 259, 263 à 266, 269, 270, 298, 301 rejouées sur la base fraîche', () => {
  for (const { preuve, migration, dossier = 'supabase/migration', depassee } of PREUVES) {
    it(`${preuve} embarque le texte exact de ${migration}`, () => {
      const texte = lire(`supabase/proofs/${preuve}`);
      const m = texte.match(/EXECUTE \$mig\$\n([\s\S]*?)\n\$mig\$;/);
      expect(m, `${preuve} : aucun bloc EXECUTE $mig$ … $mig$`).not.toBeNull();
      expect(sansTransaction(m![1]), `${preuve} : le texte embarqué a dérivé de ${migration}`).toBe(
        sansTransaction(lire(`${dossier}/${migration}`)),
      );
    });

    it.skipIf(!!depassee)(`${preuve} : PREUVE-ANNULEE 0 ECHEC${depassee ? ` (non rejouée, dépassée par la ${depassee})` : ''}`, async () => {
      let verdict: string;
      try {
        await db.query(lire(`supabase/proofs/${preuve}`));
        verdict = 'le bloc DO a VALIDÉ au lieu de lever : la preuve ne s’annule pas';
      } catch (e) {
        verdict = (e as Error).message;
      }
      // Une ligne par assertion, lisible dans le journal du job.
      console.log(`PREUVE ${preuve}\n  ${verdict.split(' | ').join('\n  ')}`);
      expect(verdict).toMatch(/^PREUVE-ANNULEE 0 ECHEC \|/);
    }, 60_000);
  }

  it('l’annulation a tout emporté : ni table de preuve, ni compte, ni organisation', async () => {
    const { rows } = await db.query<{ table_242: string | null; comptes: string; orgs: string }>(
      `SELECT to_regclass('public.preuve_242_ferme')::text AS table_242,
              (SELECT count(*)::text FROM auth.users WHERE email LIKE ANY (ARRAY['%24_@proof.invalid', '%25_@proof.invalid'])) AS comptes,
              (SELECT count(*)::text FROM public.organizations WHERE join_code LIKE ANY (ARRAY['PRF243%', 'PRF263%'])) AS orgs`,
    );
    expect(rows[0]).toEqual({ table_242: null, comptes: '0', orgs: '0' });
  });
});
