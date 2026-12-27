// ═══════════════════════════════════════════════════════════════════
// guide/primitives — atomes présentationnels + nav + schémas SEO de GuidePage.
// Extraits verbatim de GuidePage.tsx (god-component refactor). Purement
// présentationnel/statique, aucun état de page.
// ═══════════════════════════════════════════════════════════════════
import React, { useEffect } from 'react';
import { currentInLanguage } from '@/lib/useSeoMeta';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import {
  CheckSquare, Calendar, BarChart2,
  Rocket, Lightbulb, CircleDot, List, Building2,
} from 'lucide-react';
import { HabitIcon, OkrIcon } from '@/components/icons/cosmo-icons';

// ─── Types ────────────────────────────────────────────────────────────
export type SectionId = 'demarrage' | 'taches' | 'listes' | 'agenda' | 'habitudes' | 'okr' | 'statistiques' | 'entreprise';

interface NavItem {
  id: SectionId;
  /** Clé du catalogue `guide`, résolue au rendu — cf. NAV_ITEMS. */
  labelKey: KeyOf<'guide'>;
  icon: React.ReactNode;
  color: string;
}

// Couleurs identiques à Layout.tsx (CHART_COLORS + hoverColor)
//
// Les libellés sont des CLÉS : cette constante est évaluée au premier import,
// y écrire « Prise en main » figerait le sommaire en français pour toute la
// session. Les `id` restent en français — ce sont les ancres `#taches` des URL
// partagées et indexées, les changer casserait les liens existants.
export const NAV_ITEMS: NavItem[] = [
  { id: 'demarrage',    labelKey: 'nav.demarrage',    icon: <Rocket size={16} />,      color: '#94a3b8' },
  { id: 'taches',       labelKey: 'nav.taches',       icon: <CheckSquare size={16} />, color: '#3b82f6' },
  { id: 'listes',       labelKey: 'nav.listes',       icon: <List size={16} />,        color: '#3b82f6' },
  { id: 'agenda',       labelKey: 'nav.agenda',       icon: <Calendar size={16} />,    color: '#ef4444' },
  { id: 'habitudes',    labelKey: 'nav.habitudes',    icon: <HabitIcon size={16} />,      color: '#eab308' },
  { id: 'okr',          labelKey: 'nav.okr',          icon: <OkrIcon size={16} />,      color: '#22c55e' },
  { id: 'statistiques', labelKey: 'nav.statistiques', icon: <BarChart2 size={16} />,   color: '#8b5cf6' },
  { id: 'entreprise',   labelKey: 'nav.entreprise',   icon: <Building2 size={16} />,   color: '#6366f1' },
];

// ─── Sub-components ───────────────────────────────────────────────────

export const Tip: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  // Maquette 373 : sur mobile, sans ampoule ni fond bleu.
  <div className="flex gap-3 bg-[rgb(var(--color-accent-solid))]/10 border border-[rgb(var(--color-accent-solid))]/20 max-md:bg-transparent max-md:border-[rgb(var(--color-border))] rounded-xl p-4 mt-6">
    <Lightbulb size={16} className="max-md:hidden text-[rgb(var(--color-accent))] shrink-0 mt-0.5" />
    <p className="text-sm text-[rgb(var(--color-text-primary))] leading-relaxed">{children}</p>
  </div>
);

export const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex gap-3 bg-[rgb(var(--color-hover))] border border-[rgb(var(--color-border))] rounded-xl p-4 mt-4">
    <CircleDot size={15} className="text-[rgb(var(--color-text-muted))] shrink-0 mt-0.5" />
    <p className="text-sm text-[rgb(var(--color-text-secondary))] leading-relaxed">{children}</p>
  </div>
);

export const Step: React.FC<{ n: number; title: string; children: React.ReactNode }> = ({ n, title, children }) => (
  <div className="flex gap-4">
    {/* Maquette 371 : étapes numérotées en gris sur mobile. */}
    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[rgb(var(--color-accent-solid))] max-md:bg-transparent max-md:border max-md:border-[rgb(var(--color-border-strong))] flex items-center justify-center text-xs font-bold max-md:font-medium text-[rgb(var(--color-accent-solid-foreground))] max-md:text-[rgb(var(--color-text-secondary))] mt-0.5">
      {n}
    </div>
    <div>
      <h3 className="font-semibold text-[rgb(var(--color-text-primary))] mb-1 text-base">{title}</h3>
      <p className="text-sm text-[rgb(var(--color-text-secondary))] leading-relaxed">{children}</p>
    </div>
  </div>
);

export const FeatureRow: React.FC<{ icon: React.ReactNode; label: string; desc: string }> = ({ icon, label, desc }) => (
  <div className="flex items-start gap-3 py-3 border-b border-[rgb(var(--color-border-muted))] last:border-0">
    <div className="w-8 h-8 rounded-lg bg-[rgb(var(--color-hover))] flex items-center justify-center shrink-0 text-[rgb(var(--color-text-secondary))]">
      {icon}
    </div>
    <div>
      <p className="text-sm font-medium text-[rgb(var(--color-text-primary))]">{label}</p>
      <p className="text-xs text-[rgb(var(--color-text-secondary))] mt-0.5">{desc}</p>
    </div>
  </div>
);

export const SectionHeader: React.FC<{ id: SectionId; icon: React.ReactNode; color: string; title: string; subtitle: string }> = ({ id, icon, color, title, subtitle }) => (
  <div id={id} className="flex items-start gap-4 mb-8 pt-2">
    <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: color + '20' }}>
      <span style={{ color }}>{icon}</span>
    </div>
    <div>
      <h2 className="text-2xl font-bold text-[rgb(var(--color-text-primary))]">{title}</h2>
      <p className="text-[rgb(var(--color-text-secondary))] mt-1">{subtitle}</p>
    </div>
  </div>
);

// ─── SEO schemas (JSON-LD) ────────────────────────────────────────────

export function useGuideSchemas() {
  // Le schema JSON-LD porte du texte INDEXE : il doit suivre la langue servie,
  // comme les balises meta. Il etait ecrit en dur en francais.
  const { t: guideT } = useT('seo');
  const { t } = useT('guide');
  useEffect(() => {
    // Pages pré-rendues (prerender/) : les schémas sont déjà en statique
    // dans le <head>. Ne pas dupliquer côté client.
    if (document.getElementById('guide-breadcrumb')) return;
    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Cosmo', item: 'https://thecosmo.app/' },
        { '@type': 'ListItem', position: 2, name: t('chrome.heading'), item: 'https://thecosmo.app/guide' },
      ],
    };
    const article = {
      '@context': 'https://schema.org',
      '@type': 'TechArticle',
      headline: guideT('guide.title'),
      description: guideT('guide.articleDescription'),
      url: 'https://thecosmo.app/guide',
      inLanguage: currentInLanguage(),
      datePublished: '2025-01-01',
      dateModified: '2026-10-12',
      author: { '@type': 'Organization', name: 'Cosmo', url: 'https://thecosmo.app' },
      publisher: { '@type': 'Organization', name: 'Cosmo', url: 'https://thecosmo.app' },
      mainEntityOfPage: 'https://thecosmo.app/guide',
      articleSection: [t('nav.demarrage'), t('nav.taches'), t('nav.listes'), t('nav.agenda'), t('nav.habitudes'), t('nav.okr'), t('nav.statistiques'), t('nav.entreprise')],
    };

    const bc = document.createElement('script');
    bc.type = 'application/ld+json';
    bc.id = 'guide-breadcrumb';
    bc.textContent = JSON.stringify(breadcrumb);
    document.head.appendChild(bc);

    const art = document.createElement('script');
    art.type = 'application/ld+json';
    art.id = 'guide-article';
    art.textContent = JSON.stringify(article);
    document.head.appendChild(art);

    return () => {
      document.getElementById('guide-breadcrumb')?.remove();
      document.getElementById('guide-article')?.remove();
    };
  }, [guideT, t]);
}
