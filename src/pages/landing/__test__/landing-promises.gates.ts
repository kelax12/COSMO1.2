// Promesses CONDITIONNÉES : une fonction codée mais masquée ne se vend pas.
// Tant que les preuves d'une porte échouent, son motif est interdit dans tous
// les textes du parcours entreprise (fr, en, hr, prérendu, SEO).
import type { PromiseProof } from './landing-promises.types';

export interface GatedPromise {
  id: string;
  pattern: RegExp;
  proofs: PromiseProof[];
}

const SECTIONS = 'src/components/organization/org-sections.ts';
const REGLAGES = 'src/components/organization/OrgSettingsSection.tsx';

export const GATED_PROMISES: GatedPromise[] = [
  {
    id: 'organigramme',
    pattern: /organigramme|organigram|org chart|pyramide manag|management pyramid|upravljačka piramida/i,
    proofs: [{ file: SECTIONS, visibleSection: 'pyramid' }],
  },
  {
    id: 'droits-hierarchiques',
    pattern: /sous-arbre|périmètre managérial|sa hiérarchie|hiérarchie réelle|subtree|management (scope|chain)|real hierarchy|hijerarhije|nadređen/i,
    proofs: [{ file: SECTIONS, visibleSection: 'pyramid' }],
  },
  {
    id: 'automatisations',
    pattern: /automatisations?\b|\bautomations?\b|relances (partent|automatiques)|automatic reminders|automatski podsjetnici/i,
    proofs: [{ file: REGLAGES, flagOn: 'SHOW_AUTOMATIONS_INTEGRATIONS' }],
  },
  {
    id: 'slack-webhooks',
    pattern: /slack|webhook/i,
    proofs: [{ file: REGLAGES, flagOn: 'SHOW_AUTOMATIONS_INTEGRATIONS' }],
  },
  {
    id: 'duplication-projet',
    pattern: /dupliqu(er|ez) (un |le |vos )?projets?|duplication de projet|duplicate (a |your )?projects?|dupliciraj/i,
    proofs: [{ file: 'src/components/organization/ProjectDetailPage.tsx', flagOn: 'DUPLICATE_ENABLED' }],
  },
  {
    id: 'modeles-projet',
    pattern: /modèles? de projets?|project templates?|predlošci projekata/i,
    proofs: [{ file: 'src/components/organization/projectTemplatesFlag.ts', flagOn: 'SAVE_AS_TEMPLATE_ENABLED' }],
  },
  {
    // Assistant de mise en place supprimé du produit : le fichier n'existe plus.
    id: 'assistant-demarrage',
    pattern: /assistant de (démarrage|mise en place)|setup (wizard|assistant)|čarobnjak za postavljanje/i,
    proofs: [{ file: 'src/components/onboarding/enterprise/OrgSetupWizard.tsx' }],
  },
  {
    id: 'statistiques',
    pattern: /statisti(que|c|k)/i,
    proofs: [{ file: SECTIONS, visibleSection: 'stats' }],
  },
];
