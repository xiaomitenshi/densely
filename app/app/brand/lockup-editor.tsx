"use client";

import { useRef } from "react";
import { LIMITS, type Lockup, type TypeStyle } from "@/lib/brand-style";
import type { Palette } from "@/lib/palette";
import { TypeControls } from "./type-controls";

type Drag = "logoHeight" | "gap" | "nameSize";

/**
 * The logo lockup on the brand's own background. Drag the corner handles to
 * resize the logo and the name, and the bar between them to change the gap
 * (arrow keys work on every handle: 1px, Shift for 4px). The toolbar sets
 * the layout and the name's type style.
 */
export function LockupEditor({
  logo,
  name,
  nameStack,
  nameType,
  weights,
  ital,
  lockup,
  colors,
  onLockup,
  onNameType,
}: {
  logo: string | null;
  name: string;
  nameStack: string;
  nameType: TypeStyle;
  weights: number[];
  ital: boolean;
  lockup: Lockup;
  colors: Palette;
  onLockup: (next: Lockup) => void;
  onNameType: (patch: Partial<TypeStyle>) => void;
}) {
  const start = useRef<{ key: Drag; x: number; y: number; value: number } | null>(null);
  const stack = lockup.layout === "stack";

  const set = (key: Drag, value: number) => {
    const [lo, hi] = LIMITS[key];
    onLockup({ ...lockup, [key]: Math.round(Math.min(Math.max(value, lo), hi)) });
  };

  // Pointer drag: down-right grows sizes; the gap follows the layout's axis.
  // Each handle names what it changes in data-drag.
  const keyOf = (el: HTMLElement) => el.dataset.drag as Drag;
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const key = keyOf(e.currentTarget);
      start.current = { key, x: e.clientX, y: e.clientY, value: lockup[key] };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || s.key !== keyOf(e.currentTarget)) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      const delta = s.key === "gap" ? (stack ? dy : dx) : s.key === "nameSize" ? (dx + dy) / 3 : (dx + dy) / 2;
      set(s.key, s.value + delta);
    },
    onPointerUp: () => {
      start.current = null;
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      const key = keyOf(e.currentTarget);
      const step = e.shiftKey ? 4 : 1;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") set(key, lockup[key] + step);
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") set(key, lockup[key] - step);
      else return;
      e.preventDefault();
    },
  };

  const corner =
    "absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize touch-none border border-brand bg-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-brand";

  return (
    <div className="flex flex-col border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="flex border border-line" role="group" aria-label="Layout">
          {(["row", "stack"] as const).map((layout) => (
            <button
              key={layout}
              type="button"
              aria-pressed={lockup.layout === layout}
              onClick={() => onLockup({ ...lockup, layout })}
              className="flex h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs aria-pressed:bg-surface aria-pressed:font-medium">
              <LayoutGlyph stack={layout === "stack"} />
              {layout === "row" ? "Side by side" : "Stacked"}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <TypeControls value={nameType} onChange={onNameType} weights={weights} ital={ital} withCase label="Logo text" />
      </div>

      <div
        className="relative flex min-h-32 items-center justify-center overflow-hidden px-6 py-8"
        style={{ background: colors.bg, color: colors.text }}>
        <div className={`flex ${stack ? "flex-col items-start" : "items-center"}`}>
          {logo && (
            <>
              <span className="group relative inline-flex outline-1 outline-transparent hover:outline-dashed hover:outline-brand">
                {/* eslint-disable-next-line @next/next/no-img-element -- remote logo URL */}
                <img
                  src={logo}
                  alt=""
                  draggable={false}
                  style={{ height: lockup.logoHeight, width: "auto", maxWidth: lockup.logoHeight * 6 }}
                  className="object-contain select-none"
                />
                <span
                  role="slider"
                  tabIndex={0}
                  aria-label="Logo size"
                  aria-valuemin={LIMITS.logoHeight[0]}
                  aria-valuemax={LIMITS.logoHeight[1]}
                  aria-valuenow={lockup.logoHeight}
                  className={corner}
                  data-drag="logoHeight"
                  {...handlers}
                />
              </span>
              <span className="relative shrink-0 self-stretch" style={stack ? { height: lockup.gap } : { width: lockup.gap }}>
                {/* A 12px hit area centered on the gap, so a small gap stays easy to grab. */}
                <span
                  role="slider"
                  tabIndex={0}
                  aria-label="Space between logo and name"
                  aria-valuemin={LIMITS.gap[0]}
                  aria-valuemax={LIMITS.gap[1]}
                  aria-valuenow={lockup.gap}
                  title="Drag to change the space"
                  className={`group absolute z-10 flex touch-none items-center justify-center focus-visible:outline-2 focus-visible:outline-brand ${
                    stack ? "inset-x-0 top-1/2 h-3 -translate-y-1/2 cursor-ns-resize" : "inset-y-0 left-1/2 w-3 -translate-x-1/2 cursor-ew-resize"
                  }`}
                  data-drag="gap"
                  {...handlers}>
                  <span
                    className={`bg-brand opacity-0 group-hover:opacity-70 group-focus-visible:opacity-70 ${stack ? "h-px w-full" : "h-full w-px"}`}
                  />
                </span>
              </span>
            </>
          )}
          <span className="group relative inline-flex outline-1 outline-transparent hover:outline-dashed hover:outline-brand">
            <span
              className="leading-none whitespace-nowrap"
              style={{
                fontFamily: nameStack,
                fontSize: lockup.nameSize,
                fontWeight: nameType.weight,
                fontStyle: nameType.italic ? "italic" : "normal",
                letterSpacing: `${nameType.tracking}em`,
                textTransform: nameType.case === "upper" ? "uppercase" : nameType.case === "lower" ? "lowercase" : undefined,
              }}>
              {name.trim() || "Your brand"}
            </span>
            <span
              role="slider"
              tabIndex={0}
              aria-label="Name size"
              aria-valuemin={LIMITS.nameSize[0]}
              aria-valuemax={LIMITS.nameSize[1]}
              aria-valuenow={lockup.nameSize}
              className={corner}
              data-drag="nameSize"
              {...handlers}
            />
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-3 py-2 text-xs text-muted">
        {logo && <span>Logo {lockup.logoHeight}px</span>}
        {logo && <span>Gap {lockup.gap}px</span>}
        <span>Name {lockup.nameSize}px</span>
        <span className="hidden sm:inline">Drag the handles, or focus one and use the arrow keys.</span>
        <button
          type="button"
          className="ml-auto cursor-pointer underline hover:text-foreground"
          onClick={() => onLockup({ layout: "row", logoHeight: 28, gap: 12, nameSize: 17 })}>
          Reset size
        </button>
      </div>
    </div>
  );
}

function LayoutGlyph({ stack }: { stack: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
      {stack ? (
        <>
          <rect x="5" y="2" width="6" height="6" fill="currentColor" />
          <rect x="3" y="10" width="10" height="2.5" fill="currentColor" opacity="0.6" />
        </>
      ) : (
        <>
          <rect x="1" y="5" width="6" height="6" fill="currentColor" />
          <rect x="9" y="6.75" width="6" height="2.5" fill="currentColor" opacity="0.6" />
        </>
      )}
    </svg>
  );
}
