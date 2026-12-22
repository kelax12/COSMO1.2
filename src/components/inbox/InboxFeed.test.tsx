// @vitest-environment jsdom
//
// Liste de la boîte : groupes « Nouveau » / « Plus tôt » selon la dernière
// ouverture, pastille d'espace d'une mention, « Tout accepter » limité aux
// lignes qui demandent une décision, réponse au clavier (A / R).
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import InboxFeed from './InboxFeed';
import type { InboxFeedItem } from './feed';

const item = (key: string, at: string, extra: Partial<InboxFeedItem> = {}): InboxFeedItem => ({
  key,
  source: 'friends',
  at,
  actor: `Personne ${key}`,
  verb: 'veut vous ajouter en ami',
  primary: { label: 'Accepter', aria: `Accepter ${key}` },
  secondary: { label: 'Refuser', aria: `Refuser ${key}` },
  doneMessage: () => 'ok',
  respond: vi.fn(),
  ...extra,
});

const SEEN = Date.parse('2026-12-10T00:00:00Z');
const NEW = '2026-12-15T00:00:00Z';
const OLD = '2026-12-01T00:00:00Z';

describe('InboxFeed', () => {
  it('range les éléments arrivés après la dernière ouverture dans « Nouveau »', async () => {
    render(<InboxFeed items={[item('a', NEW), item('b', OLD)]} seenAt={SEEN} onRespond={vi.fn()} />);
    const groups = await screen.findAllByRole('region');
    expect(groups).toHaveLength(2);
    expect(within(groups[0]).getByText('Personne a')).toBeTruthy();
    expect(within(groups[1]).getByText('Personne b')).toBeTruthy();
  });

  it('témoin : jamais ouverte, tout est nouveau', async () => {
    render(<InboxFeed items={[item('a', NEW), item('b', OLD)]} seenAt={null} onRespond={vi.fn()} />);
    expect(await screen.findAllByRole('region')).toHaveLength(1);
  });

  it('affiche la pastille d’espace d’une mention', async () => {
    const mention = item('m', NEW, { source: 'org', badge: 'Acme', testId: 'inbox-mention', secondary: undefined });
    render(<InboxFeed items={[mention]} seenAt={null} onRespond={vi.fn()} />);
    expect((await screen.findByTestId('inbox-mention-space')).textContent).toBe('Acme');
  });

  it('une mention ouvre son endroit et referme la boîte ; le bouton ne navigue pas', () => {
    const open = vi.fn(); const onNavigate = vi.fn(); const onRespond = vi.fn();
    render(<InboxFeed items={[item('m', NEW, { source: 'org', open, secondary: undefined })]} seenAt={null} onRespond={onRespond} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Accepter m' }));
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Personne m/ }));
    expect(open).toHaveBeenCalledOnce();
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('photo de profil quand elle existe, initiales sinon', () => {
    render(<InboxFeed items={[item('a', NEW, { avatar: 'https://x.test/a.png' }), item('b', NEW)]} seenAt={null} onRespond={vi.fn()} />);
    expect(document.querySelectorAll('img')).toHaveLength(1);
  });

  it('« Tout accepter » ne prend que les lignes à décision', () => {
    const onRespond = vi.fn();
    const ack = item('r', NEW, { source: 'org', secondary: undefined });
    render(<InboxFeed items={[item('a', NEW), item('b', NEW), ack]} seenAt={null} onRespond={onRespond} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tout accepter' }));
    expect(onRespond.mock.calls[0][0].map((b: { item: InboxFeedItem }) => b.item.key)).toEqual(['a', 'b']);
  });

  it('témoin : jamais d’acceptation groupée pour l’entreprise', () => {
    const org = (k: string) => item(k, NEW, { source: 'org' });
    render(<InboxFeed items={[org('j1'), org('j2')]} seenAt={null} onRespond={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Tout accepter' })).toBeNull();
  });

  it('répond au clavier : R sur la ligne focalisée refuse', () => {
    const onRespond = vi.fn();
    const { container } = render(<InboxFeed items={[item('a', NEW), item('b', OLD)]} seenAt={SEEN} onRespond={onRespond} />);
    const rows = container.querySelectorAll<HTMLElement>('[data-inbox-row]');
    rows[1].focus();
    fireEvent.keyDown(rows[1], { key: 'r' });
    expect(onRespond).toHaveBeenCalledWith([{ item: expect.objectContaining({ key: 'b' }), accept: false }]);
  });
});
