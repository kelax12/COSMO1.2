import { describe, expect, it } from 'vitest';
import { buildPublicShareUrl, linkedInShareUrl, madeWithCosmoUrl, xShareUrl } from './share-urls';
import { shouldShowWeeklyReminder, weeklyReminderKey } from '@/components/weekly-report-reminder';

describe('liens de partage', () => {
  const url = buildPublicShareUrl('https://thecosmo.app', 'abc', '/en');

  it('construit la page publique avec le préfixe de langue', () => {
    expect(url).toBe('https://thecosmo.app/en/hebdo/abc');
  });

  it('encode le lien pour X et LinkedIn', () => {
    expect(xShareUrl(url, 'Ma semaine & co')).toBe(
      'https://twitter.com/intent/tweet?text=Ma+semaine+%26+co&url=https%3A%2F%2Fthecosmo.app%2Fen%2Fhebdo%2Fabc',
    );
    expect(linkedInShareUrl(url)).toContain('url=https%3A%2F%2Fthecosmo.app%2Fen%2Fhebdo%2Fabc');
  });

  it('le lien « Fait avec Cosmo » pointe vers thecosmo.app', () => {
    expect(new URL(madeWithCosmoUrl()).host).toBe('thecosmo.app');
  });
});

describe('rappel du dimanche', () => {
  const sunday = new Date(2026, 10, 29, 9);
  it('se montre le dimanche, une fois', () => {
    expect(shouldShowWeeklyReminder(sunday, null)).toBe(true);
    expect(shouldShowWeeklyReminder(sunday, weeklyReminderKey(sunday))).toBe(false);
  });
  it('ne se montre pas un autre jour', () => {
    expect(shouldShowWeeklyReminder(new Date(2026, 10, 28, 9), null)).toBe(false);
  });
});
