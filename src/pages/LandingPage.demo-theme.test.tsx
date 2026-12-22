// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { THEME_STORAGE_KEY } from '@/lib/theme';
import LandingPage from './LandingPage';

const loginDemo = vi.fn();
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ loginDemo }) }));
vi.mock('@/lib/gsap', () => ({
  gsap: { delayedCall: () => ({ kill: () => {} }) },
  ScrollTrigger: { refresh: () => {} },
  useGSAP: () => {},
}));
vi.mock('@/lib/useSeoMeta', () => ({ useLandingSeoMeta: () => {} }));
vi.mock('./landing/faq-schema', () => ({ useFaqSchema: () => {} }));
vi.mock('./landing/use-active-anchor', () => ({ useActiveAnchor: () => null }));
vi.mock('./landing/use-landing-track', () => ({
  useLandingTrack: () => ({ track: 'entreprise', selectTrack: () => {}, transitionKey: 0 }),
}));
vi.mock('./landing/TrackSwitcher', () => ({ default: () => null }));
vi.mock('./landing/TrackAnchors', () => ({ default: () => null }));
vi.mock('./landing/LandingFooter', () => ({ default: () => null }));
vi.mock('./landing/PersoTrack', () => ({ default: () => null }));
vi.mock('@/components/LoginModal', () => ({ default: () => null }));
vi.mock('./landing/entreprise/EnterpriseTrack', () => ({
  default: ({ onDemo }: { onDemo: () => void }) => (
    <button type="button" onClick={onDemo}>démo entreprise</button>
  ),
}));

describe('démo entreprise', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('s’ouvre en clair même quand la landing a déjà enregistré « gris »', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
    localStorage.setItem(THEME_STORAGE_KEY, 'gris');
    render(<MemoryRouter><LandingPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'démo entreprise' }));

    expect(loginDemo).toHaveBeenCalled();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
