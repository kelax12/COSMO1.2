// Démo : la ligne `weekly_shares` vit dans localStorage, l'image en data URL.
// La « page publique » se lit dans le même navigateur (pas de second compte en démo).
import { readJson, writeJsonOrThrow } from '@/lib/safe-json';
import type { IWeeklyShareRepository } from './repository';
import type { PublicWeeklyShare, PublishWeeklyShareInput, WeeklyShareSettings } from './types';
import { WEEKLY_SHARE_STORAGE_KEY } from './constants';
import { sanitizeDisplayName, sanitizeSnapshot } from './report';

const newToken = (): string => crypto.randomUUID();

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export class LocalStorageWeeklyShareRepository implements IWeeklyShareRepository {
  private read(): WeeklyShareSettings | null {
    return readJson<WeeklyShareSettings>(WEEKLY_SHARE_STORAGE_KEY);
  }

  async getMine(): Promise<WeeklyShareSettings | null> {
    return this.read();
  }

  async publish(input: PublishWeeklyShareInput): Promise<WeeklyShareSettings> {
    const current = this.read();
    const next: WeeklyShareSettings = {
      token: current?.token ?? newToken(),
      enabled: true,
      indexable: input.indexable,
      displayName: sanitizeDisplayName(input.displayName),
      weekStart: input.snapshot.weekStart,
      snapshot: input.snapshot,
      imageUrl: input.image ? await blobToDataUrl(input.image) : null,
    };
    writeJsonOrThrow(WEEKLY_SHARE_STORAGE_KEY, next);
    return next;
  }

  async revoke(): Promise<void> {
    const current = this.read();
    if (!current) return;
    writeJsonOrThrow(WEEKLY_SHARE_STORAGE_KEY, {
      ...current,
      token: newToken(),
      enabled: false,
      indexable: false,
      imageUrl: null,
    } satisfies WeeklyShareSettings);
  }

  async getPublic(token: string): Promise<PublicWeeklyShare | null> {
    const row = this.read();
    const snapshot = sanitizeSnapshot(row?.snapshot);
    if (!row || !row.enabled || row.token !== token || !snapshot) return null;
    return {
      displayName: sanitizeDisplayName(row.displayName),
      weekStart: snapshot.weekStart,
      snapshot,
      indexable: row.indexable === true && snapshot.activity > 0,
      imageUrl: row.imageUrl,
    };
  }
}
