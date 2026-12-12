// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withChunkRetry } from '@/lib/chunk-retry';
import { leavePage, resetLeavingPageForTests } from '@/lib/leave-page';

const original = window.location;
const reload = vi.fn();
const assign = vi.fn();
const interrompu = () => Promise.reject(new TypeError('Importing a module script failed.'));

beforeEach(() => {
  reload.mockClear();
  assign.mockClear();
  sessionStorage.clear();
  resetLeavingPageForTests();
  Object.defineProperty(window, 'location', { value: { ...original, reload, assign }, configurable: true });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { value: original, configurable: true });
});

describe('withChunkRetry et un départ voulu', () => {
  it('recharge une fois sur un chunk périmé quand la page reste', async () => {
    void withChunkRetry(interrompu);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("ne recharge pas une page quittée par leavePage : l'import a été interrompu, pas périmé", async () => {
    leavePage('/en/');
    expect(assign).toHaveBeenCalledWith('/en/');
    void withChunkRetry(interrompu);
    await new Promise((r) => setTimeout(r, 20));
    expect(reload).not.toHaveBeenCalled();
  });
});
