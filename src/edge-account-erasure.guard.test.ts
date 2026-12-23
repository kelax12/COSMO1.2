// ═══════════════════════════════════════════════════════════════════
// Effacement de compte : abonnement Stripe et dossier de stockage.
// Checkout d'organisation : quelle session rendre.
// File des webhooks : une cible muette ne retient pas les autres.
//
// Les décisions vivent dans des modules PURS de `_shared/`, exécutés ici ; les
// points d'entrée Deno, que rien ne lance ici, sont lus sur leur source.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stopSubscription, type StripeSubscriptions } from '../supabase/functions/_shared/stop-subscription';
import { removeFolder, type StorageBucket } from '../supabase/functions/_shared/storage-folder';
import { planCheckout, type CheckoutSessionLike } from '../supabase/functions/_shared/org-checkout-session';
import { createDispatchGate } from '../supabase/functions/_shared/org-integrations';

const read = (name: string) =>
  readFileSync(join(process.cwd(), `supabase/functions/${name}/index.ts`), 'utf8').replace(/\r/g, '');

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
  const src = read('delete-account');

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
    expect(read('delete-account')).toMatch(/removeFolder\(supabaseAdmin\.storage\.from\('avatars'\), userId\)/);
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
    const src = read('stripe-org-checkout');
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
    const src = read('org-webhook-dispatch');
    expect(src.indexOf('gate.next(d.webhook_id')).toBeGreaterThan(0);
    expect(src.indexOf('gate.next(d.webhook_id')).toBeLessThan(src.indexOf('await fetch(d.url'));
    expect(src).toContain('gate.record(d.webhook_id, status)');
  });
});
