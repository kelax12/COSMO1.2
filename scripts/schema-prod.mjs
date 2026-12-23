// ═══════════════════════════════════════════════════════════════════
// schema-prod.mjs · LE DEPOT REJOUE EGALE-T-IL LA PRODUCTION ? (TST-06, ROB-02)
//
// Une ligne au ledger ne prouve pas qu'un corps a ete remplace (mig. 144) : on
// compare, objet par objet et par le MEME pg_dump, la base FRAICHE (migrations
// rejouees, moins celles que la prod n'a pas) a la PRODUCTION lue en lecture seule.
//   en-attente <introspection.json> [--retirer] : migrations pas en prod
//     (classeur de `check:migration-coverage`), retirees du rejeu du runner ;
//   comparer : base fraiche (DATABASE_URL) contre prod (PROD_DB_URL), sortie 1 a l'ecart.
// 🔴 AUCUNE ecriture en production ; journal public, definitions masquees.
// ⚠️ Pas de shebang : le temoin importe ce module (cf. `scripts/CLAUDE.md`).
// ═══════════════════════════════════════════════════════════════════
import { readFileSync, writeFileSync, unlinkSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';

import { lireBase, normaliserDump, rendreComplements, projetId } from './contrat-donnees.mjs';
import { classer, lireMigrations, enAttenteDeProduction, sansCommentairesNiBlancs } from './check-migration-coverage.mjs';

export { sansCommentairesNiBlancs };
export const DOSSIER_MIGRATIONS = 'supabase/migration';

/** Liste de `en-attente` pour `comparer` : dossier du job, jamais le temporaire partage du systeme (js/insecure-temporary-file). */
export const fichierEnAttente = (env = process.env) => join(env.RUNNER_TEMP || join(process.cwd(), 'node_modules', '.cache'), 'cosmo-migrations-en-attente.json');

/** Les fichiers du depot que la prod n'a pas (classeur de `check:migration-coverage`, DROP restants compris). */
export function enAttente(fichiers, intro) {
  const attente = new Set(enAttenteDeProduction(classer(fichiers, intro)).map((r) => r.name));
  return fichiers.map((f) => f.name).filter((n) => attente.has(n));
}

// ─── Instantanes ────────────────────────────────────────────────────

const LOCAL = /@(127\.0\.0\.1|localhost|\[::1\]|host\.docker\.internal)(:\d+)?\//;

// Racine PUBLIQUE du pooler (prod-ca-2021.crt, expire 2031-04-26), source :
// https://supabase.com/docs/guides/database/connecting-to-postgres#ssl-connections
// SHA-256 80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA
export const SUPABASE_ROOT_CA = `-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----
`;

/**
 * Local sans TLS ; prod en TLS VERIFIE contre la racine embarquee. `sslmode` est retire de l'URL :
 * `pg-connection-string` le lirait en `verify-full` sur le magasin de Node et ecraserait notre `ca`.
 */
export function optionsClient(url) {
  if (LOCAL.test(url)) return { connectionString: url };
  const u = new URL(url);
  u.searchParams.delete('sslmode');
  return { connectionString: u.toString(), ssl: { ca: SUPABASE_ROOT_CA, rejectUnauthorized: true } };
}

const ERREURS_TLS = /certificate|self[- ]signed|CERT_|UNABLE_TO_VERIFY|issuer|hostname/i;

/** Une verification TLS qui echoue se dit en clair : jamais un contournement silencieux. */
export function expliquerErreurTls(err) {
  const m = String(err?.code ?? '') + ' ' + String(err?.message ?? '');
  if (!ERREURS_TLS.test(m)) return err;
  return new Error(`verification TLS de la production refusee (${err.code || err.message}). La racine embarquee (scripts/schema-prod.mjs, SUPABASE_ROOT_CA) ne signe plus le pooler : comparer avec le certificat actuel de la documentation Supabase. Aucune connexion non verifiee n'est tentee.`);
}

async function connecter(url) {
  const { default: pg } = await import('pg');
  const client = new pg.Client(optionsClient(url));
  await client.connect().catch((err) => { throw expliquerErreurTls(err); });
  // Lecture seule, posee par la session elle-meme : un ordre d'ecriture echouerait.
  await client.query('set session characteristics as transaction read only');
  return client;
}

/** pg_dump du conteneur local ; l'URL passe par l'environnement, jamais en argument (mot de passe). */
export function pgDump(conteneur, urlDansConteneur) {
  const variable = 'COSMO_URL_DUMP';
  const r = spawnSync('docker', ['exec', '-e', variable, conteneur, 'sh', '-c', `pg_dump "$${variable}" --schema-only --schema=public --no-owner --no-tablespaces`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, [variable]: urlDansConteneur } });
  if (r.error) throw new Error(`docker : ${r.error.message}`);
  if (r.status !== 0) throw new Error(`pg_dump a rendu ${r.status}\n${masquer(String(r.stderr || '').trim().split('\n').slice(-8).join('\n'))}`);
  return r.stdout;
}

export async function instantane(url, conteneur, urlDansConteneur = url) {
  const client = await connecter(url);
  try {
    const { complements } = await lireBase(client);
    return normaliserDump(pgDump(conteneur, urlDansConteneur)) + '\n' + rendreComplements(complements);
  } finally {
    await client.end();
  }
}

// ─── Comparaison objet par objet ────────────────────────────────────

/** Objets d'un instantane, cles par l'en-tete pg_dump `-- Name: x; Type: T; Schema: s;` ; un complement par ligne. */
export function objets(texte) {
  const carte = new Map();
  const vus = new Map();
  const poser = (cle, lignes) => {
    const n = (vus.get(cle) ?? 0) + 1;
    vus.set(cle, n);
    carte.set(n > 1 ? `${cle} #${n}` : cle, lignes.join('\n').trim());
  };
  const lignes = String(texte).replace(/\r\n?/g, '\n').split('\n');
  const debutComplements = lignes.findIndex((l) => l.startsWith('-- ─── Objets poses hors du schema'));
  const dump = debutComplements >= 0 ? lignes.slice(0, debutComplements) : lignes;
  const complements = debutComplements >= 0 ? lignes.slice(debutComplements + 1) : [];

  let cle = '(en-tete)';
  let tampon = [];
  for (let i = 0; i < dump.length; i += 1) {
    const m = dump[i].match(/^-- Name: (.*); Type: ([^;]+); Schema: ([^;]*);/);
    if (m && dump[i - 1] === '--') {
      if (tampon.length && tampon.some((l) => l.trim() && l !== '--')) poser(cle, tampon.filter((l) => l !== '--'));
      cle = `${m[2]} ${m[3] && m[3] !== '-' ? `${m[3]}.` : ''}${m[1]}`;
      tampon = [];
      i += 1; // la ligne `--` qui ferme l'en-tete
      continue;
    }
    tampon.push(dump[i]);
  }
  if (tampon.some((l) => l.trim() && l !== '--')) poser(cle, tampon.filter((l) => l !== '--'));

  let section = 'COMPLEMENT';
  for (const l of complements) {
    if (/^-- (Triggers|Policies|storage\.buckets|pg_cron)/.test(l)) {
      section = `COMPLEMENT ${l.replace(/^-- /, '').split(' ')[0]}`;
      continue;
    }
    if (!l.trim() || /^-- \((aucun|aucune)\)$/.test(l)) continue;
    poser(`${section} ${l.trim()}`, [l]);
  }
  return carte;
}

// Bruit de comparaison, et lui seul (TST-06). FUNCTION : commentaires et blancs hors des
// chaines (corps poses compactes en prod). TABLE : ordre des colonnes (historique des ALTER).
export function normaliserObjet(cle, texte) {
  if (/^FUNCTION /.test(cle)) return sansCommentairesNiBlancs(texte);
  const l = String(texte).split('\n');
  const debut = /^TABLE /.test(cle) ? l.findIndex((x) => /^CREATE TABLE .*\($/.test(x)) : -1;
  const fin = l.findIndex((x, i) => debut >= 0 && i > debut && /^\)/.test(x));
  if (fin < 0) return texte;
  return [...l.slice(0, debut + 1), ...l.slice(debut + 1, fin).map((x) => x.replace(/,$/, '')).sort(), ...l.slice(fin)].join('\n');
}

/**
 * Ecarts base fraiche / prod. 🔴 `enAttente` : la base fraiche est batie SANS les migrations que la
 * prod n'a pas, donc ce qu'elles posent manque des DEUX cotes (262 : fonction absente, 2 ecarts) :
 * chacune est un ecart.
 */
export function ecarts(fraiche, prod, enAttente = []) {
  const a = objets(fraiche);
  const b = objets(prod);
  const seulementProd = [...b.keys()].filter((k) => !a.has(k)).sort();
  const seulementDepot = [...a.keys()].filter((k) => !b.has(k)).sort();
  const differents = [...a.keys()].filter((k) => b.has(k) && normaliserObjet(k, a.get(k)) !== normaliserObjet(k, b.get(k))).sort();
  return { seulementProd, seulementDepot, differents, enAttente, a, b, total: a.size };
}

/**
 * Preprod ephemere (`preuve: <NNN>`) : la migration SOUS PREUVE est, par construction, absente de
 * la prod ; la compter en ecart empechait la preuve de se jouer avant l'application, son seul
 * moment utile. Seuls les numeros exacts nommes sont toleres (`275,276`) ; toute autre migration en attente reste un ecart.
 */
export function sousPreuve(attente, preuve) {
  if (!/^\d{3}(,\d{3})*$/.test(preuve ?? '')) return { restantes: attente, tolerees: [] };
  const estSousPreuve = (f) => preuve.split(',').includes(f.split('_')[0]);
  return { restantes: attente.filter((f) => !estSousPreuve(f)), tolerees: attente.filter(estSousPreuve) };
}

/** Lignes propres a chaque cote (multiensemble), dans l'ordre : un diff d'objet lisible. */
export function diffLignes(depot, prod) {
  const propres = (mes, autres, signe) => {
    const c = autres.reduce((m, l) => m.set(l, (m.get(l) ?? 0) + 1), new Map());
    return mes.filter((l) => (c.get(l) > 0 ? (c.set(l, c.get(l) - 1), false) : true)).map((l) => `${signe} ${l}`);
  };
  const [ld, lp] = [depot.split('\n'), prod.split('\n')];
  return [...propres(ld, lp, '-'), ...propres(lp, ld, '+')];
}

/** Rien de personnel ni de secret ne part au journal, meme si une definition en portait. */
export function masquer(texte) {
  return String(texte)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]+/g, '<adresse>')
    .replace(/eyJ[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]+)*/g, '<jeton>')
    .replace(/\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]+/g, '<cle>')
    .replace(/whsec_[A-Za-z0-9]+/g, '<cle>')
    .replace(/postgres(ql)?:\/\/[^\s'"]+/g, '<url>');
}

/** Les ecarts, puis (`complet`) la definition ENTIERE de prod de chaque objet, entre `<<< prod <cle>` et `>>>`. */
export function rapport(e, { maxLignes = 60, complet = false } = {}) {
  const out = [];
  out.push(`Objets compares : ${e.total} cote depot, ${e.b.size} cote production.`);
  out.push(`En production seulement : ${e.seulementProd.length}`);
  for (const k of e.seulementProd) {
    out.push(`  + ${k}`);
    for (const l of e.b.get(k).split('\n').slice(0, maxLignes)) out.push(`      ${l}`);
  }
  out.push(`Dans le depot seulement : ${e.seulementDepot.length}`);
  for (const k of e.seulementDepot) out.push(`  - ${k}`);
  out.push(`Migrations du depot pas en production (hors de la base fraiche) : ${e.enAttente.length}`);
  for (const f of e.enAttente) out.push(`  ! ${f}`);
  out.push(`Definitions differentes : ${e.differents.length}`);
  for (const k of e.differents) {
    out.push(`  ~ ${k}`);
    for (const l of diffLignes(e.a.get(k), e.b.get(k)).slice(0, maxLignes)) out.push(`      ${l}`);
  }
  if (complet) {
    out.push('', 'Definitions de production des objets en ecart :');
    for (const k of [...e.seulementProd, ...e.differents]) out.push(`<<< prod ${k}`, e.b.get(k), '>>>');
  }
  return masquer(out.join('\n'));
}

// ─── Orchestration ──────────────────────────────────────────────────

function annoter(message) {
  if (!process.env.GITHUB_ACTIONS) return;
  const echappe = String(message).replace(/%/g, '%25').replace(/\r?\n/g, '%0A');
  console.log(`::error title=Base fraiche contre production::${echappe}`);
}

function resumer(texte) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texte}\n`);
}

function urlProd(env) {
  const url = env.PROD_DB_URL;
  if (!url) throw new Error('PROD_DB_URL absent : aucun verdict sans avoir lu la production.');
  return url;
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const [commande] = argv;
  const racine = process.cwd();
  try {
    if (commande === 'en-attente') {
      const chemin = argv[1];
      if (!chemin) throw new Error('en-attente : chemin de l introspection attendu.');
      const brut = JSON.parse(readFileSync(chemin, 'utf8'));
      const intro = Array.isArray(brut) ? (brut[0].introspection ?? brut[0]) : (brut.introspection ?? brut);
      if ((intro.ledger ?? []).length === 0) throw new Error('ledger de production vide : lecture suspecte, aucune conclusion.');
      const attente = enAttente(lireMigrations(join(racine, DOSSIER_MIGRATIONS)), intro);
      const liste = attente.map((f) => `  · ${f}`).join('\n') || '  (aucune)';
      mkdirSync(dirname(fichierEnAttente(env)), { recursive: true });
      writeFileSync(fichierEnAttente(env), JSON.stringify(attente), { mode: 0o600 });
      console.log(`Migrations du depot pas encore en production : ${attente.length}\n${liste}`);
      const puces = attente.map((f) => `- \`${f}\``).join('\n') || '- aucune';
      resumer(`### Migrations en attente de production (${attente.length})\n\n${puces}\n`);
      if (argv.includes('--retirer')) {
        for (const f of attente) unlinkSync(join(racine, DOSSIER_MIGRATIONS, f));
        if (attente.length) console.log(`Retirees de l'arbre du runner : ${attente.length} (la base fraiche ne construit que ce que la prod a recu).`);
      }
      return 0;
    }
    if (commande === 'comparer') {
      const conteneur = `supabase_db_${projetId(racine)}`;
      const local = env.DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
      // Le conteneur joint sa propre base par son nom de reseau interne.
      const localDansConteneur = 'postgresql://postgres:postgres@127.0.0.1:5432/postgres';
      const fraiche = await instantane(local, conteneur, localDansConteneur);
      const prod = await instantane(urlProd(env), conteneur);
      if (!existsSync(fichierEnAttente(env))) throw new Error('liste des migrations en attente absente : lancer `en-attente` avant `comparer`, sans quoi elles resteraient invisibles.');
      const { restantes, tolerees } = sousPreuve(JSON.parse(readFileSync(fichierEnAttente(env), 'utf8')), env.PREUVE);
      for (const f of tolerees) console.log(`Sous preuve, toleree hors de la base fraiche : ${f}`);
      const e = ecarts(fraiche, prod, restantes);
      const texte = rapport(e);
      const n = e.seulementProd.length + e.seulementDepot.length + e.differents.length + e.enAttente.length;
      console.log(rapport(e, { complet: true }));
      resumer(`### Base fraiche contre production : ${n === 0 ? 'identiques' : `${n} ecart(s)`}\n\n\`\`\`\n${texte.split('\n').slice(0, 400).join('\n')}\n\`\`\`\n`);
      if (n === 0) {
        console.log(`\n✓ La base rejouee depuis supabase/migration/ egale la production (${e.total} objets).`);
        return 0;
      }
      annoter(`${n} ecart(s) entre la base fraiche et la production.\n${texte.split('\n').slice(0, 25).join('\n')}`);
      return 1;
    }
    console.error('Usage : node scripts/schema-prod.mjs en-attente <introspection.json> [--retirer] | comparer');
    return 2;
  } catch (err) {
    const m = masquer(err.message);
    console.error(`✖ ${m}`);
    annoter(m);
    return 1;
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  process.exitCode = await main();
}
