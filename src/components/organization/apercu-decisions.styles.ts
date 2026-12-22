import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';

export const BUTTON = `min-h-9 max-md:min-h-11 inline-flex items-center justify-center gap-1 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${TAP_AREA_44_Y}`;
export const PRIMARY = `${BUTTON} bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:opacity-90`;
export const SECONDARY = `${BUTTON} border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]`;
