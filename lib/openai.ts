/**
 * Minimal server-side OpenAI client (Responses API + structured outputs).
 * Only import from server code (server actions, route handlers): it reads
 * OPENAI_API_KEY, which must never reach the browser.
 *
 * Env: OPENAI_API_KEY (required), OPENAI_MODEL and OPENAI_IMAGE_MODEL
 * (optional, defaults below).
 */

const DEFAULT_MODEL = "gpt-5-mini";
const DEFAULT_IMAGE_MODEL = "gpt-image-2";

export const openAIConfigured = () => Boolean(process.env.OPENAI_API_KEY);
export const openAIModel = () => process.env.OPENAI_MODEL || DEFAULT_MODEL;

type Result<T> = { ok: true; data: T; model: string } | { ok: false; error: string };

export async function generateStructured<T>({
  instructions,
  input,
  name,
  schema,
  images = [],
  task = "write the post",
}: {
  instructions: string;
  input: string;
  name: string;
  schema: object;
  /** Public image URLs to show the model alongside the text. */
  images?: string[];
  /** For error messages: "OpenAI couldn't {task}." */
  task?: string;
}): Promise<Result<T>> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { ok: false, error: "OpenAI isn't set up yet: add OPENAI_API_KEY to the server environment." };
  const model = openAIModel();

  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions,
        input: images.length
          ? [
              {
                role: "user",
                content: [{ type: "input_text", text: input }, ...images.map((url) => ({ type: "input_image", image_url: url, detail: "low" }))],
              },
            ]
          : input,
        text: { format: { type: "json_schema", name, schema, strict: true } },
        // Includes reasoning tokens on reasoning models; generous so long posts finish.
        max_output_tokens: 16000,
      }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error && e.name === "TimeoutError" ? "OpenAI took too long. Please try again." : "Couldn't reach OpenAI. Please try again.",
    };
  }

  const body = (await res.json().catch(() => null)) as OpenAIResponse | null;
  if (!res.ok || !body) {
    console.error("openai:", res.status, body?.error?.message);
    if (res.status === 401) return { ok: false, error: "OpenAI rejected the API key. Check OPENAI_API_KEY." };
    if (res.status === 429) return { ok: false, error: "OpenAI rate limit or quota reached. Try again later or check your OpenAI billing." };
    if (res.status === 404 || body?.error?.code === "model_not_found")
      return { ok: false, error: `The model "${model}" isn't available to this API key. Set OPENAI_MODEL.` };
    return { ok: false, error: `OpenAI couldn't ${task}. Please try again.` };
  }
  if (body.status === "incomplete") return { ok: false, error: "The post was cut off before it finished. Try a shorter length." };

  const content = body.output?.find((o) => o.type === "message")?.content ?? [];
  if (content.some((c) => c.type === "refusal")) return { ok: false, error: "OpenAI declined to write about that topic." };
  const text = content.find((c) => c.type === "output_text")?.text;
  if (!text) return { ok: false, error: "OpenAI returned an empty response. Please try again." };
  try {
    return { ok: true, data: JSON.parse(text) as T, model: body.model ?? model };
  } catch {
    return { ok: false, error: "OpenAI returned an unreadable response. Please try again." };
  }
}

export type StreamEvent = { type: "delta"; text: string } | { type: "done"; text: string; model: string } | { type: "error"; error: string };

/**
 * Same request as generateStructured, streamed: yields the JSON text as the
 * model writes it ("delta"), then the whole text ("done"), or an "error".
 * Pass the caller's abort signal so a closed tab stops the generation.
 */
export async function* streamStructured({
  instructions,
  input,
  name,
  schema,
  signal,
  task = "write the post",
}: {
  instructions: string;
  input: string;
  name: string;
  schema: object;
  signal?: AbortSignal;
  task?: string;
}): AsyncGenerator<StreamEvent> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return yield { type: "error", error: "OpenAI isn't set up yet: add OPENAI_API_KEY to the server environment." };
  const model = openAIModel();
  const timeout = AbortSignal.timeout(240_000);

  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        instructions,
        input,
        stream: true,
        text: { format: { type: "json_schema", name, schema, strict: true } },
        max_output_tokens: 16000,
      }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (e) {
    if (signal?.aborted) return;
    return yield {
      type: "error",
      error: e instanceof Error && e.name === "TimeoutError" ? "OpenAI took too long. Please try again." : "Couldn't reach OpenAI. Please try again.",
    };
  }
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => null)) as OpenAIResponse | null;
    console.error("openai stream:", res.status, body?.error?.message);
    if (res.status === 401) return yield { type: "error", error: "OpenAI rejected the API key. Check OPENAI_API_KEY." };
    if (res.status === 429)
      return yield { type: "error", error: "OpenAI rate limit or quota reached. Try again later or check your OpenAI billing." };
    if (res.status === 404 || body?.error?.code === "model_not_found") {
      return yield { type: "error", error: `The model "${model}" isn't available to this API key. Set OPENAI_MODEL.` };
    }
    return yield { type: "error", error: `OpenAI couldn't ${task}. Please try again.` };
  }

  // Server-sent events: "event: …" / "data: {json}" blocks separated by blank lines.
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let cut: number;
      while ((cut = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        const data = block
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("");
        if (!data || data === "[DONE]") continue;
        let event: StreamPayload;
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }
        if (event.type === "response.output_text.delta" && event.delta) {
          text += event.delta;
          yield { type: "delta", text: event.delta };
        } else if (event.type === "response.refusal.delta" || event.type === "response.refusal.done") {
          return yield { type: "error", error: "OpenAI declined to write about that topic." };
        } else if (event.type === "response.incomplete") {
          return yield { type: "error", error: "The post was cut off before it finished. Try a shorter length." };
        } else if (event.type === "response.failed" || event.type === "error") {
          console.error("openai stream failed:", event.response?.error?.message ?? event.message);
          return yield { type: "error", error: `OpenAI couldn't ${task}. Please try again.` };
        } else if (event.type === "response.completed") {
          if (!text) return yield { type: "error", error: "OpenAI returned an empty response. Please try again." };
          return yield { type: "done", text, model: event.response?.model ?? model };
        }
      }
    }
  } catch {
    if (signal?.aborted) return;
    return yield { type: "error", error: "The connection to OpenAI dropped. Please try again." };
  }
  if (!signal?.aborted) yield { type: "error", error: "The connection to OpenAI ended early. Please try again." };
}

type StreamPayload = {
  type: string;
  delta?: string;
  message?: string;
  response?: { model?: string; error?: { message?: string } | null };
};

type OpenAIResponse = {
  status?: string;
  model?: string;
  error?: { message?: string; code?: string } | null;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};

/** One landscape illustration as WebP bytes (Images API; GPT image models return base64). */
export async function generateImage(
  prompt: string,
  quality: "medium" | "high" = "medium",
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: string }> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { ok: false, error: "OpenAI isn't set up yet: add OPENAI_API_KEY to the server environment." };
  const model = process.env.OPENAI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL;
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, n: 1, size: "1536x1024", quality, output_format: "webp", output_compression: 85 }),
      signal: AbortSignal.timeout(180_000),
    });
  } catch {
    return { ok: false, error: "Couldn't reach OpenAI for illustrations." };
  }
  const body = (await res.json().catch(() => null)) as { data?: { b64_json?: string }[]; error?: { message?: string; code?: string } } | null;
  if (!res.ok || !body?.data?.[0]?.b64_json) {
    console.error("openai image:", res.status, body?.error?.message);
    if (res.status === 401) return { ok: false, error: "OpenAI rejected the API key." };
    if (res.status === 403)
      return { ok: false, error: `This OpenAI organization can't use ${model} yet (it may need verification in OpenAI's settings).` };
    if (res.status === 429) return { ok: false, error: "OpenAI rate limit or quota reached for images." };
    if (res.status === 404 || body?.error?.code === "model_not_found" || /does not exist/i.test(body?.error?.message ?? "")) {
      return { ok: false, error: `The image model ${model} isn't available to this OpenAI key. Set OPENAI_IMAGE_MODEL to one it can use.` };
    }
    if (body?.error?.code === "moderation_blocked") return { ok: false, error: "OpenAI declined to draw one of the illustrations." };
    return { ok: false, error: "OpenAI couldn't draw the illustrations." };
  }
  return { ok: true, bytes: Uint8Array.from(Buffer.from(body.data[0].b64_json, "base64")) };
}
