// ═══════════════════════════════════════════════════════════════════
// delete-account Edge Function
//
// Deletes the calling user's account and all user-owned rows. Required
// because Supabase doesn't expose `auth.admin.deleteUser` to clients —
// only the service_role can drop an auth.users row.
//
// Trust model:
// - Authenticates the caller via their JWT (anon client).
// - Uses service_role internally to (a) DELETE rows in every user-owned
//   table and (b) `auth.admin.deleteUser(user.id)`.
// - The caller can only delete THEIR OWN account: the user id we delete is
//   the id resolved from the JWT, never an id sent in the request body.
// - Seule exception, C-121 (2026-10-22) : `inactive-accounts` désigne un compte
//   inactif depuis 3 ans, averti depuis 30 jours. Il faut le `x-cron-secret`
//   ET que `account_inactivity_deletion_due()` (mig. 226) le confirme : le
//   secret seul n'efface rien. L'effacement suit ensuite EXACTEMENT le même
//   chemin, transfert de propriété d'organisation compris.
//
// Deployment: `supabase functions deploy delete-account --no-verify-jwt=false`
// then add it to the project's Edge Functions environment. Without this, the
// UI's "Supprimer le compte" button falls back to a support-email message.
// Faille B9.
// ═══════════════════════════════════════════════════════════════════

import Stripe from 'npm:stripe@14.21.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { withTrace } from '../_shared/trace.ts'
import { opsAlert } from '../_shared/alert.ts'
import { pickOrgSuccessor, type SuccessorCandidate } from '../_shared/org-membership.ts'
import { stopSubscription } from '../_shared/stop-subscription.ts'
import { removeFolder } from '../_shared/storage-folder.ts'
import { corsHeadersFor, requireEnv } from '../_shared/env.ts'
import { sameSecret } from '../_shared/same-secret.ts'

// Origine CORS : `APP_URL`, obligatoire. Absente, la fonction refuse de démarrer
// (échec fermé, `_shared/env.ts`) au lieu de répondre sans CORS.
requireEnv('APP_URL')

/** Secret partagé avec `inactive-accounts` (C-121). Voir le mode cron plus bas. */
const CRON_SECRET = Deno.env.get('CRON_SECRET')

// Tables owned by the user. Order matters where FKs without ON DELETE CASCADE
// exist. `auth.admin.deleteUser` will cascade through `auth.users` references
// where they exist; we explicitly clean tables that store `user_id` as a UUID
// column rather than an FK to auth.users.
// NOTE: `friends` and `friend_requests` are in this list for documentation but
// are SKIPPED by the generic loop — both are symmetric (the deleted account can
// appear as `friend_user_id` / `receiver_id`) and are handled explicitly above.
// NOTE: `shared_tasks` is intentionally NOT in this list — its columns are
// `friend_id` / `shared_by`, not `user_id`. It's handled separately below.
// NOTE: `chat_messages` was removed (2026-06-07). The table does not exist in
// the database (verified via schema inspection — no messages/chat/inbox table
// exists; the "inbox" UI is derived from friend_requests/shared_tasks). The
// stray entry made every DELETE loop hit a non-existent relation → PostgREST
// error → `failedTables` → 500 `cleanup_failed`, which permanently BLOCKED
// account deletion (RGPD article 17 + regression of fix B9). The loop below is
// also now resilient to a missing table so this class of bug can't recur.
const USER_OWNED_TABLES = [
  'kr_completions',
  'key_results',
  'okrs',
  'friends',
  'friend_requests',
  'tasks',
  'habits',
  'events',
  'categories',
  'lists',
  'subscriptions',
] as const

// PostgREST / Postgres error signals for "table does not exist". Treated as a
// no-op (nothing to delete) rather than a cleanup failure.
function isMissingTableError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? ''
  if (code === '42P01' || code === 'PGRST205') return true
  return /does not exist|find the table/i.test(error.message ?? '')
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(withTrace('delete-account', async (req) => {
  const cors = corsHeadersFor(req)
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: cors })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    // Le compte à effacer. Deux chemins, et seulement deux :
    //   · une personne connectée efface SON compte : l'id vient du JWT ;
    //   · le cron des comptes inactifs (C-121, `inactive-accounts`) désigne un
    //     compte dans le corps, ce que le chemin utilisateur n'accepte jamais.
    let userId: string

    const cronHeader = req.headers.get('x-cron-secret')
    if (cronHeader !== null) {
      // ÉCHEC FERMÉ : secret absent ⇒ refus, jamais « pas de garde ».
      if (!CRON_SECRET) {
        await opsAlert('delete-account', 'CRON_SECRET absent — effacement des comptes inactifs (C-121) refuse')
        return new Response(JSON.stringify({ error: 'cron_secret_not_configured' }), {
          status: 503,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      if (!sameSecret(cronHeader, CRON_SECRET)) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      const payload = await req.json().catch(() => null) as { userId?: unknown } | null
      const candidate = payload?.userId
      if (typeof candidate !== 'string' || !UUID_RE.test(candidate)) {
        return new Response(JSON.stringify({ error: 'Invalid user id' }), {
          status: 400,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      // 🔴 Le secret ne suffit pas : la BASE doit confirmer que ce compte est
      // dû (averti depuis 30 jours, aucune activité depuis, ne paie pas,
      // mig. 226). Un secret volé ne peut donc effacer qu'un compte que le
      // cron aurait effacé de toute façon. Cette lecture décide d'un
      // effacement : son erreur arrête tout, elle n'est jamais un « non dû »
      // ni un « dû » deviné.
      const { data: due, error: dueError } = await supabaseAdmin.rpc('account_inactivity_deletion_due', {
        p_user: candidate,
      })
      if (dueError) {
        console.error('delete-account: account_inactivity_deletion_due failed:', dueError.message)
        return new Response(JSON.stringify({ error: 'due_check_failed' }), {
          status: 500,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      if (due !== true) {
        return new Response(JSON.stringify({ error: 'not_due' }), {
          status: 409,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      userId = candidate
    } else {
      const authHeader = req.headers.get('Authorization')
      if (!authHeader) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }

      const supabaseUser = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        { global: { headers: { Authorization: authHeader } } },
      )

      const { data: { user }, error: authError } = await supabaseUser.auth.getUser()
      if (authError || !user) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...cors, 'Content-Type': 'application/json' },
        })
      }
      userId = user.id
    }

    // M-6 — Defense-in-depth: validate the resolved user id is a UUID before
    // template-interpolating it into PostgREST `.or()` filters. The id comes
    // from a verified JWT so it should always be valid, but the contract is
    // "never inline string into PostgREST filters without a guard".
    if (!UUID_RE.test(userId)) {
      return new Response(JSON.stringify({ error: 'Invalid user id' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    // Track per-table failures so we can abort BEFORE deleting the auth row
    // if any cleanup leaves orphans (RGPD article 17 — right to erasure).
    const failedTables: string[] = []

    // L'identifiant Stripe disparaît avec la ligne : l'abonnement s'arrête AVANT,
    // sinon il continuerait d'être prélevé sans plus personne pour le résilier.
    // Échec = effacement refusé, rejouable, identifiant conservé.
    const stopBilling = async (
      table: 'subscriptions' | 'org_subscriptions',
      column: 'user_id' | 'org_id',
      id: string,
    ): Promise<boolean> => {
      try {
        const { data: sub, error } = await supabaseAdmin
          .from(table)
          .select('stripe_subscription_id')
          .eq(column, id)
          .maybeSingle()
        if (error) throw error
        if (!sub?.stripe_subscription_id) return true
        const stripe = new Stripe(requireEnv('STRIPE_SECRET_KEY'), {
          apiVersion: '2024-06-20',
          httpClient: Stripe.createFetchHttpClient(),
        })
        await stopSubscription(stripe.subscriptions, sub.stripe_subscription_id as string)
        return true
      } catch (err) {
        console.error(`delete-account: failed to stop billing (${table}):`, err)
        failedTables.push(`stripe:${table}`)
        return false
      }
    }
    await stopBilling('subscriptions', 'user_id', userId)

    // Friend-request rows reference the user by either sender_id or
    // receiver_id; clean both before the main loop.
    {
      const { error } = await supabaseAdmin.from('friend_requests').delete().or(
        `sender_id.eq.${userId},receiver_id.eq.${userId}`,
      )
      if (error) {
        console.error('delete-account: failed to clean friend_requests:', error.message)
        failedTables.push('friend_requests')
      }
    }

    // RGPD §2 — `friends` stocke le nom, l'email et l'avatar de l'ami DANS la
    // ligne de l'autre utilisateur. La boucle generique ne filtre que
    // `user_id`, donc les lignes ou le compte supprime est `friend_user_id`
    // survivaient, avec l'email et le nom en clair.
    //
    // ⚠️ Corrige le 2026-09-03 (audit A-1) : ce commentaire affirmait que la FK
    // `friends_friend_user_id_fkey` etait `ON DELETE SET NULL`, « verifie le
    // 2026-08-24 ». Remesure sur `pg_constraint` : elle est `ON DELETE CASCADE`
    // depuis la migration 116, qui l'a explicitement basculee. La purge
    // explicite reste, et c'est volontaire : elle ne depend d'aucune FK, donc
    // elle survit a un changement de schema fait ailleurs — c'est justement ce
    // qui vient d'arriver au commentaire.
    // Meme traitement symetrique que `friend_requests` et `shared_tasks`.
    {
      const { error } = await supabaseAdmin.from('friends').delete().or(
        `user_id.eq.${userId},friend_user_id.eq.${userId}`,
      )
      if (error) {
        console.error('delete-account: failed to clean friends:', error.message)
        failedTables.push('friends')
      }
    }

    // M-6 — shared_tasks uses `friend_id` / `shared_by`, NOT `user_id`.
    // The previous `.eq('user_id', uid)` was a silent no-op leaving every
    // share this user issued (and received) in the database after deletion.
    {
      const { error } = await supabaseAdmin.from('shared_tasks').delete().or(
        `friend_id.eq.${userId},shared_by.eq.${userId}`,
      )
      if (error) {
        console.error('delete-account: failed to clean shared_tasks:', error.message)
        failedTables.push('shared_tasks')
      }
    }

    // Mode entreprise — un compte peut OWNER une organisation. owner_id est
    // ON DELETE CASCADE : sans intervention, supprimer le compte détruirait
    // toute l'org (membres, projets, tâches, OKR). Si d'autres membres
    // existent, on transfère la propriété (au plus ancien admin, sinon au plus
    // ancien membre, promu admin) pour préserver le travail de l'équipe. Sinon
    // (propriétaire = seul membre), on laisse la cascade nettoyer.
    {
      const { data: ownedOrgs, error: ownedErr } = await supabaseAdmin
        .from('organizations')
        .select('id')
        .eq('owner_id', userId)
      if (ownedErr) {
        console.error('delete-account: failed to read owned organizations:', ownedErr.message)
        failedTables.push('organizations')
      } else {
        for (const org of ownedOrgs ?? []) {
          const orgId = org.id as string
          // Candidats = autres membres, admins d'abord, puis ancienneté.
          // A-1 (2026-09-03) — cette lecture DÉCIDE d'un routage, donc son
          // erreur ne peut pas être avalée (famille S-1 / S-2). Elle l'était :
          // sur panne, `others` valait `null`, donc « aucun autre membre »,
          // donc aucun transfert — et `auth.admin.deleteUser` détruisait
          // ensuite l'organisation entière, `organizations.owner_id` étant
          // `ON DELETE CASCADE` (22 clés étrangères mesurées en prod le
          // 2026-09-03, dont 21 en CASCADE, y compris les preuves
          // `renewal_notices` et `withdrawal_consents`).
          // En cas de doute : faire échouer l'effacement, qui est rejouable,
          // jamais deviner que l'organisation est vide.
          const { data: others, error: membersErr } = await supabaseAdmin
            .from('organization_members')
            .select('user_id, role, joined_at, suspended_at, access_expires_at')
            .eq('org_id', orgId)
            .neq('user_id', userId)
            .order('joined_at', { ascending: true })
          if (membersErr) {
            console.error('delete-account: failed to read org members:', membersErr.message)
            failedTables.push('organization_members')
            continue
          }
          // SV-2 : un membre actif d'abord. Un propriétaire ne peut être ni
          // suspendu ni restreint (mig. 161) : choisir une personne écartée
          // lui rendait la facturation et le remboursement, sans retour possible.
          const successor = pickOrgSuccessor((others ?? []) as SuccessorCandidate[], Date.now())
          if (!successor) {
            // Seul membre : la cascade emportera l'organisation, donc son
            // abonnement s'arrête d'abord (comme `useDeleteOrgFlow`).
            await stopBilling('org_subscriptions', 'org_id', orgId)
            continue
          }
          const successorId = successor.user_id as string
          const { error: transferErr } = await supabaseAdmin
            .from('organizations')
            .update({ owner_id: successorId })
            .eq('id', orgId)
          if (transferErr) {
            console.error('delete-account: failed to transfer org ownership:', transferErr.message)
            failedTables.push('organizations')
            continue
          }
          // S'assurer que le successeur est admin. L'échec comptait pour rien :
          // la propriété était déjà transférée, et une organisation dont le
          // propriétaire n'est pas admin n'a plus personne pour inviter, gérer
          // les droits ni résilier. On abandonne donc l'effacement, qui est
          // rejouable — le transfert, lui, est déjà fait et ne sera pas rejoué.
          const { error: promoteErr } = await supabaseAdmin
            .from('organization_members')
            .update({ role: 'admin' })
            .eq('org_id', orgId)
            .eq('user_id', successorId)
          if (promoteErr) {
            console.error('delete-account: failed to promote successor:', promoteErr.message)
            failedTables.push('organization_members')
          }
        }
      }
    }

    for (const table of USER_OWNED_TABLES) {
      if (table === 'friend_requests' || table === 'friends') continue
      if (table === 'subscriptions' && failedTables.includes('stripe:subscriptions')) continue
      const { error } = await supabaseAdmin.from(table).delete().eq('user_id', userId)
      if (error) {
        if (isMissingTableError(error)) {
          // Table absent from this project → nothing to purge. Do NOT fail the
          // whole deletion (would brick RGPD erasure for every user).
          console.warn(`delete-account: table ${table} absent, skipping`)
          continue
        }
        console.error(`delete-account: failed to clean ${table}:`, error.message)
        failedTables.push(table)
      }
    }

    // F-2 (audit Fable 2026-07-18) — team_tasks.assignee_ids est un UUID[]
    // SANS FK (mig. 072) : aucune cascade ne retire l'uid du compte supprimé.
    // La RPC purge_user_from_team_assignments (mig. 080, service_role) fait le
    // `array_remove`. Sans ça, un identifiant personnel survit à l'effacement
    // (RGPD art. 17). Table absente d'un projet démo/local → no-op toléré.
    {
      const { error } = await supabaseAdmin.rpc('purge_user_from_team_assignments', {
        p_user: userId,
      })
      if (error && !isMissingTableError(error)) {
        console.error('delete-account: failed to purge team assignments:', error.message)
        failedTables.push('team_tasks')
      }
    }

    // R-06 — `payment_records` N'EST PAS PURGÉ, ET C'EST DÉLIBÉRÉ.
    //
    // CLAUDE.md demandait « anonymiser user_id, jamais supprimer la ligne ».
    // Mesuré le 2026-09-02 : cette consigne est INAPPLICABLE. `row_hash`
    // (mig. 125) scelle `user_id` dans le chaînage, et `verify_payment_chain()`
    // recalcule chaque hash depuis les colonnes stockées. Écrire NULL dans
    // `user_id` casserait la chaîne, donc produirait exactement le signal de
    // falsification qu'on montre à un contrôleur. Le trigger d'immuabilité
    // refuse d'ailleurs l'UPDATE, service_role compris.
    //
    // Ce qui rend la conservation acceptable, c'est que `user_id` cesse d'être
    // une donnée identifiante à l'instant où la ligne `auth.users` disparaît :
    // il ne reste qu'un UUID que COSMO ne sait plus rattacher à personne. Sa
    // conservation est imposée par le CGI (art. L102 B) et permise par le RGPD
    // (art. 17.3.b, obligation légale).
    //
    // ❌ Ne jamais « corriger » ce commentaire en ajoutant un UPDATE ici.

    // R-03 — Le bucket `avatars` est PUBLIC : tant que le fichier existe, la
    // photo reste accessible sans authentification à une URL stable et
    // devinable (`<uid>/avatar.jpg`), même après la suppression du compte.
    // Effacer les lignes sans effacer le fichier n'est pas un effacement.
    //
    // Tout le DOSSIER part, pas le seul `avatar.jpg` : la policy laisse le compte
    // écrire d'autres noms. Un dossier vide n'est pas une erreur : la fonction
    // reste rejouable après un échec partiel.
    {
      const error = await removeFolder(supabaseAdmin.storage.from('avatars'), userId)
      if (error) {
        console.error('delete-account: failed to remove avatar folder:', error.message)
        failedTables.push('storage:avatars')
      }
    }

    // Partage hebdo (mig. 268) : l'image `<jeton>.png` du bucket PUBLIC
    // `weekly-share` survivrait à la ligne (supprimée en cascade avec le
    // compte). Le jeton se lit AVANT la suppression de l'utilisateur.
    {
      const { data: share, error: readError } = await supabaseAdmin
        .from('weekly_shares')
        .select('token')
        .eq('user_id', userId)
        .maybeSingle()
      const { error } = readError
        ? { error: readError }
        : share
          ? await supabaseAdmin.storage.from('weekly-share').remove([`${share.token}.png`])
          : { error: null }
      if (error) {
        console.error('delete-account: failed to remove weekly share image:', error.message)
        failedTables.push('storage:weekly-share')
      }
    }

    // M-6 — If any cleanup failed, refuse to drop the auth row. Otherwise we
    // permanently lose the user's identity and orphan data becomes impossible
    // to purge later (RGPD violation). The client can retry; the function is
    // idempotent (DELETE … WHERE on already-empty tables is a no-op).
    if (failedTables.length > 0) {
      // Alerting P1 (audit 2026-06-10) : un cleanup qui échoue de façon
      // répétée = demande RGPD article 17 bloquée → doit être vu par un humain.
      // Pas de PII : noms de tables uniquement.
      await opsAlert('delete-account', `RGPD erasure aborted — cleanup failed on: ${failedTables.join(', ')}`)
      return new Response(
        JSON.stringify({ error: 'cleanup_failed', tables: failedTables }),
        { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
      )
    }

    const { error: authDeleteError } = await supabaseAdmin.auth.admin.deleteUser(userId)
    if (authDeleteError) {
      console.error('delete-account: failed to drop auth user:', authDeleteError.message)
      await opsAlert('delete-account', 'auth.admin.deleteUser failed after successful data purge — manual follow-up required (RGPD)')
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
        status: 500,
        headers: { ...cors, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('delete-account error:', err)
    // Les deux chemins d'échec ATTENDUS alertaient déjà ; celui-ci — un crash
    // inattendu — ne disait rien. C'est pourtant le pire cas : on ne sait même
    // pas où la suppression s'est arrêtée, donc si des données subsistent
    // (RGPD art. 17). Résumé générique, aucune PII (audit archi M6).
    await opsAlert('delete-account', 'unexpected crash during erasure — state unknown, manual check required (RGPD)')
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })
  }
}))
