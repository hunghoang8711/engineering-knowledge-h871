// Runs one queued AI job in the background. Called by ai-gateway and pg_cron.
// Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY,
// H871_QUEUE_WORKER_SECRET, H871_GEMINI_DATA_PROCESSING_APPROVED.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { encodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import { runJob } from "../_shared/ai/run-job.ts";
import { loadExperience } from "../_shared/ai/experience.ts";
import { TASKS } from "../_shared/ai/tasks.ts";
import { isProjectDocumentPath } from "../process-analysis-queue/storage-path.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
const MAX_BYTES = 5 * 1024 * 1024;
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Errors thrown here are permanent for this file, so the job ends immediately.
class InputError extends Error {}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "METHOD_NOT_ALLOWED" }, 405);
  const secret = Deno.env.get("H871_QUEUE_WORKER_SECRET") || "";
  if (secret.length < 32 || req.headers.get("x-h871-worker-secret") !== secret) {
    return reply({ error: "WORKER_AUTHENTICATION_FAILED" }, 401);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!url || !serviceKey || !apiKey) return reply({ error: "WORKER_CONFIGURATION_INCOMPLETE" }, 503);
  if (Deno.env.get("H871_GEMINI_DATA_PROCESSING_APPROVED") !== "true") {
    return reply({ error: "AI_DATA_PROCESSING_NOT_APPROVED" }, 503);
  }
  let jobId: string | null = null;
  try { jobId = (await req.json())?.jobId ?? null; } catch { /* cron sends no job */ }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.rpc("ai_claim_job", { p_job_id: jobId, p_lease_seconds: 150 });
  if (error) return reply({ error: "QUEUE_CLAIM_FAILED" }, 503);
  const job = data?.[0];
  if (!job) return reply({ status: "idle" });

  EdgeRuntime.waitUntil(handleJob(admin, apiKey, job));
  return reply({ status: "accepted", jobId: job.id }, 202);
});

async function handleJob(admin: any, apiKey: string, job: any) {
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { error } = await admin.rpc(name, { p_job_id: job.id, p_lease_token: job.lease_token, ...args });
    if (error) throw new Error(`${name}_FAILED`);
  };
  const finish = (status: string, result: unknown, model: string | null, sha: string | null,
    code: string | null, message: string | null) =>
    rpc("ai_finish_job", {
      p_status: status, p_result: result, p_model: model, p_input_sha256: sha,
      p_error_code: code, p_error_message: message,
    });
  const release = (delay: number, mode: string, interactionId: string | null, code: string | null) =>
    rpc("ai_release_job", { p_delay_seconds: delay, p_mode: mode, p_interaction_id: interactionId, p_error_code: code });

  const task = Object.hasOwn(TASKS, job.task) ? TASKS[job.task] : null;
  try {
    if (!task) throw new InputError("UNKNOWN_TASK");
    await runJob(job, task, {
      apiKey,
      plan: Deno.env.get("H871_AI_PLAN") === "paid" ? "paid" : "free",
      modelOverride: Deno.env.get(job.depth === "deep" ? "H871_AI_MODELS_DEEP" : "H871_AI_MODELS_STANDARD"),
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      finish,
      release,
      log: async (event) => { await admin.from("ai_usage_events").insert(event); },
      findCached: async (sha) => {
        const { data } = await admin.from("ai_jobs").select("result,model")
          .eq("project_id", job.project_id).eq("task", job.task).eq("depth", job.depth)
          .eq("prompt_version", task.promptVersion).eq("input_sha256", sha).eq("status", "succeeded")
          .order("completed_at", { ascending: false }).limit(1).maybeSingle();
        return data?.result ? data : null;
      },
      loadInput: async () => {
        const [doc, project] = await Promise.all([
          admin.from("documents").select("project_id,title,relative_path").eq("id", job.document_id).maybeSingle(),
          admin.from("projects").select("name,code").eq("id", job.project_id).maybeSingle(),
        ]);
        if (doc.error || project.error) throw new Error("INPUT_LOOKUP_FAILED");
        if (!doc.data || !project.data || doc.data.project_id !== job.project_id) throw new InputError("DOCUMENT_LOOKUP_FAILED");
        const path = String(doc.data.relative_path || "");
        if (!isProjectDocumentPath(path, job.project_id)) throw new InputError("INVALID_STORAGE_PATH");
        const size = await admin.rpc("get_h871_project_document_size", { p_name: path });
        if (size.error) throw new Error("SIZE_LOOKUP_FAILED");
        if (!(Number(size.data) > 0 && Number(size.data) <= MAX_BYTES)) throw new InputError("FILE_SIZE_OUT_OF_RANGE");
        const file = await admin.storage.from("h871-project-documents").download(path);
        if (file.error || !file.data) throw new Error("FILE_DOWNLOAD_FAILED");
        const bytes = new Uint8Array(await file.data.arrayBuffer());
        const experience = await loadExperience(admin, "analysis");
        // The cache key covers the experience too: a new note means the same file is analysed afresh.
        const note = new TextEncoder().encode(experience), keyed = new Uint8Array(bytes.length + note.length);
        keyed.set(bytes);
        keyed.set(note, bytes.length);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", keyed));
        return {
          prompt: task.prompt({ projectName: project.data.name, projectCode: project.data.code, documentTitle: doc.data.title }) + experience,
          pdfBase64: encodeBase64(bytes),
          sha256: Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join(""),
        };
      },
    });
  } catch (error) {
    const code = error instanceof Error && /^[A-Za-z0-9_]+$/.test(error.message) ? error.message : "WORKER_FAILED";
    console.error(JSON.stringify({ function: "ai-worker", jobId: job.id, code }));
    try {
      if (!(error instanceof InputError) && job.attempt_count < job.max_attempts) {
        await release(20, job.mode, job.interaction_id, code);
      } else await finish("failed", null, null, null, code, "The AI worker could not process this document.");
    } catch { /* lease expiry lets pg_cron recover the job */ }
  }
}
