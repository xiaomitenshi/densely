import { useSyncExternalStore } from "react";
import { partialBlocks, type AgentKind, type Plan } from "@/lib/blog-agents";
import { parseBlogRequest, type BlogRequest } from "@/lib/blog-request";
import { blocksToText } from "@/lib/blog-text";
import { parsePartialJson } from "@/lib/partial-json";

/* ---------------------------------------------------------------------------
 * The blog canvas engine, kept outside React so a post keeps being written
 * while the user browses other pages (client navigation keeps this module
 * alive). A planner agent streams the outline, then an intro writer, one
 * writer per section and a closer run in parallel (MAX_PARALLEL at a time),
 * each typing into its own part. The draft (not the streams) is mirrored to
 * sessionStorage, so a reload keeps the text; cut-off parts can be retried.
 * Browser only: import it from client components.
 * ------------------------------------------------------------------------- */

const MAX_PARALLEL = 4;
const STORAGE_KEY = "zensely:canvas";
const COLORS = ["#5e17eb", "#ff66c4", "#0ea5e9", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#14b8a6"];

export type AgentStatus = "queued" | "writing" | "done" | "stopped" | "error";
export type Target = { kind: "plan" } | { kind: "intro" } | { kind: "section"; key: number } | { kind: "cta" };
export type Agent = { id: string; label: string; short: string; color: string; target: Target; status: AgentStatus; caught: boolean; error?: string };
export type Section = { key: number; heading: string; brief: string; illustration: string; body: string };
export type Doc = {
  title: string;
  description: string;
  hero: string;
  intro: string;
  sections: Section[];
  cta: { heading: string; text: string; label: string };
};
export type CanvasState = { request: BlogRequest | null; doc: Doc; agents: Agent[] };

const EMPTY_DOC: Doc = { title: "", description: "", hero: "", intro: "", sections: [], cta: { heading: "", text: "", label: "" } };
const EMPTY: CanvasState = { request: null, doc: EMPTY_DOC, agents: [] };

let state: CanvasState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();
const raw = new Map<string, string>(); // streamed JSON per agent
const shown = new Map<string, number>(); // characters typed out per agent
const controllers = new Map<string, AbortController>();
let writersQueued = false;
let nextKey = 100;
let ticking = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/* ----------------------------- store plumbing ---------------------------- */

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as CanvasState | null;
    const req = saved?.request ? parseBlogRequest(saved.request as unknown as Record<string, unknown>) : null;
    if (!saved || !req?.ok) return;
    // Streams don't survive a reload: anything unfinished is marked stopped (Retry restarts it).
    const agents = (saved.agents ?? []).map((a) =>
      a.status === "done" ? { ...a, caught: true } : { ...a, status: "stopped" as const, caught: true },
    );
    state = { request: req.value, doc: saved.doc ?? EMPTY_DOC, agents };
    writersQueued = agents.some((a) => a.target.kind !== "plan");
    nextKey = Math.max(100, ...state.doc.sections.map((s) => s.key + 1));
  } catch {}
}

function set(next: Partial<CanvasState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      if (state.request) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, 400);
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}
const snapshot = () => {
  load();
  return state;
};
const serverSnapshot = () => EMPTY;

/** The canvas state, live. */
export function useCanvas(): CanvasState {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** Agents still writing or waiting (also counts parts that are still being typed out). */
export const activeAgents = (s: CanvasState) =>
  s.agents.filter((a) => a.status === "writing" || a.status === "queued" || (a.status === "done" && !a.caught));

/* --------------------------------- edits --------------------------------- */

const setDoc = (fn: (d: Doc) => Doc) => set({ doc: fn(state.doc) });
const setAgents = (fn: (a: Agent[]) => Agent[]) => set({ agents: fn(state.agents) });
const patchAgent = (id: string, patch: Partial<Agent>) => setAgents((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));

export const editDoc = (patch: Partial<Omit<Doc, "sections">>) => setDoc((d) => ({ ...d, ...patch }));
export const editSection = (key: number, patch: Partial<Section>) =>
  setDoc((d) => ({ ...d, sections: d.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)) }));

export function addSection() {
  const key = nextKey++;
  setDoc((d) => ({ ...d, sections: [...d.sections, { key, heading: "", brief: "", illustration: "", body: "" }] }));
}

export function removeSection(key: number) {
  stopAgent(`s-${key}`);
  setDoc((d) => ({ ...d, sections: d.sections.filter((s) => s.key !== key) }));
  setAgents((list) => list.filter((a) => a.id !== `s-${key}`));
}

/** Starts a new post (replacing any draft) and runs the planner. */
export function startCanvas(request: BlogRequest) {
  discardCanvas();
  set({ request, doc: EMPTY_DOC, agents: [] });
  enqueue({ id: "plan", label: "Planner", short: "Pl", target: { kind: "plan" }, color: COLORS[0] });
  pump();
}

/** Stops every agent and forgets the draft. */
export function discardCanvas() {
  controllers.forEach((c) => c.abort());
  controllers.clear();
  raw.clear();
  shown.clear();
  writersQueued = false;
  nextKey = 100;
  set({ request: null, doc: EMPTY_DOC, agents: [] });
}

/* --------------------------------- agents -------------------------------- */

function enqueue(agent: Omit<Agent, "status" | "caught" | "color"> & { color?: string }) {
  raw.set(agent.id, "");
  shown.set(agent.id, 0);
  setAgents((list) => {
    const existing = list.find((a) => a.id === agent.id);
    const color = existing?.color ?? agent.color ?? COLORS[list.length % COLORS.length];
    const next: Agent = { ...agent, color, status: "queued", caught: false, error: undefined };
    return existing ? list.map((a) => (a.id === agent.id ? next : a)) : [...list, next];
  });
}

function pump() {
  let room = MAX_PARALLEL - state.agents.filter((a) => a.status === "writing" && a.target.kind !== "plan").length;
  for (const a of state.agents) {
    if (room <= 0) break;
    if (a.status !== "queued") continue;
    room--;
    void run(a);
  }
  ensureTicking();
}

const currentPlan = (): Plan => ({
  title: state.doc.title,
  description: state.doc.description,
  hero: state.doc.hero,
  sections: state.doc.sections.map(({ heading, brief, illustration }) => ({ heading, brief, illustration })),
});

/** Streams one agent's part from /api/blog/agent. */
async function run(agent: Agent) {
  const controller = new AbortController();
  controllers.set(agent.id, controller);
  patchAgent(agent.id, { status: "writing" });
  const target = agent.target;
  const kind: AgentKind = target.kind;
  const plan = kind === "plan" ? undefined : currentPlan();
  const index = target.kind === "section" ? state.doc.sections.findIndex((s) => s.key === target.key) : 0;
  let error: string | null = null;
  try {
    const res = await fetch("/api/blog/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, request: state.request, plan, index }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) {
      error = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Something went wrong.";
    } else {
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += value;
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const event = JSON.parse(line) as { t: string; d?: string; error?: string };
          if (event.t === "delta" && event.d) raw.set(agent.id, (raw.get(agent.id) ?? "") + event.d);
          else if (event.t === "error") error = event.error ?? "Something went wrong.";
        }
      }
    }
  } catch {
    if (!controller.signal.aborted) error = "The connection dropped.";
  }
  if (controllers.get(agent.id) === controller) controllers.delete(agent.id);
  if (!state.agents.some((a) => a.id === agent.id)) return; // discarded meanwhile
  if (controller.signal.aborted) patchAgent(agent.id, { status: "stopped", caught: true });
  else if (error) patchAgent(agent.id, { status: "error", error, caught: true });
  else patchAgent(agent.id, { status: "done" });
  pump();
}

export function stopAgent(id: string) {
  controllers.get(id)?.abort();
  const agent = state.agents.find((a) => a.id === id);
  if (agent?.status === "queued") patchAgent(id, { status: "stopped", caught: true });
  // Whatever was streamed is shown in full, so it can be edited right away.
  const text = raw.get(id) ?? "";
  shown.set(id, text.length);
  if (agent && text) apply(agent.target, parsePartialJson(text));
}

/** Writes (or rewrites) one section with a fresh agent. */
export function writeSection(key: number) {
  const i = state.doc.sections.findIndex((s) => s.key === key);
  if (i < 0) return;
  stopAgent(`s-${key}`);
  editSection(key, { body: "" });
  enqueue({ id: `s-${key}`, label: `Section ${i + 1}`, short: `S${i + 1}`, target: { kind: "section", key } });
  pump();
}

/** Restarts a stopped or failed agent. */
export function retryAgent(id: string) {
  const agent = state.agents.find((a) => a.id === id);
  if (!agent) return;
  if (agent.target.kind === "section") return writeSection(agent.target.key);
  if (agent.target.kind === "plan") {
    writersQueued = false;
    return startCanvas(state.request!);
  }
  enqueue({ id: agent.id, label: agent.label, short: agent.short, target: agent.target });
  pump();
}

function queueWriters() {
  if (writersQueued) return;
  writersQueued = true;
  enqueue({ id: "intro", label: "Intro", short: "In", target: { kind: "intro" } });
  state.doc.sections.forEach((s, i) =>
    enqueue({ id: `s-${s.key}`, label: `Section ${i + 1}`, short: `S${i + 1}`, target: { kind: "section", key: s.key } }),
  );
  enqueue({ id: "cta", label: "Closer", short: "Cl", target: { kind: "cta" } });
  pump();
}

/* ------------------------------ typing loop ------------------------------ */

// Animation frames pause in background tabs; a timer keeps the agents moving there.
const schedule = () => (document.hidden ? setTimeout(tick, 250) : requestAnimationFrame(tick));

function ensureTicking() {
  if (ticking || typeof window === "undefined") return;
  ticking = true;
  schedule();
}

/** Types out what each agent has streamed, a few characters a frame; stops when idle. */
function tick() {
  // Hidden tab or reduced motion: no animation, catch up at once.
  const reduce = document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const a of state.agents) {
    if (a.caught || a.status === "queued") continue;
    const text = raw.get(a.id) ?? "";
    const at = shown.get(a.id) ?? 0;
    if (at < text.length) {
      const step = reduce ? text.length - at : Math.max(2, Math.ceil((text.length - at) / 10));
      const len = Math.min(text.length, at + step);
      shown.set(a.id, len);
      apply(a.target, parsePartialJson(text.slice(0, len)));
    } else if (a.status === "done") {
      patchAgent(a.id, { caught: true });
      if (a.target.kind === "plan") queueWriters();
    }
  }
  if (activeAgents(state).length > 0) schedule();
  else ticking = false;
}

/** Puts an agent's partial output into its part of the draft. */
function apply(target: Target, value: unknown) {
  if (!value || typeof value !== "object") return;
  const v = value as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === "string" ? x : "");
  if (target.kind === "plan") {
    const planned = Array.isArray(v.sections) ? (v.sections as Record<string, unknown>[]) : [];
    setDoc((d) => ({
      ...d,
      title: str(v.title),
      description: str(v.description),
      hero: str(v.hero),
      sections: planned.map((s, i) => ({
        key: i,
        heading: str(s?.heading),
        brief: str(s?.brief),
        illustration: str(s?.illustration),
        body: d.sections[i]?.body ?? "",
      })),
    }));
  } else if (target.kind === "intro") {
    editDoc({ intro: str(v.intro) });
  } else if (target.kind === "cta") {
    editDoc({ cta: { heading: str(v.heading), text: str(v.text), label: str(v.label) } });
  } else {
    editSection(target.key, { body: blocksToText(partialBlocks(v)) });
  }
}
