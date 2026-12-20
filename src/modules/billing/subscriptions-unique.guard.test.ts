// Garde S-7 : `public.subscriptions` porte au plus une ligne par compte.
//
// Le client (`BillingRepository.createFreeRow`) et les Edge Functions Stripe
// (`upsert(..., { onConflict: 'user_id' })`) supposent une contrainte UNIQUE
// sur `user_id`. Sans elle, l'insert concurrent double la ligne et l'upsert
// échoue en 42P10. Cette garde lit le schéma rejoué (`supabase/schema.sql`,
// régénéré par `contrat-donnees`) et rougit si la contrainte disparaît.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const racine = process.cwd();
const lire = (f: string) => readFileSync(join(racine, f), 'utf8');

describe('subscriptions : une ligne par compte (S-7, mig. 271)', () => {
  it('la migration 271 pose la contrainte UNIQUE (user_id)', () => {
    const mig = lire('supabase/migration/271_subscriptions_user_unique.sql');
    expect(mig).toMatch(/ADD CONSTRAINT subscriptions_user_id_key UNIQUE \(user_id\)/);
  });

  it('le schéma rejoué porte la contrainte', () => {
    const schema = lire('supabase/schema.sql');
    expect(schema).toMatch(/subscriptions_user_id_key UNIQUE \(user_id\)/);
  });

  it('les écritures Edge qui supposent la contrainte sont bien celles-là', () => {
    for (const f of ['supabase/functions/stripe-webhook/index.ts', 'supabase/functions/stripe-create-checkout/index.ts']) {
      expect(lire(f)).toMatch(/onConflict: 'user_id'/);
    }
  });
});
