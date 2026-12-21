import type { Infographic } from "./audience";
import { inkOn, mix, type Palette } from "./palette";
import { wrapText } from "./text-wrap";

const SIZE = 1200;
const M = 80; // outer margin
const CJK_FALLBACK = '"Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", "Noto Sans JP", system-ui, sans-serif';
const WEIGHTS = [400, 600, 700];

/** The page's UI font (Inter via next/font) with CJK fallbacks, as a canvas font-family list. */
export function infographicFont(el: Element) {
  const family = getComputedStyle(el).fontFamily.trim();
  return family ? `${family}, ${CJK_FALLBACK}` : CJK_FALLBACK;
}

/**
 * Resolves once the font's weights are ready. A canvas paints with whatever is
 * loaded at the moment of drawing and never repaints, so drawing before this
 * bakes the fallback font into the image.
 */
export async function loadInfographicFont(family: string, sample: string) {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all(WEIGHTS.map(w => document.fonts.load(`${w} 40px ${family}`, sample).catch(() => []))).catch(() => {});
}

/**
 * Square 1200px infographic in the brand palette and the app's shape language:
 * square cards on a flat down-left block, circles for the brand dot and step
 * numbers. Every block is measured first, so the layout fits the copy instead
 * of fixed slots.
 */
export function drawInfographic(canvas: HTMLCanvasElement, draft: Infographic, brand: string, palette: Palette, family = CJK_FALLBACK) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const { bg, text, accent } = palette;
  const muted = mix(text, bg, 0.28);
  const line = mix(bg, text, 0.16);
  const block = mix(bg, text, 0.1);
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const dot = (color: string, x: number, y: number, r: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  type Copy = { lines: string[]; size: number; lead: number; weight: number; height: number };
  const measure = (value: string, width: number, size: number, lead: number, weight: number, maxLines: number): Copy => {
    ctx.font = `${weight} ${size}px ${family}`;
    const lines = wrapText(value, s => ctx.measureText(s).width, width, maxLines);
    return { lines, size, lead, weight, height: lines.length * lead };
  };
  const paint = (copy: Copy, x: number, y: number, color: string) => {
    ctx.font = `${copy.weight} ${copy.size}px ${family}`;
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    copy.lines.forEach((l, i) => ctx.fillText(l, x, y + i * copy.lead + copy.lead / 2));
  };

  fill(bg, 0, 0, SIZE, SIZE);

  const width = SIZE - M * 2;
  const cardX = M + 10; // leaves room for the block offset on the left
  const cardW = SIZE - M - cardX;
  const textX = cardX + 112;
  const textW = cardW - 112 - 36;
  const tint = mix(bg, accent, 0.08);

  // Measure at the largest scale where everything fits: long copy, and CJK
  // copy that wraps sooner, steps down instead of overflowing.
  const layout = (s: number) => {
    let title = measure(draft.title, width, 64 * s, 74 * s, 700, 2);
    if (title.lines.at(-1)?.endsWith("…")) title = measure(draft.title, width, 54 * s, 64 * s, 700, 3);
    const take = measure(draft.takeaway, width - 72, 31 * s, 43 * s, 600, 3);
    const cards = draft.points.map(p => {
      const heading = measure(p.heading, textW, 34 * s, 42 * s, 700, 2);
      const detail = measure(p.detail, textW, 27 * s, 37 * s, 400, 3);
      return { heading, detail, pad: 28 * s, height: Math.max(heading.height + 8 * s + detail.height + 56 * s, 112) };
    });
    const titleY = M + 40 + 36 * s;
    const top = titleY + title.height + 44 * s;
    const takeH = take.height + 52 * s;
    const takeY = SIZE - M - takeH;
    const room = takeY - 44 * s - top;
    const total = cards.reduce((sum, c) => sum + c.height, 0);
    return { title, take, cards, titleY, top, takeH, takeY, room, total, fits: total + 20 * (cards.length - 1) <= room };
  };
  let L = layout(1);
  for (const s of [0.92, 0.85, 0.78, 0.72]) {
    if (L.fits) break;
    L = layout(s);
  }

  // Header: brand dot + name, then the title.
  dot(accent, M + 11, M + 20, 11);
  paint(measure(brand, width - 40, 30, 40, 600, 1), M + 36, M, text);
  paint(L.title, M, L.titleY, text);

  // Footer: the takeaway on a tinted block with an accent bar.
  fill(tint, M, L.takeY, width, L.takeH);
  fill(accent, M, L.takeY, 8, L.takeH);
  paint(L.take, M + 40, L.takeY + (L.takeH - L.take.height) / 2, text);

  // Points: square cards on a down-left block, spread over the space between.
  const gap = Math.max(20, Math.min(40, (L.room - L.total) / (L.cards.length - 1)));
  let y = L.top + Math.max(0, (L.room - L.total - gap * (L.cards.length - 1)) / 2);
  L.cards.forEach((card, i) => {
    fill(block, cardX - 10, y + 10, cardW, card.height);
    fill(line, cardX, y, cardW, card.height);
    fill(bg, cardX + 2, y + 2, cardW - 4, card.height - 4);
    const cy = y + card.pad + card.heading.lead / 2;
    dot(accent, cardX + 58, cy, 26);
    ctx.font = `700 28px ${family}`;
    ctx.fillStyle = inkOn(accent);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), cardX + 58, cy + 1);
    paint(card.heading, textX, y + card.pad, text);
    paint(card.detail, textX, y + card.pad + card.heading.height + 8 * (card.pad / 28), muted);
    y += card.height + gap;
  });
  return true;
}
