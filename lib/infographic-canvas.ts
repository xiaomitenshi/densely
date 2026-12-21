import type { Infographic } from "./audience";
import { contrast, inkOn, mix, type Palette } from "./palette";

const SIZE = 1200;
const font = 'system-ui, "Hiragino Sans", "Yu Gothic", "Noto Sans CJK JP", sans-serif';

export function drawInfographic(canvas: HTMLCanvasElement, draft: Infographic, brand: string, palette: Palette) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const { bg, text, accent } = palette;
  const accentInk = contrast(bg, accent) >= 4.5 ? accent : text;
  const muted = mix(text, bg, 0.23);
  const line = mix(bg, text, 0.20);
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
  };
  const copy = (value: string, x: number, y: number, width: number, size: number, step: number, maxLines: number, color: string, weight = 500) => {
    ctx.font = `${weight} ${size}px ${font}`;
    ctx.fillStyle = color;
    ctx.textBaseline = "top";
    const words = value.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+|\s+/gu) ?? [];
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      if (ctx.measureText(current + word).width <= width) { current += word; continue; }
      if (current.trim()) lines.push(current.trim());
      current = "";
      for (const part of Array.from(word.trimStart())) {
        if (ctx.measureText(current + part).width > width && current) { lines.push(current); current = ""; }
        current += part;
      }
    }
    if (current.trim()) lines.push(current.trim());
    if (lines.length > maxLines) {
      let tail = lines[maxLines - 1];
      while (tail && ctx.measureText(tail + "…").width > width) tail = Array.from(tail).slice(0, -1).join("");
      lines[maxLines - 1] = tail.trimEnd() + "…";
    }
    lines.slice(0, maxLines).forEach((line, i) => ctx.fillText(line, x, y + i * step));
  };
  fill(bg, 0, 0, SIZE, SIZE);
  fill(accent, 0, 0, 1200, 14);
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(88, 83, 12, 0, Math.PI * 2); ctx.fill();
  copy(brand, 116, 63, 995, 36, 44, 1, text, 700);
  copy(draft.title, 74, 144, 1052, 63, 71, 2, text, 750);
  fill(line, 100, 345, 3, 540);
  draft.points.forEach((point, index) => {
    const y = 317 + index * 208;
    fill(mix(bg, text, 0.14), 159, y + 9, 971, 174);
    fill(line, 166, y, 972, 175);
    fill(bg, 168, y + 2, 968, 171);
    ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(101, y + 62, 28, 0, Math.PI * 2); ctx.fill();
    copy(String(index + 1), 91, y + 45, 28, 30, 32, 1, inkOn(accent), 700);
    copy(point.heading, 200, y + 20, 896, 34, 41, 1, text, 700);
    copy(point.detail, 200, y + 69, 896, 28, 33, 3, muted);
  });
  fill(line, 74, 963, 1052, 2);
  fill(accent, 74, 1001, 8, 112);
  copy(draft.takeaway, 114, 1004, 1010, 32, 39, 3, accentInk, 650);
  return true;
}
