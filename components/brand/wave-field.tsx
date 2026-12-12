"use client";

import { useEffect, useRef } from "react";

/**
 * Animated wave field, drawn on a canvas (about 2,000 cells per frame is too
 * many to animate as SVG elements).
 *
 * Two radial waves travel outward from opposite corners and interfere with a
 * slow diagonal swell. Each grid cell becomes a brand primitive sized by the
 * amplitude: violet squares where the field is positive, circles where it is
 * negative (pink at the deepest troughs, faint `currentColor` elsewhere). An
 * envelope thins the field toward the edges.
 *
 * Draws a single still frame under prefers-reduced-motion, and pauses while
 * off-screen or while the tab is hidden.
 */

const CELL = 15; // CSS px per grid cell
const BRAND = "#5e17eb";
const BLUSH = "#ff66c4";

export function WaveField({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let neutral = "#ffffff";
    let frame = 0;
    let visible = true;
    const start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      neutral = getComputedStyle(canvas).color;
    };

    const draw = (t: number) => {
      ctx.clearRect(0, 0, width, height);
      // Normalize to the larger side so the pattern "covers" like object-fit.
      const size = Math.max(width, height);
      const ox = (size - width) / 2;
      const oy = (size - height) / 2;
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);

      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const x = (i + 0.5) * CELL;
          const y = (j + 0.5) * CELL;
          const u = (x + ox) / size;
          const v = (y + oy) / size;

          const a = Math.sin(Math.hypot(u - 0.1, v - 0.95) * 12 - t * 1.1);
          const b = Math.sin(Math.hypot(u - 0.95, v - 0.05) * 9 + 1.3 - t * 0.8);
          const c = Math.sin((u * 0.7 + v) * 6.5 + t * 0.35);
          const val = (a + b + 0.6 * c) / 2.6;
          const envelope = Math.min(1, Math.max(0, 1.55 - Math.hypot(u - 0.6, v - 0.45) * 2));
          const s = Math.abs(val) * envelope * CELL * 0.9;
          if (s < 1.2) continue;

          const e = val * envelope;
          if (e > 0) {
            ctx.globalAlpha = 1;
            ctx.fillStyle = BRAND;
            ctx.fillRect(x - s / 2, y - s / 2, s, s);
          } else {
            const strong = e < -0.7;
            ctx.globalAlpha = strong ? 1 : 0.18;
            ctx.fillStyle = strong ? BLUSH : neutral;
            ctx.beginPath();
            ctx.arc(x, y, s / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      draw((now - start) / 1000);
      frame = requestAnimationFrame(loop);
    };

    const sync = () => {
      cancelAnimationFrame(frame);
      if (reduceMotion.matches || !visible || document.hidden) {
        draw(0);
      } else {
        frame = requestAnimationFrame(loop);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      resize();
      sync();
    });
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    intersectionObserver.observe(canvas);

    document.addEventListener("visibilitychange", sync);
    reduceMotion.addEventListener("change", sync);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduceMotion.removeEventListener("change", sync);
    };
  }, []);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
