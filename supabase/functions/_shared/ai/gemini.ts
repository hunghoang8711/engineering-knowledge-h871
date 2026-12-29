// Gemini adapter. Adding another provider means adding a sibling with the same outcomes.
const BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface Request {
  model: string; prompt: string; pdfBase64: string;
  schema: Record<string, unknown>; thinking: string;
  images?: { mimeType: string; data: string }[];
}
export type Outcome =
  | { kind: "ok"; text: string; status: number; inputTokens?: number; outputTokens?: number; model?: string }
  | { kind: "pending"; interactionId: string; status: number }
  // next = try the following model; quota/busy/timeout = transient; fatal = do not retry.
  | { kind: "quota" | "busy" | "timeout" | "next" | "fatal" | "bad_output"; status: number; detail: string };

export type Fetcher = typeof fetch;

async function call(fetcher: Fetcher, url: string, key: string, body: unknown, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetcher(url, {
      method: body ? "POST" : "GET",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const raw = await response.text();
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* non-JSON error page */ }
    return { status: response.status, data, raw: raw.slice(0, 400) };
  } catch {
    return { status: 0, data: null, raw: controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR" };
  } finally {
    clearTimeout(timer);
  }
}

export function classify(status: number, raw: string): Outcome {
  const detail = raw.replace(/\s+/g, " ").slice(0, 300);
  if (status === 0) return { kind: raw === "TIMEOUT" ? "timeout" : "busy", status, detail };
  if (status === 429) return { kind: "quota", status, detail };
  if (status === 404) return { kind: "next", status, detail };
  if (status === 408 || status >= 500) return { kind: "busy", status, detail };
  return { kind: "fatal", status, detail };
}

// One-request path. If the model rejects the schema, repeat once without it.
export async function generate(key: string, req: Request, timeoutMs: number, fetcher: Fetcher = fetch): Promise<Outcome> {
  const body = (withSchema: boolean) => ({
    contents: [{ role: "user", parts: [{ text: req.prompt }, ...(req.pdfBase64 ? [{ inline_data: { mime_type: "application/pdf", data: req.pdfBase64 } }] : []), ...(req.images || []).map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.data } }))] }],
    generationConfig: {
      responseMimeType: "application/json",
      ...(withSchema ? { responseJsonSchema: req.schema } : {}),
      thinkingConfig: { thinkingLevel: req.thinking },
    },
  });
  const url = `${BASE}/models/${encodeURIComponent(req.model)}:generateContent`;
  const started = Date.now();
  let res = await call(fetcher, url, key, body(true), timeoutMs);
  if (res.status === 400 && /schema/i.test(res.raw)) {
    res = await call(fetcher, url, key, body(false), Math.max(1000, timeoutMs - (Date.now() - started)));
  }
  if (res.status !== 200) return classify(res.status, res.raw);
  const candidate = res.data?.candidates?.[0];
  const output = (candidate?.content?.parts || [])
    .filter((p: any) => !p.thought && typeof p.text === "string").map((p: any) => p.text).join("");
  const reason = String(candidate?.finishReason || "");
  if (!output || (reason && reason !== "STOP")) {
    return { kind: "bad_output", status: 200, detail: reason || "EMPTY_OUTPUT" };
  }
  return {
    kind: "ok", text: output, status: 200,
    inputTokens: res.data?.usageMetadata?.promptTokenCount,
    outputTokens: res.data?.usageMetadata?.candidatesTokenCount,
  };
}

// Background path for long documents: submit once, then poll by ID.
export async function submit(key: string, req: Request, fetcher: Fetcher = fetch): Promise<Outcome> {
  const res = await call(fetcher, `${BASE}/interactions`, key, {
    model: req.model,
    input: [{ type: "text", text: req.prompt }, { type: "document", data: req.pdfBase64, mime_type: "application/pdf" }],
    background: true,
    store: true,
    generation_config: { thinking_level: req.thinking },
    response_format: { type: "text", mime_type: "application/json", schema: req.schema },
  }, 60_000);
  if (res.status >= 200 && res.status < 300 && res.data?.id) {
    return { kind: "pending", interactionId: String(res.data.id), status: res.status };
  }
  return classify(res.status, res.raw);
}

export async function poll(key: string, interactionId: string, fetcher: Fetcher = fetch): Promise<Outcome> {
  const res = await call(fetcher, `${BASE}/interactions/${encodeURIComponent(interactionId)}`, key, null, 20_000);
  const pending: Outcome = { kind: "pending", interactionId, status: res.status };
  // A failed GET creates no new model request: keep the ID unless it is gone.
  if (res.status === 404 || res.status === 410) return { kind: "busy", status: res.status, detail: "INTERACTION_GONE" };
  if (res.status !== 200 || !res.data) return pending;
  const state = String(res.data.status || "");
  if (["failed", "cancelled", "incomplete", "requires_action", "requires_continuation"].includes(state)) {
    return { kind: "busy", status: 200, detail: `INTERACTION_${state.toUpperCase()}` };
  }
  if (state !== "completed") return pending;
  const output = (res.data.steps || [])
    .filter((s: any) => s?.type === "model_output").flatMap((s: any) => s.content || [])
    .filter((p: any) => p?.type === "text").map((p: any) => p.text).join("") || res.data.output_text || "";
  if (!output) return { kind: "bad_output", status: 200, detail: "EMPTY_OUTPUT" };
  return {
    kind: "ok", text: output, status: 200, model: res.data.model,
    inputTokens: res.data.usage?.total_input_tokens, outputTokens: res.data.usage?.total_output_tokens,
  };
}
