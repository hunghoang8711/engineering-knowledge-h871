// Motion Simulator assistant. The browser applies nothing without the user's confirmation.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY,
// H871_GEMINI_DATA_PROCESSING_APPROVED. Optional: H871_AI_MODELS_MOTION.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, isAccountActive, isAllowedOrigin } from "../enqueue-analysis/access-control.ts";
import { generate } from "../_shared/ai/gemini.ts";
import { loadExperience } from "../_shared/ai/experience.ts";
import { buildChartPrompt, CHART_SCHEMA, type ChartInput, parseChart, pickChartLessons, validateChart } from "./chart.ts";
import { buildPrompt, type Input, type Lesson, parseInput, pickLessons, SCHEMA, validate } from "./motion.ts";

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

  let input: Input | null = null, chart: ChartInput | null = null, body: unknown = null;
  try {
    body = await req.json();
  } catch { /* handled below */ }
  // "chart" reads the Time Chart against joints already built; no parts or pictures are sent.
  if ((body as { mode?: string } | null)?.mode === "chart") chart = parseChart(body);
  else input = parseInput(body);
  if (!input && !chart) return json({ error: "INVALID_REQUEST", message: "Cần ít nhất 1 công đoạn và 1 cụm (tối đa 150 công đoạn, 300 cụm)." }, 400);

  // Read with the caller's own rights. A missing table only means there is no experience yet.
  const stored = await userClient.from("motion_lessons")
    .select("model_name,part_name,mechanism,operation,link,note").order("created_at", { ascending: false }).limit(500);
  const saved = (stored.data || []) as Lesson[];
  const lessons = input ? pickLessons(saved, input) : pickChartLessons(saved, chart!);
  const experience = await loadExperience(userClient, "motion");

  const models = (Deno.env.get("H871_AI_MODELS_MOTION") || "gemini-3.6-flash,gemini-3.5-flash-lite")
    .split(",").map((m) => m.trim()).filter(Boolean);
  const request = chart
    ? { prompt: buildChartPrompt(chart, lessons) + experience, pdfBase64: "", schema: CHART_SCHEMA, thinking: "low" }
    : { prompt: buildPrompt(input!, lessons) + experience, pdfBase64: input!.pdfBase64, images: input!.images, schema: SCHEMA, thinking: "low" };
  let quota = false;
  const deadline = Date.now() + 130_000;
  for (const model of models) {
    const since = Date.now();
    if (deadline - since < 10_000) break;
    const outcome = await generate(apiKey, { ...request, model }, Math.min(80_000, deadline - since));
    await admin.from("ai_usage_events").insert({
      model, mode: "motion", http_status: outcome.status,
      outcome: "detail" in outcome ? `${outcome.kind}:${outcome.detail}`.slice(0, 300) : outcome.kind,
      latency_ms: Date.now() - since,
      input_tokens: outcome.kind === "ok" ? outcome.inputTokens ?? null : null,
      output_tokens: outcome.kind === "ok" ? outcome.outputTokens ?? null : null,
    });
    if (outcome.kind === "ok") {
      try {
        return chart
          ? json({ model, lessonsUsed: lessons.length, ...validateChart(outcome.text, chart) })
          : json({ model, lessonsUsed: lessons.length, ...validate(outcome.text, input!) });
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
