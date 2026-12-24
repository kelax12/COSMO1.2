// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import AppearanceTab from './AppearanceTab';
import { MobileThemeList } from './MobileSettingsHome';

describe('AppearanceTab', () => {
  it('n’annonce que les thèmes proposés par le sélecteur', () => {
    localStorage.setItem('theme', 'light');
    render(<AppearanceTab reduced isMobile={false} />);
    expect(screen.getByText('Clair · Gris')).toBeTruthy();
    const themes = screen.getByRole('radiogroup', { name: "Thème de l'interface" });
    expect([...themes.querySelectorAll('[role="radio"]')].map((r) => r.textContent)).toEqual(['Clair', 'Gris']);
  });

  it('ne propose que ces mêmes thèmes sur téléphone', () => {
    localStorage.setItem('theme', 'light');
    const { container } = render(<MobileThemeList />);
    expect([...container.querySelectorAll('[role="radio"]')].map((r) => r.textContent)).toEqual(['Clair', 'Gris']);
  });
});
