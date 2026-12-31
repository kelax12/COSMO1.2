// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ensureNamespaces } from '@/i18n/catalog';
import InboxMobile from './InboxMobile';
import type { InboxFeedItem } from './feed';

const item = (key: string, extra: Partial<InboxFeedItem> = {}): InboxFeedItem => ({
  key, source: 'friends', at: '2026-12-15T00:00:00Z', actor: `Personne ${key}`, verb: 'veut vous ajouter en ami',
  primary: { label: 'Accepter', aria: `Accepter ${key}` }, secondary: { label: 'Refuser', aria: `Refuser ${key}` },
  doneMessage: () => 'ok', respond: vi.fn(), ...extra,
});

function setup(feed: InboxFeedItem[]) {
  const onRespond = vi.fn(); const onClose = vi.fn();
  render(<InboxMobile feed={feed} visible={feed} tab="all" onTab={vi.fn()} seenAt={null} onRespond={onRespond} onClose={onClose} friends={null} managing={false} onManaging={vi.fn()} />);
  return { onRespond, onClose };
}
const headline = () => screen.getByRole('heading', { level: 2 }).textContent;

describe('InboxMobile', () => {
  beforeAll(async () => { await ensureNamespaces(['common', 'overlays', 'tasks'], 'fr'); });

  it('met la première réponse en grand, les autres en dessous', () => {
    setup([item('a'), item('b'), item('c')]);
    expect(headline()).toBe('Personne a veut vous ajouter en ami');
    const next = screen.getByRole('region', { name: 'Ensuite' });
    expect(within(next).getAllByRole('listitem')).toHaveLength(2);
  });

  it('toucher une ligne la met en tête, sans répondre', () => {
    const { onRespond } = setup([item('a'), item('b')]);
    fireEvent.click(screen.getByRole('button', { name: /Personne b/ }));
    expect(headline()).toBe('Personne b veut vous ajouter en ami');
    expect(onRespond).not.toHaveBeenCalled();
  });

  it('chaque bouton répond à SA ligne', () => {
    const { onRespond } = setup([item('a'), item('b')]);
    fireEvent.click(screen.getByRole('button', { name: 'Refuser b' }));
    expect(onRespond).toHaveBeenLastCalledWith([expect.objectContaining({ accept: false, item: expect.objectContaining({ key: 'b' }) })]);
    fireEvent.click(screen.getByRole('button', { name: 'Accepter a' }));
    expect(onRespond).toHaveBeenLastCalledWith([expect.objectContaining({ accept: true, item: expect.objectContaining({ key: 'a' }) })]);
  });

  it('🔴 « Tout accepter » ne fait jamais entrer quelqu’un dans l’entreprise', () => {
    const { onRespond } = setup([item('a'), item('b'), item('c'), item('org', { source: 'org' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Tout accepter' }));
    expect(onRespond.mock.calls[0][0].map((x: { item: InboxFeedItem }) => x.item.key)).toEqual(['b', 'c']);
  });

  it('une mention s’ouvre et referme la boîte', () => {
    const open = vi.fn();
    const { onClose } = setup([item('m', { source: 'org', open, secondary: undefined, badge: 'Acme' })]);
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir' }));
    expect(open).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
