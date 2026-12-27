// src/components/org-guide/guide-runner.ts
import type { GuideStep } from './guide-types';

export interface GuideRunDeps {
  reducedMotion: boolean;
  /** Élément portant `data-guide-id="<id>"`, ou null. */
  find: (id: string) => HTMLElement | null;
  navigate: (section: string) => void;
  moveCursor: (target: HTMLElement) => Promise<void>;
  /** Vrai clic : uniquement sur des éléments qui OUVRENT (garde de scénarios). */
  click: (target: HTMLElement) => void;
  showBubble: (key: string | null, target: HTMLElement | null) => void;
  onStep: (index: number, total: number) => void;
}

export type GuideRunResult =
  | { status: 'completed' }
  | { status: 'quit' }
  | { status: 'missing'; target: string }
  | { status: 'empty'; emptyKey: string };

const POLL_MS = 100;
const TARGET_TIMEOUT_MS = 3000;
/** Une étape `optional` ou `goto` attend moins : son absence est un cas prévu. */
const OPTIONAL_TIMEOUT_MS = 1000;
/** L'écran qu'on vient d'ouvrir charge son code : sur un appareil lent, 3 s ne suffisent pas. */
const AFTER_GOTO_TIMEOUT_MS = 8000;
const FIELD_DWELL_MS = 4200;
const STEP_GAP_MS = 1100;

/** Attente de la cible d'une étape, selon ce qui la précède. */
const timeoutFor = (step: GuideStep<string>, previous?: GuideStep<string>): number => {
  if (step.kind === 'goto' || (step.kind === 'click' && step.optional === true)) return OPTIONAL_TIMEOUT_MS;
  return previous?.kind === 'goto' ? AFTER_GOTO_TIMEOUT_MS : TARGET_TIMEOUT_MS;
};

class Quit extends Error {}

export const createGuideRun = (steps: GuideStep<string>[], deps: GuideRunDeps) => {
  let quitted = false;
  let paused = false;
  let skipDwell: (() => void) | null = null;
  const resumeWaiters: (() => void)[] = [];

  const gate = async () => {
    if (quitted) throw new Quit();
    while (paused) {
      await new Promise<void>((r) => resumeWaiters.push(r));
      if (quitted) throw new Quit();
    }
  };

  const sleep = async (ms: number, skippable = false) => {
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      if (skippable) skipDwell = () => { clearTimeout(t); resolve(); };
    });
    skipDwell = null;
    await gate();
  };

  const waitFor = async (id: string, timeout = TARGET_TIMEOUT_MS): Promise<HTMLElement | null> => {
    for (let waited = 0; waited <= timeout; waited += POLL_MS) {
      await gate();
      const found = deps.find(id);
      if (found) return found;
      await sleep(POLL_MS);
    }
    return null;
  };

  /** Cible introuvable : la fin de la démo, ou `null` pour passer à la suite. */
  const onMissing = (step: GuideStep<string>, id: string): GuideRunResult | null => {
    // Mobile, ou barre sans cette entrée : aucun lien à montrer, on ouvre l'écran.
    if (step.kind === 'goto') { deps.navigate(step.section); return null; }
    if (step.kind === 'click' && step.optional) return null;
    if ((step.kind === 'click' || step.kind === 'field') && step.emptyKey) return { status: 'empty', emptyKey: step.emptyKey };
    return { status: 'missing', target: id };
  };

  /** Le geste de l'étape sur sa cible ; rend la fin de la démo s'il n'y a rien à choisir. */
  const perform = async (step: Exclude<GuideStep<string>, { kind: 'handoff' }>, target: HTMLElement): Promise<GuideRunResult | null> => {
    if (step.kind === 'goto') { deps.navigate(step.section); return null; }
    if (step.kind === 'field') { deps.showBubble(step.bubbleKey, target); await sleep(FIELD_DWELL_MS, true); return null; }
    let clicked = target;
    if (step.kind === 'pick-first') {
      const first = target.querySelector<HTMLElement>('[data-guide-item]');
      if (!first) return { status: 'empty', emptyKey: step.emptyKey };
      await deps.moveCursor(first);
      clicked = first;
    }
    deps.click(clicked);
    if (step.bubbleKey) deps.showBubble(step.bubbleKey, clicked);
    return null;
  };

  const run = async (): Promise<GuideRunResult> => {
    try {
      for (let i = 0; i < steps.length; i++) {
        await gate();
        const step = steps[i];
        deps.onStep(i, steps.length);
        if (step.kind === 'handoff') { deps.showBubble(step.bubbleKey, null); continue; }
        if (step.kind === 'click' && step.unless && deps.find(step.unless)) continue;
        const id = step.kind === 'goto' ? step.via : step.target;
        const target = await waitFor(id, timeoutFor(step, steps[i - 1]));
        if (!target) {
          const end = onMissing(step, id);
          if (end) return end;
          if (step.kind === 'goto') await sleep(STEP_GAP_MS);
          continue;
        }
        await deps.moveCursor(target);
        await gate();
        const end = await perform(step, target);
        if (end) return end;
        if (i < steps.length - 1) await sleep(STEP_GAP_MS);
      }
      return { status: 'completed' };
    } catch (e) {
      if (e instanceof Quit) return { status: 'quit' };
      throw e;
    }
  };

  return {
    start: run,
    pause: () => { paused = true; },
    resume: () => { paused = false; resumeWaiters.splice(0).forEach((r) => r()); },
    /** Passe la bulle en cours (étape `field`). */
    skip: () => { skipDwell?.(); },
    quit: () => { quitted = true; skipDwell?.(); resumeWaiters.splice(0).forEach((r) => r()); },
  };
};
