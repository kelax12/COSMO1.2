/** Bloc « Ce qui coince » du PDF : mêmes lignes que l'écran. */

import type { jsPDF } from '@/lib/vendor-pdf';

export interface PdfStuck {
  title: string;
  note: string;
  warning: string | null;
  blocks: {
    title: string;
    value: string;
    detail: string | null;
    items: { text: string; meta: string }[];
    more: string | null;
  }[];
}

type Rgb = [number, number, number];
const INK: Rgb = [24, 24, 27];
const MUTED: Rgb = [113, 113, 122];
const M = 16;
const W = 210 - M * 2;

/** Les outils de dessin du document en cours, et son curseur vertical. */
export interface PdfPen {
  doc: InstanceType<typeof jsPDF>;
  clean: (s: string) => string;
  font: (size: number, bold?: boolean) => void;
  color: (c: Rgb) => void;
  text: (s: string, x: number, y: number, opts?: { align?: 'right' }) => void;
  ensure: (h: number) => void;
  sectionTitle: (s: string) => void;
  getY: () => number;
  setY: (y: number) => void;
}

export const drawStuck = (pen: PdfPen, stuck: PdfStuck | undefined): void => {
  if (!stuck || (stuck.blocks.length === 0 && !stuck.warning)) return;
  const { doc, font, color, text, ensure, getY, setY } = pen;
  const line = (s: string, size: number, c: Rgb, indent = 0) => {
    font(size); color(c);
    const lines = doc.splitTextToSize(pen.clean(s), W - indent) as string[];
    ensure(lines.length * 4.2 + 1);
    doc.text(lines, M + indent, getY());
    setY(getY() + lines.length * 4.2);
  };
  pen.sectionTitle(stuck.title);
  if (stuck.note) line(stuck.note, 8, MUTED);
  setY(getY() + 2);
  for (const b of stuck.blocks) {
    ensure(10);
    font(9.5, true); color(INK);
    text(b.title, M, getY());
    text(b.value, M + W, getY(), { align: 'right' });
    setY(getY() + 4.6);
    if (b.detail) line(b.detail, 8, MUTED);
    for (const i of b.items) line(`${i.text} (${i.meta})`, 9, INK, 4);
    if (b.more) line(b.more, 8, MUTED, 4);
    setY(getY() + 2.5);
  }
  if (stuck.warning) line(stuck.warning, 8, MUTED);
  setY(getY() + 3);
};
