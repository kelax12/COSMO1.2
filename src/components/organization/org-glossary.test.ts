// @vitest-environment jsdom
// La définition d'un rôle ne s'ouvre que sur un geste.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { act, render, screen } from '@testing-library/react';
import { ensureNamespaces } from '@/i18n/catalog';
import { ROLE_TERMS, OBJECT_TERMS } from './org-glossary';
import RoleTerm from './RoleTerm';

describe('RoleTerm', () => {
  beforeAll(async () => { await ensureNamespaces(['org'], 'fr'); });

  it('fermée au montage et au focus programmatique', () => {
    render(createElement(RoleTerm, { term: 'admin', children: 'Admin' }));
    act(() => screen.getByRole('button').focus());
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('glossaire : chaque terme est défini dans les deux langues', () => {
  for (const locale of ['fr', 'en']) {
    it(locale, () => {
      const account = JSON.parse(readFileSync(`src/locales/${locale}/orgAccount.json`, 'utf8'));
      for (const term of [...ROLE_TERMS, ...OBJECT_TERMS]) {
        expect(account.glossary.names[term], term).toBeTruthy();
        expect(account.glossary.defs[term], term).toBeTruthy();
      }
    });
  }
});
