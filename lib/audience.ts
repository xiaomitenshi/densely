export type Infographic = {
  title: string;
  points: { heading: string; detail: string }[];
  takeaway: string;
  caption: string;
};

export const INFOGRAPHIC_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "points", "takeaway", "caption"],
  properties: {
    title: { type: "string" },
    points: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["heading", "detail"],
        properties: { heading: { type: "string" }, detail: { type: "string" } },
      },
    },
    takeaway: { type: "string" },
    caption: { type: "string" },
  },
};

const clean = (s: unknown, max: number) =>
  typeof s === "string" ? Array.from(s.trim().replace(/\s+/g, " ")).slice(0, max).join("") : "";

export function parseInfographic(input: unknown): Infographic | null {
  if (!input || typeof input !== "object") return null;
  const { title, points, takeaway, caption } = input as Record<string, unknown>;
  if (!Array.isArray(points) || points.length !== 3) return null;
  const entries = points.map((point) => ({
    heading: clean(point?.heading, 48),
    detail: clean(point?.detail, 126),
  }));
  const result = { title: clean(title, 82), points: entries, takeaway: clean(takeaway, 116), caption: clean(caption, 140) };
  return result.title && result.takeaway && result.caption && entries.every(p => p.heading && p.detail) ? result : null;
}

export function describeInfographic(draft: Infographic) {
  return [draft.title, ...draft.points.map(p => p.heading + ": " + p.detail), draft.takeaway].join(". ");
}
