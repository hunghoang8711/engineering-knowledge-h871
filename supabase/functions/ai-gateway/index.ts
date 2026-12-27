// Single entry point for browser AI requests: authorise, queue, wake the worker.
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
// H871_QUEUE_WORKER_SECRET, H871_GEMINI_DATA_PROCESSING_APPROVED.
// Optional: H871_AI_PLAN (free|paid), H871_AI_MODE (direct|background).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, isAccountActive, isAllowedOrigin } from "../enqueue-analysis/access-control.ts";
import { modelChain, TASKS } from "../_shared/ai/tasks.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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
  const secret = Deno.env.get("H871_QUEUE_WORKER_SECRET") || "";
  if (!url || !anonKey || !serviceKey || secret.length < 32) {
    return json({ error: "SERVER_CONFIGURATION_INCOMPLETE" }, 503);
  }
  if (Deno.env.get("H871_GEMINI_DATA_PROCESSING_APPROVED") !== "true") {
    return json({ error: "AI_DATA_PROCESSING_NOT_APPROVED" }, 503);
  }
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "AUTHENTICATION_REQUIRED" }, 401);

  let payload: Record<string, unknown>;
  try { payload = await req.json() ?? {}; } catch { return json({ error: "INVALID_JSON" }, 400); }
  const field = (k: string) => typeof payload[k] === "string" ? (payload[k] as string).trim() : "";
  const taskName = field("task") || "document_analysis";
  const task = Object.hasOwn(TASKS, taskName) ? TASKS[taskName] : null;
  const projectId = field("projectId");
  const documentId = field("documentId");
  const idempotencyKey = field("idempotencyKey");
  const depth = field("depth") === "deep" ? "deep" : "standard";
  if (!task || ![projectId, documentId, idempotencyKey].every((v) => UUID_RE.test(v))) {
    return json({ error: "INVALID_REQUEST" }, 400);
  }

  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const userClient = createClient(url, anonKey, { ...options, global: { headers: { Authorization: authorization } } });
  const admin = createClient(url, serviceKey, options);

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "INVALID_SESSION" }, 401);
  const userId = userData.user.id;
  const [account, role, document] = await Promise.all([
    admin.from("hub_user_accounts").select("status").eq("user_id", userId).maybeSingle(),
    admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle(),
    admin.from("documents").select("project_id,file_type,original_filename").eq("id", documentId).maybeSingle(),
  ]);
  if (account.error || role.error || document.error) return json({ error: "LOOKUP_FAILED" }, 500);
  if (!isAccountActive(account.data?.status)) return json({ error: "ACCOUNT_DISABLED" }, 403);
  if (!role.data || !["admin", "editor"].includes(role.data.role)) return json({ error: "EDITOR_ROLE_REQUIRED" }, 403);
  const doc = document.data;
  if (!doc || doc.project_id !== projectId) return json({ error: "DOCUMENT_NOT_FOUND_FOR_PROJECT" }, 404);
  const isPdf = ["pdf", "application/pdf"].includes(String(doc.file_type || "").toLowerCase()) ||
    String(doc.original_filename || "").toLowerCase().endsWith(".pdf");
  if (!isPdf) return json({ error: "UNSUPPORTED_FILE_TYPE" }, 415);

  const plan = Deno.env.get("H871_AI_PLAN") === "paid" ? "paid" : "free";
  const override = Deno.env.get(depth === "deep" ? "H871_AI_MODELS_DEEP" : "H871_AI_MODELS_STANDARD");
  const { data, error } = await admin.rpc("ai_enqueue_job", {
    p_task: taskName, p_project_id: projectId, p_document_id: documentId, p_user_id: userId,
    p_idempotency_key: idempotencyKey, p_depth: depth, p_use_cache: payload.useCache === true,
    p_prompt_version: task.promptVersion, p_model: modelChain(task, plan, depth, override)[0],
    // Deep models can outlast a worker's 150 s, so Google runs them in the background.
    p_mode: depth === "deep" || Deno.env.get("H871_AI_MODE") === "background" ? "background" : "direct",
  });
  const job = Array.isArray(data) ? data[0] : null;
  if (error || !job) {
    console.error(JSON.stringify({ function: "ai-gateway", stage: "enqueue_failed", code: error?.code || "NO_ROW" }));
    return json({ error: "ANALYSIS_QUEUE_NOT_READY", message: "The AI queue is not installed. No AI request was sent." }, 503);
  }

  // The worker answers immediately; pg_cron recovers the job if this call is lost.
  EdgeRuntime.waitUntil(
    fetch(`${url.replace(/\/$/, "")}/functions/v1/ai-worker`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-h871-worker-secret": secret },
      body: JSON.stringify({ jobId: job.job_id }),
    }).then((r) => r.body?.cancel()).catch(() => console.error("ai-gateway worker_kick_failed")),
  );
  return json({ jobId: job.job_id, analysisId: job.analysis_id, status: job.job_status, created: job.was_created }, 202);
});
