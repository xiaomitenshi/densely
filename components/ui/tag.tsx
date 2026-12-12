import type { MARKETING_GOALS } from "@/lib/onboarding/options";

export type TagColor = { tag: string; ink: string };

/** Each marketing goal gets its own hue; `ink` is the text color that reads on it. */
export const GOAL_COLORS: Record<(typeof MARKETING_GOALS)[number]["value"], TagColor> = {
  awareness: { tag: "#5e17eb", ink: "#ffffff" }, // brand violet
  leads: { tag: "#2563eb", ink: "#ffffff" },
  sales: { tag: "#16a34a", ink: "#ffffff" },
  retention: { tag: "#ff66c4", ink: "#0b0a10" }, // brand pink: dark text for contrast
  engagement: { tag: "#f59e0b", ink: "#0b0a10" },
  launch: { tag: "#0d9488", ink: "#ffffff" },
};

/**
 * Thin label tag: a pointed left end with a punched hole, drawn as an SVG that
 * shares the body's 1px border so the outline is seamless. Unselected, the
 * color shows in the hole; selected, the tag fills with it. Hover styles apply
 * when a parent has the `group` class (see the onboarding goal toggles).
 */
export function Tag({ color, selected, children }: { color: TagColor; selected: boolean; children: React.ReactNode }) {
  return (
    <span
      style={{ "--tag": color.tag, "--tag-ink": color.ink } as React.CSSProperties}
      className="inline-flex h-7 text-xs"
    >
      <svg viewBox="0 0 13 28" className="h-7 w-[13px] shrink-0 overflow-visible" aria-hidden="true">
        <path
          d="M13 .5H6L.5 14 6 27.5h7"
          className={`motion-safe:transition-colors ${
            selected ? "fill-(--tag) stroke-(--tag)" : "fill-background stroke-line group-hover:stroke-(--tag)"
          }`}
        />
        <circle cx="7.5" cy="14" r="2.25" className={selected ? "fill-background" : "fill-(--tag)"} />
      </svg>
      <span
        className={`-ml-px flex items-center border border-l-0 pr-3 pl-1 whitespace-nowrap motion-safe:transition-colors ${
          selected ? "border-(--tag) bg-(--tag) font-medium text-(--tag-ink)" : "border-line group-hover:border-(--tag)"
        }`}
      >
        {children}
      </span>
    </span>
  );
}
