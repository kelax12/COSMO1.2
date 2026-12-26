import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';

export const BUTTON = `min-h-9 inline-flex items-center justify-center gap-1 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 max-md:min-h-10 max-md:rounded-full max-md:border-0 max-md:text-label ${TAP_AREA_44_Y}`;
export const PRIMARY = `${BUTTON} border border-[rgb(var(--color-accent)/0.5)] text-[rgb(var(--color-accent-text))] hover:bg-[rgb(var(--color-accent)/0.08)] max-md:bg-[rgb(var(--color-accent-solid))] max-md:text-[rgb(var(--color-accent-solid-foreground))]`;
export const SECONDARY = `${BUTTON} border border-[rgb(var(--color-border-strong))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))] max-md:bg-[rgb(var(--color-chip-bg))] max-md:text-[rgb(var(--color-text-primary))]`;
