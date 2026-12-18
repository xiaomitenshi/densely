/**
 * Removes a flat background from a logo, in the browser (no upload of the
 * original anywhere else, no AI). The background color is the most common
 * color around the image's edge; everything connected to the edge within
 * `tolerance` of it becomes transparent (a flood fill, so the same color
 * inside the mark is kept), with a soft fringe for anti-aliased edges. The
 * result is trimmed to the mark and returned as a PNG.
 *
 * The image must be readable with CORS: our Storage is, and website logos go
 * through /api/brand/detected-logo.
 */
export type RemoveBgResult = { ok: true; blob: Blob } | { ok: false; error: string };

const MAX_SIDE = 1600;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("load"));
    img.src = src;
  });
}

export async function removeBackground(src: string, tolerance = 40): Promise<RemoveBgResult> {
  let img: HTMLImageElement;
  try {
    img = await loadImage(src);
  } catch {
    return { ok: false, error: "This logo couldn't be loaded. Try again, or download it and upload it instead." };
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 300) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 150) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { ok: false, error: "Your browser can't edit images here." };
  ctx.drawImage(img, 0, 0, w, h);
  let data: ImageData;
  try {
    data = ctx.getImageData(0, 0, w, h);
  } catch {
    return { ok: false, error: "This logo can't be edited here (its website doesn't allow it). Download it and upload it instead." };
  }
  const px = data.data;

  // Background: the most common (quantized) opaque color on the border.
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  let transparent = 0;
  for (const i of edge) {
    const o = i * 4;
    if (px[o + 3] < 16) {
      transparent++;
      continue;
    }
    const key = ((px[o] >> 4) << 8) | ((px[o + 1] >> 4) << 4) | (px[o + 2] >> 4);
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += px[o];
    c.g += px[o + 1];
    c.b += px[o + 2];
    counts.set(key, c);
  }
  if (transparent > edge.length * 0.6) return { ok: false, error: "This logo's background is already transparent." };
  const top = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  if (!top || top.n < edge.length * 0.3)
    return { ok: false, error: "This logo doesn't sit on one flat color, so the background can't be removed cleanly." };
  const bg = [top.r / top.n, top.g / top.n, top.b / top.n];
  const dist = (o: number) => Math.hypot(px[o] - bg[0], px[o + 1] - bg[1], px[o + 2] - bg[2]);

  // Flood fill from the border through pixels close to the background.
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (const i of edge) {
    if (!seen[i] && dist(i * 4) <= tolerance) {
      seen[i] = 1;
      stack.push(i);
    }
  }
  while (stack.length) {
    const i = stack.pop()!;
    const o = i * 4;
    px[o + 3] = 0;
    const x = i % w;
    const y = (i / w) | 0;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const n of next) {
      if (n < 0 || seen[n]) continue;
      const d = dist(n * 4);
      if (d <= tolerance) {
        seen[n] = 1;
        stack.push(n);
      } else if (d <= tolerance * 2.5) {
        // Fringe: fade anti-aliased edge pixels instead of leaving a halo.
        seen[n] = 1;
        const a = (d - tolerance) / (tolerance * 1.5);
        px[n * 4 + 3] = Math.round(px[n * 4 + 3] * Math.min(1, a));
      }
    }
  }

  // Trim to the visible mark (2px margin).
  let minX = w,
    minY = h,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  if (maxX < 0) return { ok: false, error: "Nothing would be left of the logo. It may be a single color." };
  ctx.putImageData(data, 0, 0);
  const pad = 2;
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad + 1) - cx;
  const ch = Math.min(h, maxY + pad + 1) - cy;
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  out.getContext("2d")!.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
  return blob ? { ok: true, blob } : { ok: false, error: "Your browser couldn't save the image." };
}

/**
 * Removes the background from an SVG logo by editing its code (stays a crisp
 * vector): drops the shapes drawn first, straight under <svg>, that cover the
 * whole canvas. Design tools often export one or two of these white
 * rectangles behind the mark. Anything inside <defs>, masks or groups is left
 * alone, as is the first shape that doesn't cover the canvas.
 */
export function removeSvgBackground(text: string): { ok: true; svg: string } | { ok: false; error: string } {
  const doc = new DOMParser().parseFromString(text, "image/svg+xml");
  const svg = doc.documentElement;
  if (svg.nodeName !== "svg" || doc.querySelector("parsererror")) return { ok: false, error: "That SVG couldn't be read." };

  const num = (v: string | null, fallback: number) => (v != null && v.trim() !== "" && !v.includes("%") ? parseFloat(v) : fallback);
  const vb = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [vx, vy, vw, vh] =
    vb.length === 4 && vb.every(Number.isFinite) ? vb : [0, 0, num(svg.getAttribute("width"), 0), num(svg.getAttribute("height"), 0)];
  if (!vw || !vh) return { ok: false, error: "That SVG has no size, so its background can't be found." };

  const covers = (el: Element) => {
    if (el.nodeName !== "rect") return false;
    const pct = (a: string) => (el.getAttribute(a) ?? "").trim() === "100%";
    const x = num(el.getAttribute("x"), 0);
    const y = num(el.getAttribute("y"), 0);
    const w = pct("width") ? vw : num(el.getAttribute("width"), 0);
    const h = pct("height") ? vh : num(el.getAttribute("height"), 0);
    const fill = (el.getAttribute("fill") ?? el.getAttribute("style")?.match(/fill:\s*([^;]+)/)?.[1] ?? "#000").trim();
    const eps = Math.max(vw, vh) * 0.01;
    return fill !== "none" && x <= vx + eps && y <= vy + eps && x + w >= vx + vw - eps && y + h >= vy + vh - eps;
  };

  const removed: Element[] = [];
  for (const el of [...svg.children]) {
    if (el.nodeName === "defs" || el.nodeName === "title" || el.nodeName === "desc" || el.nodeName === "metadata") continue;
    if (!covers(el)) break;
    removed.push(el);
  }
  if (!removed.length) return { ok: false, error: "This SVG has no background shape to remove; it's already transparent." };
  for (const el of removed) el.remove();
  return { ok: true, svg: new XMLSerializer().serializeToString(doc) };
}
