// ═══════════════════════════════════════════════════════════════════
// C-94 — l'export de portabilité (art. 20) n'est comparé à AUCUN inventaire
// ═══════════════════════════════════════════════════════════════════
//
// 🔴 LE DÉFAUT. Une colonne ajoutée à une table exportée n'entre pas dans
// l'export, et rien ne le signale. Le symptôme est le pire des trois de cette
// famille : l'export marche, le fichier se télécharge, il s'ouvre dans un
// tableur — et il lui manque une colonne que la personne a saisie.
//
// CE QUE CETTE GARDE FAIT : elle DÉRIVE les colonnes de chaque table exportée
// depuis les migrations, et exige que chacune soit, au choix :
//   · EXPORTÉE, en nommant l'en-tête sous lequel elle sort ;
//   · EXCLUE, avec sa raison écrite.
// Une colonne neuve n'a aucune des deux, donc la garde rougit.
//
// ⚠️ LE MOT « EXCLUSION LÉGITIME » EST PRIS AU SÉRIEUX. L'énoncé de C-94 le
// dit : des exclusions légitimes existent. Trois familles ici, et aucune
// n'est « ça n'intéresse personne » :
//   · DONNÉES DE TIERS (`pending_invites`, `collaborator_validations`) —
//     l'article 20 couvre les données de la personne, pas celles des autres.
//     Les exporter livrerait les adresses de ses collègues ;
//   · MÉTADONNÉES TECHNIQUES (`updated_at`, identifiants de série) — pas
//     « fournies par la personne concernée » au sens de l'article ;
//   · ÉTAT D'INTERFACE (`review_dismissed_at`) — une case fermée n'est pas
//     une donnée.
//
// ❌ NE JAMAIS DÉCLARER UNE COLONNE EXCLUE POUR FAIRE PASSER LA CI. La
//    question à se poser est celle de l'article 20 : « la personne
//    l'a-t-elle fournie ? » Si oui, elle s'exporte.
// ═══════════════════════════════════════════════════════════════════

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { estLance } from './ops-alert.mjs';

const RACINE = process.cwd();
const MIGRATIONS = join(RACINE, 'supabase', 'migration');
const EXPORT = join(RACINE, 'src', 'lib', 'csv-export.ts');

/**
 * Les tables exportées, et le sort de CHACUNE de leurs colonnes.
 *
 * `exporte`  : colonne SQL → en-tête de l'export (clé du catalogue `csv`).
 * `exclu`    : colonne SQL → raison écrite.
 */
const EXPORTS = {
  tasks: {
    fonction: 'exportTasksCSV',
    exporte: {
      id: 'id',
      name: 'name',
      description: 'description',
      category: 'category',
      priority: 'priority',
      // Mig. 251 : le jour d'échéance ; seule colonne d'échéance depuis la 253.
      due_date: 'deadline',
      estimated_time: 'durationMin',
      recurrence: 'recurrence',
      subtasks: 'subtasks',
      kr_id: 'linkedKr',
      completed: 'completed',
      completed_at: 'completedAt',
      status: 'status',
      health: 'health',
      bookmarked: 'bookmarked',
      created_at: 'createdAt',
      visibility: 'visibility', archived_at: 'archivedAt',
    },
    exclu: {
      user_id: "Identifiant interne du compte, pas une donnée fournie. Le fichier `profil` porte l'identité.",
      updated_at: 'Métadonnée technique (dernière écriture), pas une donnée fournie par la personne.',
      is_collaborative: "Dérivée : vraie dès qu'il y a un collaborateur, donc redondante avec une information qu'on n'exporte pas.",
      // `collaborators` n'est pas ici : la mig. 028 l'a supprimée.
      pending_invites: 'Adresses e-mail de TIERS invités. Les exporter livrerait les coordonnées de tiers.',
      collaborator_validations: 'Décisions de TIERS sur une tâche partagée.',
      recurrence_parent_id: "Identifiant technique de la série de récurrence. La règle elle-même, elle, est exportée (`recurrence`).",
      recurrence_day: "Dérivée par le serveur (mig. 306) de l'échéance choisie. Cette échéance, celle de la première occurrence, est exportée (`due_date`).",
    },
  },
  // Mig. 132. Déclarée « dette reconnue » dans TABLES_NON_EXPORTEES du
  // 2026-08-30 au 2026-10-22 : l'export rendait les tâches sans le graphe
  // « bloquée par » que la personne avait saisi.
  task_dependencies: {
    fonction: 'exportTaskDependenciesCSV',
    exporte: {
      task_id: 'blockedTask',
      depends_on_id: 'blockingTask',
    },
    exclu: {
      user_id: "Identifiant interne du compte, redérivé par trigger de la tâche bloquée : pas une donnée fournie.",
      created_at: "Métadonnée technique (date de pose du lien). Le lien lui-même est exporté.",
    },
  },
  habits: {
    fonction: 'exportHabitsCSV',
    exporte: {
      id: 'id',
      name: 'name',
      description: 'description',
      frequency: 'frequency',
      estimated_time: 'durationMin',
      color: 'color',
      icon: 'icon',
      created_at: 'createdAt', scheduled_days: 'scheduledDays', schedule_history: 'scheduleHistory', visibility: 'visibility',
    },
    exclu: {
      user_id: 'Identifiant interne du compte.',
      updated_at: 'Métadonnée technique.',
    },
  },
  // Mig. 256 : seule source des jours cochés, en-tête `completedDays` (chaque jour, historique complet).
  habit_completions: { fonction: 'exportHabitsCSV', exporte: { day: 'completedDays' }, exclu: {
    habit_id: "Chaque jour sort sur la ligne de son habitude.", user_id: 'Identifiant interne du compte.',
    created_at: "Métadonnée technique (heure d'écriture de la coche), pas une donnée fournie." } },
  events: {
    fonction: 'exportEventsCSV',
    exporte: {
      id: 'id',
      title: 'title',
      start_time: 'start',
      end_time: 'end',
      color: 'color',
      description: 'description',
      notes: 'notes',
      recurrence: 'recurrence',
      recurrence_days: 'recurrenceDays',
      exceptions: 'removedOccurrences',
      task_id: 'linkedTask',
      is_private: 'private',
    },
    exclu: {
      user_id: 'Identifiant interne du compte.',
      created_at: "Métadonnée technique. L'export d'un agenda porte les créneaux, pas la date de saisie.",
      updated_at: 'Métadonnée technique.',
      created_by: "Auteur en mode entreprise. En compte personnel c'est le compte lui-même ; en équipe, c'est un TIERS.",
      review_dismissed_at: "État d'interface (un encart refermé), pas une donnée fournie.",
    },
  },
  okrs: {
    fonction: 'exportOKRsCSV',
    exporte: {
      id: 'okrId',
      title: 'okrTitle',
      description: 'okrDescription',
      category: 'okrCategory',
      progress: 'okrProgress',
      start_date: 'okrStart',
      end_date: 'okrEnd', visibility: 'okrVisibility',
    },
    exclu: {
      user_id: 'Identifiant interne du compte.',
      created_at: 'Métadonnée technique.',
      updated_at: 'Métadonnée technique.',
      completed: "Dérivée de la progression, qui est exportée (`okrProgress`).",
      key_results: "Colonne JSON héritée. Les résultats clés sont exportés depuis la table `key_results`, une ligne chacun — c'est la forme exploitable en tableur.",
    },
  },
  key_results: {
    fonction: 'exportOKRsCSV',
    exporte: {
      title: 'krTitle',
      current_value: 'krCurrent',
      target_value: 'krTarget',
      unit: 'krUnit',
      completed: 'krCompleted',
      estimated_time: 'krDurationMin',
      weight: 'krWeight',
    },
    exclu: {
      id: "Identifiant technique du résultat clé. Son OKR parent, lui, est exporté (`okrId`), et c'est ce qui rattache la ligne.",
      okr_id: 'Redondant avec `okrId`, déjà dénormalisé sur chaque ligne.',
      user_id: 'Identifiant interne du compte.',
      created_at: 'Métadonnée technique.',
      updated_at: 'Métadonnée technique.',
      completed_at: "Non saisi : posé par le produit à la complétion. Le journal `kr_completions` en porte chaque occurrence, et il est exporté (cf. plus bas).",
    },
  },
  // Déclaré dans TABLES_NON_EXPORTEES (« discutable, à rouvrir ») jusqu'au
  // 2026-10-22 : c'est la seule trace de QUAND chaque résultat clé a été atteint.
  kr_completions: {
    fonction: 'exportKRCompletionsCSV',
    exporte: {
      completed_at: 'completedAt',
      okr_id: 'okrId',
      okr_title: 'okrTitle',
      kr_id: 'krId',
      kr_title: 'krTitle',
    },
    exclu: {
      id: "Identifiant technique d'une ligne de journal : rien ne la référence, seul son contenu fait foi.",
      user_id: 'Identifiant interne du compte.',
      created_at: "Métadonnée technique (écriture de la ligne). L'instant qui compte, `completed_at`, est exporté.",
    },
  },
  // Mig. 219. Déclarée non exportée du 2026-10-15 au 2026-10-22. Le rôle est
  // décidé par l'organisation, mais il CONCERNE la personne : quels droits, de
  // quand à quand. ⚠️ La policy SELECT est `is_org_member(org_id)` : le filtre
  // sur la personne vit dans `getMyAssignments`, pas en base.
  org_member_roles: {
    fonction: 'exportOrgRolesCSV',
    exporte: {
      org_id: 'organization',
      role_id: 'role',
      starts_at: 'startsAt',
      ends_at: 'endsAt',
    },
    exclu: {
      id: "Identifiant technique de l'attribution. Le rôle et l'organisation, eux, sont exportés.",
      user_id: "Identifiant interne du compte : toutes les lignes du fichier sont les siennes.",
      granted_by: "Désigne une AUTRE personne (qui a attribué le rôle) : donnée de tiers.",
      created_at: "Métadonnée technique. La période effective, `starts_at` et `ends_at`, est exportée.",
      expiry_notified_at: "Marque technique du job d'expiration (notification envoyée), pas une donnée fournie.",
    },
  },
  // Mig. 270. Clé `id`, pas `user_id`.
  // Nom, adresse et avatar : lignes `name`, `email`, `avatar` du fichier.
  profiles: { fonction: 'exportProfileCSV',
    exporte: { username: 'username', public_profile: 'publicProfile', default_visibility_habits: 'defaultVisibilityHabits', default_visibility_okrs: 'defaultVisibilityOkrs', stats_tasks_visibility: 'statsTasksVisibility', stats_habits_visibility: 'statsHabitsVisibility', stats_kr_visibility: 'statsKrVisibility', stats_agenda_visibility: 'statsAgendaVisibility', worktime_visibility: 'worktimeVisibility' },
    exclu: { id: 'Exportée hors tableau de colonnes : ligne `identifier`.', email: 'Exportée hors tableau de colonnes : ligne `email`.', display_name: 'Exportée hors tableau de colonnes : ligne `name`.', avatar_url: "Adresse de stockage : le fichier dit la PRÉSENCE d'un avatar.", updated_at: 'Métadonnée technique.', last_seen_at: 'Dernière activité, posée par le système.', account_type: "Monde d'entrée, posé par le parcours d'inscription.", acquisition_source: 'Origine de la visite, mesurée, pas fournie.', acquisition_campaign: 'Origine de la visite, mesurée, pas fournie.', affiliate_id: "Désigne un TIERS, l'affiliateur.", affiliate_slug: "Lien d'un TIERS, l'affiliateur.", affiliated_at: 'Date de rattachement, posée par le système.', display_name_auto: "Marque technique : nom posé d'office." } },
  org_absences: {
    fonction: 'exportOrgAbsencesCSV',
    exporte: { org_id: 'organization', start_day: 'start', end_day: 'end' },
    exclu: {
      id: "Identifiant technique de l'absence.",
      user_id: 'Identifiant interne du compte : toutes les lignes du fichier sont les siennes.',
      cover_requested_at: "Marque d'état : une demande de relais attend un administrateur. Pas un contenu.",
      created_at: 'Métadonnée technique.',
    },
  },
  categories: {
    fonction: 'exportCategoriesCSV',
    exporte: { id: 'id', name: 'name', color: 'color', parent_id: 'parent', visibility: 'visibility' },
    exclu: {
      user_id: 'Identifiant interne du compte.',
      created_at: 'Métadonnée technique.',
      // Invisible pour cette garde jusqu'au 2026-10-09 (ALTER à clauses multiples).
      position: "Rang d'affichage entre catégories sœurs (glisser-déposer, mig. 143) : un réglage d'interface, l'arbre lui-même est exporté (`parent`). ⚠️ Discutable : à rouvrir si l'export doit restituer l'ordre.",
    },
  },
  lists: {
    fonction: 'exportListsCSV',
    exporte: {
      id: 'id',
      name: 'name',
      color: 'color',
      type: 'type',
      smart_rule: 'smartRule',
      task_ids: 'taskCount',
    },
    exclu: {
      user_id: 'Identifiant interne du compte.',
      created_at: 'Métadonnée technique.',
      updated_at: 'Métadonnée technique.',
      // `smart_rule`, `is_default` et `position` (mig. 021) étaient invisibles
      // pour cette garde jusqu'au 2026-10-09 (ALTER à clauses multiples).
      is_default: "Liste ouverte par défaut à l'écran (mig. 021) : un réglage d'interface, pas un contenu. ⚠️ Discutable : à rouvrir si l'export doit restituer les réglages.",
      position: "Rang d'affichage des listes (glisser-déposer, mig. 021) : un réglage d'interface. ⚠️ Discutable : à rouvrir si l'export doit restituer l'ordre.",
    },
  },
};

/**
 * Les tables de données personnelles qu'on n'exporte PAS DU TOUT, et pourquoi.
 *
 * ⚠️ Cette liste est le pendant de la précédente : sans elle, la garde ne
 * dirait rien d'une table entière absente de l'export, qui est pourtant le
 * plus gros trou possible.
 */
const TABLES_NON_EXPORTEES = {
  friends: "Identifiants d'AUTRES personnes.",
  friend_requests: "Identifiants et adresses de TIERS.",
  subscriptions: "État d'abonnement, fourni par Stripe et non par la personne. Les pièces comptables relèvent de `payment_records`, conservé.",
  payment_records: "Journal fiscal inaltérable (CGI art. 286-I-3° bis). Les factures se réclament par le portail Stripe.",
  withdrawal_consents: 'Preuve du consentement (Conso. L221-28). Produite en litige, pas exportée en vrac.',
  billing_acceptances: "Preuve de l'acceptation des CGV et de la demande d'accès immédiat (Conso. L221-25, mig. 237). Produite en litige, pas exportée en vrac.",
  org_withdrawals: "Dossier de rétractation tenu par COSMO pour le remboursement (Conso. L221-24, mig. 237), produit par le système et non fourni par la personne.",
  user_activity_days: 'Compteur de présence agrégé, dérivé, jamais saisi.',
  profile_moderation: "Profil masqué par un administrateur (mig. 270) : décision d'administration, pas une donnée fournie par la personne.",
  account_inactivity_notices: "Date d'un avertissement de suppression pour inactivité (mig. 226, C-121), produite par le système. Un compte qui peut demander son export est, par définition, revenu : la ligne n'ouvre alors plus rien.",
  admin_users: "Allowlist d'administration, pas une donnée de compte.",
  habit_auto_tasks: "Option d'automatisation cochée sur une habitude (mig. 265), pas un contenu : les tâches qu'elle crée sortent par l'export des tâches.", weekly_shares: "Instantané agrégé de la semaine publié par l'auteur (mig. 268), calculé depuis ses tâches, habitudes et OKR, qui sortent déjà par leurs exports ; le réglage de partage (jeton, nom affiché) n'est pas un contenu.",
  affiliate_contacts: "Fiche saisie par les affiliateurs (mig. 236), pas fournie par la personne (art. 20 : données fournies). Effacée avec le compte.",
  email_lookup_quota: 'Compteur anti-abus, technique.',
  org_member_permissions: "Droits accordés PAR l'organisation, pas fournis par la personne.",
  org_notifications: 'Notifications produites par le système.',
  org_team_members: "Appartenance décidée par l'organisation.",
  organization_join_requests: "Contient les identifiants de l'organisation, donc de tiers.",
  organization_members: "Appartenance décidée par l'organisation.",
  // Mig. 162, déclarées le 2026-09-25.
  team_task_followers: "Abonnements aux notifications d'une tâche d'équipe : un réglage d'interface qui pointe vers des données de l'organisation, pas un contenu fourni par la personne. ⚠️ Discutable, comme `org_notification_settings` : à rouvrir si l'export doit restituer les préférences.",
  team_project_followers: "Abonnements aux notifications d'un projet d'équipe : même raison que `team_task_followers`.",
  org_notification_settings: "Préférences de notification par organisation (types coupés, e-mail, résumé) : réglage d'interface, pas une donnée fournie au sens de l'art. 20. ⚠️ Discutable : à rouvrir si l'export doit restituer les réglages.",
  team_project_members: "Rôle sur un projet, décidé par qui pilote le projet (mig. 190), pas fourni par la personne.",
  team_okr_members: "Audience nommée d'un OKR d'équipe (mig. 205) : la personne y est inscrite par un manager, une décision de l'organisation sur la visibilité d'un objectif, pas une donnée fournie par la personne. Même raison que `team_project_members` (déclaré le 2026-10-01).",
  team_project_message_reads: "Date de dernière lecture d'une discussion de projet (mig. 274) : un repère d'interface, posé par le système.",
  org_saved_views: "Combinaisons de filtres nommées (mig. 192) : un réglage d'interface, sans contenu de travail.",
  org_member_capacity: "Capacité hebdomadaire déclarée pour la personne, le plus souvent PAR son responsable (mig. 196) : une donnée de planification de l'organisation. ⚠️ Discutable quand la personne l'a saisie elle-même : à rouvrir si l'export doit restituer les réglages.",
  org_member_secondary_managers: "Lien hiérarchique secondaire décidé par l'organisation (mig. 196), qui désigne une AUTRE personne.",
};

// ── Lecture du schéma ──────────────────────────────────────────────

/** table → Set de colonnes, dérivé des migrations. */
export function colonnesParTable(dossier = MIGRATIONS) {
  const out = new Map();
  const add = (t, c) => {
    if (!out.has(t)) out.set(t, new Set());
    out.get(t).add(c);
  };
  if (!existsSync(dossier)) return out;
  for (const f of readdirSync(dossier).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(dossier, f), 'utf8');
    for (const m of sql.matchAll(
      /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-z_0-9]+)\s*\(([\s\S]*?)\n\s*\);/gi,
    )) {
      for (const ligne of m[2].split('\n')) {
        const c = /^\s{2,}([a-z_][a-z_0-9]*)\s+[A-Za-z]/.exec(ligne);
        if (!c) continue;
        if (/^(primary|unique|constraint|foreign|check|exclude)$/i.test(c[1])) continue;
        add(m[1], c[1]);
      }
    }
    // 🔴 Un ALTER peut porter PLUSIEURS clauses (`ADD COLUMN a …, ADD COLUMN
    // b …`). On lit donc l'instruction entière jusqu'à son `;`, puis chaque
    // clause. L'ancienne expression ne voyait que la première : `tasks.health`
    // (mig. 214) n'existait pas pour cette garde, qui n'aurait jamais réclamé
    // son export (2026-10-09).
    for (const m of sql.matchAll(
      /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(?:public\.)?([a-z_0-9]+)\s+([^;]*);/gi,
    )) {
      for (const a of m[2].matchAll(/\bADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-z_][a-z_0-9]*)/gi)) {
        add(m[1], a[1]);
      }
      for (const dr of m[2].matchAll(/\bDROP\s+COLUMN\s+(?:IF\s+EXISTS\s+)?([a-z_][a-z_0-9]*)/gi)) {
        out.get(m[1])?.delete(dr[1]);
      }
    }
  }
  return out;
}

/** Les en-têtes réellement passés à `cols(...)` dans l'export. */
export function entetesDeclarees(chemin = EXPORT) {
  // 🔴 LES COMMENTAIRES SONT RETIRÉS D'ABORD, et ce n'est pas cosmétique :
  // l'expression ci-dessous s'arrête à la première parenthèse fermante, et un
  // commentaire à l'intérieur d'un `cols(...)` en contient (« (C-94) »,
  // « (min) »). Sans ce nettoyage, la lecture s'arrêtait au milieu du bloc et
  // les deux dernières colonnes de l'export OKR étaient déclarées « absentes
  // de csv-export.ts » alors qu'elles venaient d'y être ajoutées. Le
  // détecteur accusait le code de ce dont il était lui-même coupable.
  const src = readFileSync(chemin, 'utf8')
    .replace(/[/][*][^]*?[*][/]/g, ' ')
    .split(String.fromCharCode(10))
    .map((l) => {
      const at = l.indexOf('//');
      return at === -1 ? l : l.slice(0, at);
    })
    .join(String.fromCharCode(10));
  const out = new Set();
  for (const m of src.matchAll(/cols\(([\s\S]*?)\)/g)) {
    for (const k of m[1].matchAll(/'([A-Za-z][A-Za-z0-9]*)'/g)) out.add(k[1]);
  }
  return out;
}

// ── Exécution ──────────────────────────────────────────────────────

const estLanceDirectement = estLance(import.meta.url);

if (estLanceDirectement) {
  const schema = colonnesParTable();
  const entetes = entetesDeclarees();
  const erreurs = [];

  // 🔴 Anti-« garde qui répond sans mesurer ».
  if (schema.size < 15) {
    erreurs.push(`Seulement ${schema.size} table(s) extraite(s) des migrations : l'extraction est cassée.`);
  }
  if (entetes.size < 20) {
    erreurs.push(`Seulement ${entetes.size} en-tête(s) lue(s) dans csv-export.ts : la lecture est cassée.`);
  }

  let exportees = 0;
  let exclues = 0;

  for (const [table, { fonction, exporte, exclu }] of Object.entries(EXPORTS)) {
    const colonnes = schema.get(table);
    if (!colonnes) {
      erreurs.push(`\`${table}\` est déclarée exportée mais aucune migration ne la crée.`);
      continue;
    }
    for (const colonne of [...colonnes].sort()) {
      if (colonne in exporte) {
        exportees += 1;
        const entete = exporte[colonne];
        if (!entetes.has(entete)) {
          erreurs.push(
            `\`${table}.${colonne}\` est déclarée exportée sous l'en-tête \`${entete}\`,\n`
              + `    qui n'apparaît dans AUCUN \`cols(...)\` de csv-export.ts. La déclaration\n`
              + `    et le code ne disent pas la même chose (${fonction}).`,
          );
        }
        continue;
      }
      if (colonne in exclu) {
        exclues += 1;
        if (!exclu[colonne] || exclu[colonne].length < 20) {
          erreurs.push(`\`${table}.${colonne}\` est exclue sans raison écrite.`);
        }
        continue;
      }
      erreurs.push(
        `\`${table}.${colonne}\` n'est NI exportée NI déclarée exclue.\n`
          + "    La question de l'article 20 : la personne l'a-t-elle fournie ?\n"
          + `    Si oui, elle doit rejoindre ${fonction}. Sinon, l'exclure ICI avec sa raison.`,
      );
    }
    // Une déclaration qui ne correspond plus à une colonne réelle.
    for (const colonne of [...Object.keys(exporte), ...Object.keys(exclu)]) {
      if (!colonnes.has(colonne)) {
        erreurs.push(
          `\`${table}.${colonne}\` est déclarée ici mais n'existe pas dans le schéma : `
            + 'colonne supprimée ou renommée.',
        );
      }
    }
  }

  // Une table de données personnelles ni exportée ni déclarée non exportée.
  for (const [table, colonnes] of schema) {
    if (table in EXPORTS) continue;
    if (table in TABLES_NON_EXPORTEES) continue;
    if (!colonnes.has('user_id')) continue;
    erreurs.push(
      `La table \`${table}\` porte \`user_id\` et n'est NI exportée NI déclarée\n`
        + '    non exportée. Une table entière absente de l\'export est le plus gros\n'
        + '    trou possible de l\'article 20 : le déclarer, avec sa raison.',
    );
  }
  for (const table of Object.keys(TABLES_NON_EXPORTEES)) {
    if (!schema.has(table)) {
      erreurs.push(`\`${table}\` est déclarée non exportée mais n'existe plus dans le schéma.`);
    }
  }

  console.log('Export de portabilité (RGPD art. 20) · confronté au schéma');
  console.log(`  tables exportées      : ${Object.keys(EXPORTS).length}`);
  console.log(`  colonnes exportées    : ${exportees}`);
  console.log(`  colonnes exclues      : ${exclues}, chacune avec sa raison`);
  console.log(`  tables non exportées  : ${Object.keys(TABLES_NON_EXPORTEES).length}, déclarées`);
  console.log(
    "⚠️ Cette garde vérifie la COUVERTURE, pas la justesse des valeurs. Un export\n"
      + '   complet mais faux resterait vert ici.',
  );

  if (erreurs.length > 0) {
    console.error('\n✖ Export de portabilité :');
    for (const e of erreurs) console.error(`  - ${e}\n`);
    process.exit(1);
  }
  console.log('\n✓ Chaque colonne des tables exportées est exportée ou déclarée exclue.');
}
