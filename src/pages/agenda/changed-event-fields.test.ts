import { describe, it, expect } from 'vitest';
import { changedEventFields } from './useAgendaEventActions';
import type { CalendarEvent } from '@/modules/events';

const OPENED = {
  id: 'e1', title: 'Point', start: '2026-12-23T09:00:20.000+00:00', end: '2026-12-23T10:00:00.000+00:00',
  color: '#111111', recurrence: 'none', recurrenceDays: [], isPrivate: true,
} as CalendarEvent;
const FORM = {
  title: 'Point', start: '2026-12-23T09:00:00.000Z', end: '2026-12-23T10:00:00.000Z',
  color: '#111111', notes: '', recurrence: 'none' as const, recurrenceDays: [], isPrivate: true,
};

describe('changedEventFields', () => {
  it('ne renvoie pas les horaires quand seul le titre change', () => {
    expect(changedEventFields(OPENED, { ...FORM, title: 'Point équipe' })).toEqual({ title: 'Point équipe' });
  });
  it('des notes effacées partent vides', () => {
    expect(changedEventFields({ ...OPENED, notes: 'Salle 2' }, FORM)).toEqual({ notes: '' });
  });
  it('rien de modifié : rien à écrire', () => {
    expect(changedEventFields(OPENED, FORM)).toEqual({});
  });
});
