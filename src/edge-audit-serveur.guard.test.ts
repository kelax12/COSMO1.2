// ═══════════════════════════════════════════════════════════════════
// Audit du code serveur du 2026-10-24 (Edge Functions, `api/`, SQL 213-226)
// ═══════════════════════════════════════════════════════════════════
//
// Un témoin par finding `SV-*` corrigé dans le code. Les parties PURES
// (`_shared/org-membership.ts`, `_shared/caller-ip.ts`,
// `_shared/renewal-notice-text.ts`) sont exécutées ; les points d'entrée Deno,
// que rien ici ne peut lancer, sont vérifiés sur leur source, commentaires
// retirés (ces fichiers citent leurs anciens défauts en commentaire).
//
// ❌ Un vert ici ne prouve pas qu'une fonction DÉPLOYÉE porte le correctif :
//    seul `npm run check:edge` relie le dépôt à la production (C-35).
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { membershipIsActive, pickOrgSuccessor } from '../supabase/functions/_shared/org-membership';
import { sameSecret } from '../supabase/functions/_shared/same-secret';
import { callerIp } from '../supabase/functions/_shared/caller-ip';
import { renewalNoticeMail } from '../supabase/functions/_shared/renewal-notice-text';
import { stopSubscription, type StripeSubscriptions } from '../supabase/functions/_shared/stop-subscription';
import { removeFolder, type StorageBucket } from '../supabase/functions/_shared/storage-folder';
import { planCheckout, type CheckoutSessionLike } from '../supabase/functions/_shared/org-checkout-session';
import { createDispatchGate } from '../supabase/functions/_shared/org-integrations';
import { PREMIUM_ENFORCED } from '@/modules/billing/premium-config';

const LF = String.fromCharCode(10);
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8').split('\r\n').join(LF);
const codeOnly = (src: string) =>
  src
    .replace(/[/][*][^]*?[*][/]/g, ' ')
    .split(LF)
    .map((l) => {
      const at = l.indexOf('//');
      return at === -1 ? l : l.slice(0, at);
    })
    .join(LF);
const fn = (name: string) => codeOnly(read(`supabase/functions/${name}/index.ts`));

const NOW = Date.parse('2026-10-24T12:00:00Z');
const PAST = '2026-10-01T00:00:00Z';
const FUTURE = '2027-01-01T00:00:00Z';

describe('SV-1 · un accès expiré vaut un accès suspendu', () => {
  it('membershipIsActive suit `is_org_member` (mig. 161) : suspendu ou expiré = inactif', () => {
    expect(membershipIsActive({ suspended_at: null, access_expires_at: null }, NOW)).toBe(true);
    expect(membershipIsActive({ suspended_at: null, access_expires_at: FUTURE }, NOW)).toBe(true);
    expect(membershipIsActive({ suspended_at: PAST, access_expires_at: null }, NOW)).toBe(false);
    expect(membershipIsActive({ suspended_at: null, access_expires_at: PAST }, NOW)).toBe(false);
    // Même borne que le SQL : `access_expires_at > now()`, donc l'instant exact est expiré.
    expect(membershipIsActive({ suspended_at: null, access_expires_at: new Date(NOW).toISOString() }, NOW)).toBe(false);
    // Une date illisible n'ouvre rien.
    expect(membershipIsActive({ suspended_at: null, access_expires_at: 'pas une date' }, NOW)).toBe(false);
  });

  it('send-org-invite et verify-org-domain lisent `access_expires_at` et passent par membershipIsActive', () => {
    for (const name of ['send-org-invite', 'verify-org-domain']) {
      const code = fn(name);
      expect(code, name).toMatch(/select\('role, suspended_at, access_expires_at'\)/);
      expect(code, name).toMatch(/!membershipIsActive\(membership, Date\.now\(\)\)/);
      // TÉMOIN du défaut : la garde qui ne regardait que la suspension.
      expect(code, name).not.toMatch(/membership\.suspended_at\s*\|\|/);
    }
  });
});

describe('SV-2 · le successeur d un propriétaire effacé est un membre ACTIF', () => {
  const m = (user_id: string, role: string, s: string | null = null, e: string | null = null) =>
    ({ user_id, role, suspended_at: s, access_expires_at: e });

  it('préfère un admin actif, puis un membre actif, à un admin suspendu ou expiré', () => {
    expect(pickOrgSuccessor([m('a', 'admin', PAST), m('b', 'member'), m('c', 'admin')], NOW)?.user_id).toBe('c');
    expect(pickOrgSuccessor([m('a', 'admin', PAST), m('b', 'member')], NOW)?.user_id).toBe('b');
    expect(pickOrgSuccessor([m('a', 'admin', null, PAST), m('b', 'member')], NOW)?.user_id).toBe('b');
    // L'ordre reçu (ancienneté) départage à rang égal.
    expect(pickOrgSuccessor([m('a', 'member'), m('b', 'member')], NOW)?.user_id).toBe('a');
  });

  it('sans membre actif, garde l ancien choix plutôt que de détruire l organisation', () => {
    expect(pickOrgSuccessor([m('a', 'member', PAST), m('b', 'admin', PAST)], NOW)?.user_id).toBe('b');
    expect(pickOrgSuccessor([], NOW)).toBeNull();
  });

  it('delete-account lit la suspension et l expiration, et choisit par pickOrgSuccessor', () => {
    const code = fn('delete-account');
    expect(code).toMatch(/select\('user_id, role, joined_at, suspended_at, access_expires_at'\)/);
    expect(code).toMatch(/pickOrgSuccessor\(/);
    expect(code).not.toMatch(/find\(\(m\) => m\.role === 'admin'\)/);
  });
});

describe('SV-3 · le plafond par IP de report-bug ne se contourne pas', () => {
  const req = (h: Record<string, string>) => ({ headers: { get: (n: string) => h[n.toLowerCase()] ?? null } });

  it('cf-connecting-ip (posé par Cloudflare) l emporte sur un x-forwarded-for forgé', () => {
    expect(callerIp(req({ 'x-forwarded-for': '6.6.6.6, 81.2.3.4', 'cf-connecting-ip': '81.2.3.4' }))).toBe('81.2.3.4');
    expect(callerIp(req({ 'x-forwarded-for': ' 9.9.9.9 , 10.0.0.1' }))).toBe('9.9.9.9');
    expect(callerIp(req({}))).toBe('unknown');
  });

  it('report-bug borne les anonymes ENSEMBLE, après validation, sans toucher aux comptes connectés', () => {
    const helper = codeOnly(read('supabase/functions/_shared/rate-limit.ts'));
    expect(helper).toMatch(/anonymous:\s*\{\s*limit:\s*\d+,\s*window:\s*'1 day'\s*\}/);
    const code = fn('report-bug');
    const ip = code.indexOf("domain: 'report-bug:ip'");
    const anon = code.indexOf("domain: 'report-bug:anonymous'");
    expect(ip).toBeGreaterThan(0);
    // Après la validation du corps et la résolution de l'auteur : une requête
    // invalide ne vide pas le seau commun.
    expect(anon).toBeGreaterThan(code.lastIndexOf("error: 'invalid_attachment'"));
    expect(anon).toBeGreaterThan(code.indexOf('auth.getUser()'));
    // Alternative au seau du compte : un compte connecté n'y puise jamais.
    expect(code.slice(code.indexOf("domain: 'report-bug:account'") - 200, anon)).toMatch(/reporterEmail\s*\?/);
    // Et un plafond de TOUTE la fonction, après le seau propre, sur les deux
    // chemins : des comptes créés en série ne le multiplient pas (G-2).
    expect(helper).toMatch(/global:\s*\{\s*limit:\s*\d+,\s*window:\s*'1 day'\s*\}/);
    const global = code.indexOf("domain: 'report-bug:global'");
    expect(global).toBeGreaterThan(anon);
    expect(code.slice(anon, global)).not.toMatch(/consumeRateLimits\(/);
  });
});

describe('SV-4 · stripe-create-checkout fermée tant que le premium perso est coupé', () => {
  const code = fn('stripe-create-checkout');

  it('son interrupteur suit PREMIUM_ENFORCED', () => {
    const m = code.match(/const PERSONAL_CHECKOUT_ENABLED\s*=\s*(true|false)/);
    expect(m, 'PERSONAL_CHECKOUT_ENABLED introuvable').not.toBeNull();
    expect(m?.[1] === 'true').toBe(PREMIUM_ENFORCED);
  });

  it('refuse AVANT toute lecture en base et tout appel Stripe, APRÈS le 401', () => {
    const refus = code.indexOf('if (!PERSONAL_CHECKOUT_ENABLED)');
    expect(refus).toBeGreaterThan(code.indexOf('auth.getUser()'));
    expect(refus).toBeLessThan(code.indexOf('new Stripe('));
    expect(refus).toBeLessThan(code.indexOf(".from('subscriptions')"));
  });
});

describe('SV-5 · le nom d organisation est échappé dans l avis L215-1', () => {
  it('aucune balise du nom n arrive dans le HTML, le texte reste lisible', () => {
    const mail = renewalNoticeMail(
      { org_name: 'Acme <a href="https://x.test">payez ici</a>', period_end: '2026-11-30' },
      'https://thecosmo.app',
    );
    // Le gabarit émet ses propres liens (Gérer, Résilier) : ce qui est interdit,
    // c'est le lien INJECTÉ par le nom d'organisation.
    expect(mail.html).not.toContain('<a href="https://x.test">');
    const hrefs = [...mail.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h.startsWith('https://thecosmo.app/')).toBe(true);
    expect(mail.html).toContain('&lt;a href=&quot;https://x.test&quot;&gt;');
    expect(mail.text).toContain('« Acme <a href="https://x.test">payez ici</a> »');
    expect(mail.subject).toBe('Votre abonnement COSMO sera renouvelé le 30/11/2026');
    expect(mail.text).toContain('https://thecosmo.app/entreprise?tab=billing');
  });

  it('renewal-notice construit son courriel par le module pur', () => {
    const code = fn('renewal-notice');
    expect(code).toContain('renewalNoticeMail(org, APP_URL)');
    expect(code).not.toMatch(/<p style="margin:0 0 8px">\$\{l\}<\/p>/);
  });
});

describe('SV-6 · stripe-webhook échoue FERMÉ et BRUYANT sans son secret', () => {
  it('503 et alerte avant la vérification de signature', () => {
    const code = fn('stripe-webhook');
    const garde = code.indexOf('if (!WEBHOOK_SECRET)');
    expect(garde).toBeGreaterThan(0);
    expect(garde).toBeLessThan(code.indexOf('constructEventAsync('));
    expect(code.slice(garde, garde + 400)).toMatch(/opsAlert\([\s\S]*status: 503/);
    expect(code).not.toMatch(/Deno\.env\.get\('STRIPE_WEBHOOK_SECRET'\)\s*\?\?\s*''/);
  });
});

describe('SV-7 · org-webhook-dispatch ne remet pas le compteur d échecs à zéro sur panne de lecture', () => {
  it('la lecture de failure_count regarde son erreur', () => {
    const code = fn('org-webhook-dispatch');
    expect(code).toMatch(/const \{ data: w, error: wError \} = await admin\.from\('org_webhooks'\)/);
    expect(code).toMatch(/if \(wError\)/);
  });
});

// ── Effacement de compte, checkout d'organisation, file des webhooks ──
// Mêmes règles : modules purs exécutés, points d'entrée lus sur leur source.
const entry = (name: string) => read(`supabase/functions/${name}/index.ts`);

describe('stopSubscription', () => {
  const api = (status: string | Error) => {
    const cancel = vi.fn(async () => ({}));
    const retrieve = vi.fn(async () => {
      if (status instanceof Error) throw status;
      return { status };
    });
    return { retrieve, cancel } satisfies StripeSubscriptions;
  };

  it('résilie tout abonnement encore vivant, impayé compris', async () => {
    for (const s of ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused']) {
      const a = api(s);
      await stopSubscription(a, 'sub_1');
      expect(a.cancel, s).toHaveBeenCalledWith('sub_1');
    }
  });

  it('est rejouable : déjà terminé ou inconnu de Stripe, rien à faire', async () => {
    for (const s of ['canceled', 'incomplete_expired', Object.assign(new Error('x'), { code: 'resource_missing' })]) {
      const a = api(s);
      await stopSubscription(a, 'sub_1');
      expect(a.cancel).not.toHaveBeenCalled();
    }
  });

  it('une panne Stripe remonte, elle ne vaut jamais « résilié »', async () => {
    await expect(stopSubscription(api(new Error('timeout')), 'sub_1')).rejects.toThrow('timeout');
    const a = api('active');
    a.cancel.mockRejectedValueOnce(new Error('panne'));
    await expect(stopSubscription(a, 'sub_1')).rejects.toThrow('panne');
  });
});

describe('delete-account : aucun abonnement ne survit au compte', () => {
  const src = entry('delete-account');

  it('résilie avant de supprimer quoi que ce soit chez l organisation ou le compte', () => {
    const personal = src.indexOf("stopBilling('subscriptions'");
    const org = src.indexOf("stopBilling('org_subscriptions'");
    expect(personal).toBeGreaterThan(0);
    expect(org).toBeGreaterThan(0);
    expect(personal).toBeLessThan(src.indexOf('for (const table of USER_OWNED_TABLES)'));
    expect(org).toBeLessThan(src.indexOf('auth.admin.deleteUser(userId)'));
  });

  it('un arrêt raté garde l identifiant Stripe, donc la reprise reste possible', () => {
    expect(src).toMatch(/table === 'subscriptions' && failedTables\.includes\('stripe:subscriptions'\)\) continue/);
    expect(src).toMatch(/failedTables\.push\(`stripe:\$\{table\}`\)/);
  });
});

describe('removeFolder', () => {
  it('vide le dossier entier, sous-dossiers compris', async () => {
    const files = new Set(['u1/avatar.jpg', 'u1/autre.png', 'u1/sub/deep.jpg', 'u2/avatar.jpg']);
    const bucket: StorageBucket = {
      list: async (path) => {
        const names = new Map<string, string | null>();
        for (const f of files) {
          if (!f.startsWith(`${path}/`)) continue;
          const [head, ...rest] = f.slice(path.length + 1).split('/');
          names.set(head, rest.length ? null : 'id');
        }
        return { data: [...names].map(([name, id]) => ({ name, id })), error: null };
      },
      remove: async (paths) => {
        paths.forEach((p) => files.delete(p));
        return { error: null };
      },
    };
    expect(await removeFolder(bucket, 'u1')).toBeNull();
    expect([...files]).toEqual(['u2/avatar.jpg']);
    expect(await removeFolder(bucket, 'u1')).toBeNull();
  });

  it('rend l erreur de lecture comme celle de suppression', async () => {
    const boom = { message: 'panne' };
    expect(await removeFolder({ list: async () => ({ data: null, error: boom }), remove: async () => ({ error: null }) }, 'u1')).toBe(boom);
    expect(await removeFolder({
      list: async () => ({ data: [{ name: 'a.jpg', id: 'x' }], error: null }),
      remove: async () => ({ error: boom }),
    }, 'u1')).toBe(boom);
  });

  it('delete-account l utilise pour les avatars', () => {
    expect(entry('delete-account')).toMatch(/removeFolder\(supabaseAdmin\.storage\.from\('avatars'\), userId\)/);
  });
});

describe('planCheckout', () => {
  const want = { tier_key: 't10', billing_interval: 'monthly', payer_uid: 'u1', price_id: 'p1' };
  const s = (id: string, status: string, metadata: Record<string, string> = want): CheckoutSessionLike =>
    ({ id, status, url: status === 'open' ? `https://pay/${id}` : null, metadata });

  it('rend la session ouverte identique (double clic, retour arrière)', () => {
    expect(planCheckout([s('cs_1', 'open')], want)).toMatchObject({ reuseUrl: 'https://pay/cs_1', expire: [] });
  });

  it('une session payée ou expirée n est jamais resservie, et change la clé', () => {
    const first = planCheckout([], want);
    const again = planCheckout([s('cs_1', 'complete')], want);
    expect(again.reuseUrl).toBeNull();
    expect(again.keySeed).not.toBe(first.keySeed);
    expect(planCheckout([s('cs_2', 'expired'), s('cs_1', 'complete')], want).keySeed).not.toBe(again.keySeed);
  });

  it('deux appels simultanés gardent la même clé', () => {
    expect(planCheckout([s('cs_1', 'complete')], want).keySeed).toBe(planCheckout([s('cs_1', 'complete')], want).keySeed);
  });

  it('change de palier, de payeur ou de prix : l ancienne session ouverte se ferme', () => {
    for (const other of [{ tier_key: 't20' }, { payer_uid: 'u2' }, { price_id: 'p0' }, { billing_interval: 'yearly' }]) {
      expect(planCheckout([s('cs_1', 'open', { ...want, ...other })], want)).toMatchObject({ reuseUrl: null, expire: ['cs_1'] });
    }
  });

  it('stripe-org-checkout passe par ce plan et relit les abonnements vivants chez Stripe', () => {
    const src = entry('stripe-org-checkout');
    expect(src).toContain('planCheckout(');
    expect(src).toMatch(/subscriptions\.list\(\{ customer: customerId/);
    expect(src).toContain('checkout.sessions.expire(');
    expect(src).not.toContain('dayKey');
  });
});

describe('createDispatchGate : une cible muette ne retient pas les autres', () => {
  it('après deux silences de suite, le webhook attend le passage suivant', () => {
    const gate = createDispatchGate(0, 60_000);
    expect(gate.next('mort', 0)).toBe('send');
    gate.record('mort', null);
    expect(gate.next('mort', 0)).toBe('send');
    gate.record('mort', null);
    expect(gate.next('mort', 0)).toBe('skip');
    expect(gate.next('vivant', 0)).toBe('send');
  });

  it('une réponse, même en erreur, remet le compte à zéro', () => {
    const gate = createDispatchGate(0, 60_000);
    gate.record('w', null);
    gate.record('w', 500);
    gate.record('w', null);
    expect(gate.next('w', 0)).toBe('send');
  });

  it('s arrête au budget de temps, pour que le suivi des échecs soit écrit', () => {
    const gate = createDispatchGate(1_000, 60_000);
    expect(gate.next('w', 60_999)).toBe('send');
    expect(gate.next('w', 61_000)).toBe('stop');
  });

  it('org-webhook-dispatch passe par cette garde avant chaque envoi', () => {
    const src = entry('org-webhook-dispatch');
    expect(src.indexOf('gate.next(d.webhook_id')).toBeGreaterThan(0);
    expect(src.indexOf('gate.next(d.webhook_id')).toBeLessThan(src.indexOf('await fetch(d.url'));
    expect(src).toContain('gate.record(d.webhook_id, status)');
  });
});

const FUNCTIONS_ROOT = 'supabase/functions';

describe('sameSecret (SV-10)', () => {
  it('accepte le secret exact, accents compris', () => {
    expect(sameSecret('abc123', 'abc123')).toBe(true);
    expect(sameSecret('clé-é', 'clé-é')).toBe(true);
  });

  it('refuse un préfixe, une suite, une différence et une absence', () => {
    expect(sameSecret('abc12', 'abc123')).toBe(false);
    expect(sameSecret('abc1234', 'abc123')).toBe(false);
    expect(sameSecret('abc124', 'abc123')).toBe(false);
    expect(sameSecret('', 'abc123')).toBe(false);
    expect(sameSecret(null, 'abc123')).toBe(false);
  });

  it('échec fermé : un secret attendu absent ou vide refuse tout', () => {
    expect(sameSecret('', '')).toBe(false);
    expect(sameSecret('x', undefined)).toBe(false);
  });
});

describe('aucune fonction ne compare un secret par `===` ou `!==`', () => {
  const functions = readdirSync(FUNCTIONS_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== '_shared')
    .map((d) => ({ slug: d.name, src: readFileSync(`${FUNCTIONS_ROOT}/${d.name}/index.ts`, 'utf8') }));

  it('le parcours voit les fonctions planifiées', () => {
    expect(functions.filter((f) => f.src.includes('x-cron-secret')).length).toBeGreaterThanOrEqual(6);
  });

  it.each(functions.map((f) => [f.slug, f.src] as const))('%s', (_slug, src) => {
    expect(src).not.toMatch(/[!=]==\s*CRON_SECRET/);
    if (src.includes("headers.get('x-cron-secret')")) expect(src).toContain('sameSecret(');
  });
});
