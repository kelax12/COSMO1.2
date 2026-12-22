import { describe, expect, it } from 'vitest';
import { creatableKinds } from './org-create-kinds';

const none = { 'task.create': false, 'project.create': false, 'okr.create': false, 'member.invite': false };

describe('creatableKinds', () => {
  it('tous les droits : tâche, projet, OKR, événement, invitation, dans cet ordre', () => {
    expect(creatableKinds({ 'task.create': true, 'project.create': true, 'okr.create': true, 'member.invite': true }, false))
      .toEqual(['task', 'project', 'okr', 'event', 'invite']);
  });

  it('aucun droit : reste l événement, que chacun peut poser dans son agenda', () => {
    expect(creatableKinds(none, false)).toEqual(['event']);
  });

  it('un droit n ouvre que son entrée', () => {
    expect(creatableKinds({ ...none, 'okr.create': true }, false)).toEqual(['okr', 'event']);
  });

  it('un admin invite toujours', () => {
    expect(creatableKinds(none, true)).toEqual(['event', 'invite']);
  });
});
