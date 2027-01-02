// Suggests Time Chart dependency links. Small text request, so it answers synchronously.
// The browser applies nothing without the user's confirmation.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY,
// H871_GEMINI_DATA_PROCESSING_APPROVED. Optional: H871_AI_MODELS_STANDARD.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, isAccountActive, isAllowedOrigin } from "../enqueue-analysis/access-control.ts";
import { loadExperience } from "../_shared/ai/experience.ts";
import { generate } from "../_shared/ai/gemini.ts";
import { buildColumnsPrompt, COLUMNS_SCHEMA, parseSheet, validateColumns } from "./columns.ts";
import { ADJUST_SCHEMA, buildAdjustPrompt, parseRequest, validatePlan } from "./adjust.ts";
import { buildOrderPrompt, buildPrompt, ORDER_SCHEMA, parseInput, SCHEMA, validate, validateOrder } from "./suggest.ts";

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const cors = getCorsHeaders(origin);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (!isAllowedOrigin(origin)) return json({ error: "ORIGIN_NOT_ALLOWED" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!url || !anonKey || !serviceKey || !apiKey) return json({ error: "SERVER_CONFIGURATION_INCOMPLETE" }, 503);
  if (Deno.env.get("H871_GEMINI_DATA_PROCESSING_APPROVED") !== "true") {
    return json({ error: "AI_DATA_PROCESSING_NOT_APPROVED" }, 503);
  }
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "AUTHENTICATION_REQUIRED" }, 401);

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const userClient = createClient(url, anonKey, { ...options, global: { headers: { Authorization: authorization } } });
  const admin = createClient(url, serviceKey, options);
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "INVALID_SESSION" }, 401);
  const [account, role] = await Promise.all([
    admin.from("hub_user_accounts").select("status").eq("user_id", userData.user.id).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", userData.user.id).maybeSingle(),
  ]);
  if (account.error || role.error) return json({ error: "LOOKUP_FAILED" }, 500);
  if (!isAccountActive(account.data?.status)) return json({ error: "ACCOUNT_DISABLED" }, 403);
  if (!role.data || !["admin", "editor"].includes(role.data.role)) return json({ error: "EDITOR_ROLE_REQUIRED" }, 403);

  let input: ReturnType<typeof parseInput> = null;
  let sheet: ReturnType<typeof parseSheet> = null;
  let task = "";
  let wish: ReturnType<typeof parseRequest> = null;
  try {
    const body = await req.json();
    task = body?.task ?? "";
    if (task === "columns") sheet = parseSheet(body);
    else input = parseInput(body);
    if (task === "adjust") wish = parseRequest(body);
  } catch { /* handled below */ }
  const arrange = task === "arrange";
  if ((!input && !sheet) || (task === "adjust" && !wish)) {
    return json({ error: "INVALID_REQUEST", message: sheet === null && task === "columns"
      ? "Cần từ 2 đến 40 dòng dữ liệu." : "Cần từ 2 đến 150 công đoạn hợp lệ." }, 400);
  }

  const models = (Deno.env.get("H871_AI_MODELS_STANDARD") || "gemini-3.5-flash-lite,gemini-3.1-flash-lite")
    .split(",").map((m) => m.trim()).filter(Boolean);
  const prompt = wish ? buildAdjustPrompt(input!.operations, input!.existing, wish) : sheet ? buildColumnsPrompt(sheet) : (arrange ? buildOrderPrompt : buildPrompt)(input!.operations, input!.existing);
  const schema = wish ? ADJUST_SCHEMA : sheet ? COLUMNS_SCHEMA : arrange ? ORDER_SCHEMA : SCHEMA;
  const request = { prompt: prompt + await loadExperience(userClient, "flow"), pdfBase64: "", schema, thinking: "low" };
  let quota = false;
  for (const model of models) {
    const since = Date.now();
    const outcome = await generate(apiKey, { ...request, model }, 45_000);
    await admin.from("ai_usage_events").insert({
      model, mode: wish ? "flow_adjust" : sheet ? "chart_columns" : arrange ? "flow_arrange" : "flow_links", http_status: outcome.status,
      outcome: "detail" in outcome ? `${outcome.kind}:${outcome.detail}`.slice(0, 300) : outcome.kind,
      latency_ms: Date.now() - since,
      input_tokens: outcome.kind === "ok" ? outcome.inputTokens ?? null : null,
      output_tokens: outcome.kind === "ok" ? outcome.outputTokens ?? null : null,
    });
    if (outcome.kind === "ok") {
      try {
        if (wish) return json({ model, plan: validatePlan(outcome.text, input!.operations, input!.existing) });
        if (sheet) return json({ model, ...validateColumns(outcome.text, sheet) });
        return json(arrange
          ? { model, ...validateOrder(outcome.text, input!.operations) }
          : { model, links: validate(outcome.text, input!.operations, input!.existing) });
      } catch {
        return json({ error: "MODEL_OUTPUT_INVALID", message: "AI trả về dữ liệu không đọc được, hãy thử lại." }, 502);
      }
    }
    quota ||= outcome.kind === "quota";
    if (outcome.kind === "fatal") break;
  }
  return quota
    ? json({ error: "GEMINI_QUOTA_EXHAUSTED", message: "Đã hết quota Gemini miễn phí, thử lại sau." }, 429)
    : json({ error: "GEMINI_UNAVAILABLE", message: "Gemini chưa phản hồi, hãy thử lại." }, 502);
});
