// Image 1200 × 630 du tableau d'habitudes de la semaine : sert au partage
// (téléchargement, Instagram) ET d'image OG de la page publique.
// Rendue dans un <canvas> du navigateur : aucune donnée ne part ailleurs.
import type { WeeklySnapshot } from './types';
import { habitRate } from './report';

export interface WeeklyImageLabels {
  title: string;
  /** Initiales des jours, lundi → dimanche. */
  dayInitials: string[];
  habitFallback: (index: number) => string;
  tasksDone: string;
  habitsKept: string;
  footer: string;
}

export const IMAGE_WIDTH = 1200;
export const IMAGE_HEIGHT = 630;

export function drawWeeklyImage(ctx: CanvasRenderingContext2D, s: WeeklySnapshot, l: WeeklyImageLabels): void {
  const W = IMAGE_WIDTH;
  const H = IMAGE_HEIGHT;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(l.title, 60, 48);

  // Chiffres clés à droite.
  const stat = (value: string, label: string, y: number) => {
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 64px system-ui, sans-serif';
    ctx.fillText(value, 860, y);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 24px system-ui, sans-serif';
    ctx.fillText(label, 860, y + 74);
  };
  stat(String(s.tasksCompleted), l.tasksDone, 150);
  stat(`${habitRate(s)} %`, l.habitsKept, 320);

  // Grille des habitudes.
  const rows = s.habits.slice(0, 8);
  const gridX = 300;
  const cell = 52;
  const gap = 10;
  const top = 140;
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  l.dayInitials.forEach((d, i) => {
    ctx.fillText(d, gridX + i * (cell + gap) + cell / 2 - 7, top);
  });
  rows.forEach((row, r) => {
    const y = top + 40 + r * (cell + gap);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 22px system-ui, sans-serif';
    const name = row.name ?? l.habitFallback(r + 1);
    ctx.fillText(name.length > 18 ? `${name.slice(0, 17)}…` : name, 60, y + 14);
    row.days.forEach((done, i) => {
      ctx.fillStyle = done ? row.color : '#1e293b';
      ctx.beginPath();
      ctx.roundRect(gridX + i * (cell + gap), y, cell, cell, 10);
      ctx.fill();
    });
  });

  ctx.fillStyle = '#818cf8';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText(l.footer, 60, H - 70);
}

export async function renderWeeklyImage(s: WeeklySnapshot, l: WeeklyImageLabels): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = IMAGE_WIDTH;
  canvas.height = IMAGE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawWeeklyImage(ctx, s, l);
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
}
