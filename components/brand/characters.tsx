/**
 * The agents as characters, built from the brand primitives only: a circle
 * head (circles are people), a square body (squares are structure) on the
 * flat down-left block, and a prop that says what the agent does. Neutral
 * parts use `currentColor`, so set the text color on the parent. Flat and
 * deterministic, safe to server-render. `animated` adds a CSS-only idle loop
 * (lift, blink, prop bob) under `motion-safe` only.
 */

export type AgentRole = "reader" | "planner" | "writer" | "illustrator" | "closer" | "editor";

export const AGENT_CAST: Record<AgentRole, { name: string; color: string }> = {
  reader: { name: "Brand reader", color: "#10b981" },
  planner: { name: "Planner", color: "#5e17eb" },
  writer: { name: "Writer", color: "#0ea5e9" },
  illustrator: { name: "Illustrator", color: "#ff66c4" },
  closer: { name: "Closer", color: "#f59e0b" },
  editor: { name: "You", color: "#0b0a10" },
};

const SELF = { transformBox: "fill-box", transformOrigin: "center" } as const;

export function Character({
  role,
  className = "",
  animated = false,
  delay = 0,
}: {
  role: AgentRole;
  className?: string;
  animated?: boolean;
  /** Seconds; staggers the idle loop when several characters stand together. */
  delay?: number;
}) {
  const color = AGENT_CAST[role].color;
  const human = role === "editor";
  const lift = animated ? "motion-safe:animate-lift" : undefined;
  return (
    <svg viewBox="0 0 120 140" className={className} aria-hidden="true">
      {/* the block stays put; the character lifts away from it */}
      <rect x="22" y="70" width="60" height="62" fill="currentColor" fillOpacity={0.12} />
      <g className={lift} style={{ "--lift": "3px", animationDelay: `${delay}s` } as React.CSSProperties}>
        {/* body */}
        <rect x="28" y="64" width="60" height="62" fill={human ? "var(--brand)" : "currentColor"} />
        <rect x="28" y="64" width="60" height="6" fill={color} opacity={human ? 0 : 1} />
        {/* head */}
        <circle cx="58" cy="38" r="22" fill={human ? "var(--blush)" : color} />
        <g className={animated ? "motion-safe:animate-blink" : undefined} style={{ ...SELF, animationDelay: `${delay + 1.2}s` }}>
          <circle cx="50" cy="38" r="2.6" fill="#fff" />
          <circle cx="66" cy="38" r="2.6" fill="#fff" />
        </g>
        {role === "reader" && <rect x="42" y="32" width="32" height="12" fill="none" stroke="#fff" strokeWidth="2" />}
        <g className={lift} style={{ "--lift": "2px", animationDelay: `${delay + 0.4}s` } as React.CSSProperties}>
          <Prop role={role} color={color} />
        </g>
      </g>
    </svg>
  );
}

/** What each agent holds, drawn over the lower right of its body. */
function Prop({ role, color }: { role: AgentRole; color: string }) {
  switch (role) {
    case "reader": // a magnifier over brand swatches
      return (
        <g>
          <rect x="70" y="100" width="7" height="22" fill={color} transform="rotate(-45 73 111)" />
          <circle cx="90" cy="88" r="16" fill="var(--background)" stroke={color} strokeWidth="5" />
          <rect x="81" y="84" width="6" height="6" fill="var(--brand)" />
          <rect x="88" y="84" width="6" height="6" fill="var(--blush)" />
          <rect x="95" y="84" width="3" height="6" fill="currentColor" />
        </g>
      );
    case "planner": // a clipboard with an outline
      return (
        <g>
          <rect x="72" y="74" width="38" height="50" fill="var(--background)" stroke="currentColor" strokeWidth="2" />
          <rect x="83" y="70" width="16" height="7" fill={color} />
          {[86, 98, 110].map((y, i) => (
            <g key={y}>
              <rect x="78" y={y - 3} width="6" height="6" fill={i === 0 ? color : "currentColor"} fillOpacity={i === 0 ? 1 : 0.4} />
              <rect x="88" y={y - 1.5} width={i === 1 ? 14 : 18} height="3" fill="currentColor" fillOpacity={0.4} />
            </g>
          ))}
        </g>
      );
    case "writer": // a page and a pen
      return (
        <g>
          <rect x="70" y="78" width="38" height="46" fill="var(--background)" stroke="currentColor" strokeWidth="2" />
          {[88, 96, 104, 112].map((y, i) => (
            <rect key={y} x="76" y={y} width={i === 3 ? 12 : 26} height="3" fill="currentColor" fillOpacity={0.4} />
          ))}
          <rect x="96" y="90" width="7" height="34" fill={color} transform="rotate(35 99 107)" />
          <circle cx="90" cy="114" r="2.5" fill={color} />
        </g>
      );
    case "illustrator": // a canvas with the brand primitives, and a brush
      return (
        <g>
          <rect x="68" y="76" width="42" height="42" fill="var(--background)" stroke="currentColor" strokeWidth="2" />
          <rect x="74" y="92" width="18" height="18" fill="var(--brand)" />
          <circle cx="97" cy="88" r="7" fill={color} />
          <rect x="104" y="98" width="6" height="30" fill="currentColor" transform="rotate(-30 107 113)" />
          <rect x="104" y="96" width="6" height="8" fill={color} transform="rotate(-30 107 113)" />
        </g>
      );
    case "closer": // a flag: the call to action, planted
      return (
        <g>
          <rect x="86" y="62" width="4" height="64" fill={color} />
          <rect x="90" y="62" width="24" height="18" fill={color} />
          <path d="M96 71 l4 4 l8 -8" fill="none" stroke="#fff" strokeWidth="2.5" />
        </g>
      );
    case "editor": // the human: a check mark of approval
      return (
        <g>
          <circle cx="92" cy="104" r="16" fill="var(--background)" stroke="currentColor" strokeWidth="2" />
          <path d="M84 104 l6 6 l11 -12" fill="none" stroke="var(--brand)" strokeWidth="4" />
        </g>
      );
  }
}
