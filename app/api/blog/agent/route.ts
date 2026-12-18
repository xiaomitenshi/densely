import { blogPrompt } from "@/lib/blog";
import { AGENT_SCHEMAS, agentTask, parsePlan, type AgentKind } from "@/lib/blog-agents";
import { parseBlogRequest } from "@/lib/blog-request";
import { parseBrandKit } from "@/lib/brand-kit";
import { getBusiness } from "@/lib/business";
import { streamStructured } from "@/lib/openai";
import { createClient } from "@/lib/supabase/server";

const KINDS: AgentKind[] = ["plan", "intro", "section", "cta"];

/**
 * One canvas agent: streams its part of the post as NDJSON ({"t":"delta"},
 * then {"t":"done"} or {"t":"error"}). Body: { kind, request, plan?, index? }.
 * Nothing is saved here; the canvas saves the finished post.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = KINDS.find((k) => k === body?.kind);
  const parsed = parseBlogRequest((body?.request as Record<string, unknown>) ?? {});
  if (!kind || !parsed.ok) return Response.json({ error: parsed.ok ? "Unknown part." : parsed.error }, { status: 400 });
  const plan = kind === "plan" ? null : parsePlan(body?.plan);
  const index = Number(body?.index ?? 0);
  if (kind !== "plan" && !plan) return Response.json({ error: "The outline is missing." }, { status: 400 });
  if (kind === "section" && !(Number.isInteger(index) && index >= 0 && index < (plan?.sections.length ?? 0))) {
    return Response.json({ error: "Unknown section." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return Response.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
  const business = await getBusiness();
  if (!business) return Response.json({ error: "Finish setting up your workspace first." }, { status: 400 });

  const req = parsed.value;
  const base = blogPrompt({
    business,
    kit: parseBrandKit(business.brand_kit),
    topic: req.topic,
    notes: req.notes,
    length: req.length,
    style: req.style,
  });
  const instructions = `${base.instructions}\n\n${agentTask(kind, req, plan, index)}`;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {} // the canvas stopped this agent
      };
      for await (const event of streamStructured({
        instructions,
        input: base.input,
        name: `blog_${kind}`,
        schema: AGENT_SCHEMAS[kind],
        signal: request.signal,
        task: kind === "plan" ? "plan the post" : "write this part",
      })) {
        if (event.type === "delta") send({ t: "delta", d: event.text });
        else if (event.type === "error") send({ t: "error", error: event.error });
        else send({ t: "done" });
      }
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } });
}
