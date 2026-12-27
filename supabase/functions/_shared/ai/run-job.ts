// Executes one claimed job. All I/O is injected so retry rules can be tested.
import * as gemini from "./gemini.ts";
import { type AiTask, type Depth, modelChain, type Plan } from "./tasks.ts";
import { parseModelJson } from "../../process-analysis-queue/analysis-result.ts";

export interface Job {
  id: string; depth: Depth; mode: "direct" | "background"; interaction_id: string | null;
  model: string | null; attempt_count: number; max_attempts: number; use_cache: boolean;
  created_at: string;
}
export interface Deps {
  apiKey: string; plan: Plan; modelOverride?: string; fetcher?: typeof fetch;
  now(): number; sleep(ms: number): Promise<void>;
  loadInput(): Promise<{ prompt: string; pdfBase64: string; sha256: string }>;
  findCached(sha256: string): Promise<{ result: Record<string, unknown>; model: string } | null>;
  log(event: Record<string, unknown>): Promise<void>;
  release(delaySeconds: number, mode: Job["mode"], interactionId: string | null, errorCode: string | null): Promise<void>;
  finish(status: "succeeded" | "failed" | "quota_exhausted", result: Record<string, unknown> | null,
    model: string | null, sha256: string | null, errorCode: string | null, message: string | null): Promise<void>;
}

// Supabase Free stops a worker after 150 s, so all waiting ends before that.
export const BUDGET_MS = 115_000;
export const POLL_MS = 4_000;
export const MAX_JOB_AGE_MS = 20 * 60_000;

export async function runJob(job: Job, task: AiTask, deps: Deps): Promise<void> {
  const started = deps.now();
  const remaining = () => BUDGET_MS - (deps.now() - started);
  // Every new attempt starts at the next model, so a timeout or a failed background
  // run does not repeat on the same one.
  const models = modelChain(task, deps.plan, job.depth, deps.modelOverride);
  const first = Math.max(0, job.attempt_count - 1) % models.length;
  const chain = [...models.slice(first), ...models.slice(0, first)];
  const attemptsLeft = job.attempt_count < job.max_attempts;
  let sha256: string | null = null;

  const record = (model: string, mode: string, outcome: gemini.Outcome, since: number) =>
    deps.log({
      job_id: job.id, model, mode, http_status: outcome.status,
      outcome: "detail" in outcome ? `${outcome.kind}:${outcome.detail}`.slice(0, 300) : outcome.kind,
      latency_ms: deps.now() - since,
      input_tokens: outcome.kind === "ok" ? outcome.inputTokens ?? null : null,
      output_tokens: outcome.kind === "ok" ? outcome.outputTokens ?? null : null,
    });

  // Retry later while attempts remain, otherwise end the job with a clear reason.
  const retry = async (code: string, delay: number, mode: Job["mode"], message: string) => {
    if (attemptsLeft) return await deps.release(delay, mode, null, code);
    await deps.finish(code === "GEMINI_QUOTA_EXHAUSTED" ? "quota_exhausted" : "failed", null, null, sha256, code, message);
  };

  const complete = async (output: string, model: string) => {
    let result: Record<string, unknown>;
    try {
      result = task.normalize(parseModelJson(output));
    } catch {
      return await retry("MODEL_OUTPUT_INVALID", 5, job.mode, "The model did not return a usable analysis.");
    }
    await deps.finish("succeeded", result, model, sha256, null, null);
  };

  // Poll until done or out of time; the cron call resumes an unfinished job.
  const follow = async (interactionId: string, model: string, since: number) => {
    while (remaining() > POLL_MS) {
      await deps.sleep(POLL_MS);
      const outcome = await gemini.poll(deps.apiKey, interactionId, deps.fetcher);
      if (outcome.kind === "pending") continue;
      // A resumed job may have been submitted with a fallback; trust Google's answer.
      const used = (outcome.kind === "ok" && outcome.model?.replace(/^models\//, "")) || model;
      await record(used, "background", outcome, since);
      if (outcome.kind === "ok") return await complete(outcome.text, used);
      return await retry("GEMINI_INTERACTION_FAILED", 10, "background",
        `Gemini không hoàn tất phân tích (${model}: ${outcome.detail}). Hãy thử lại sau.`);
    }
    if (deps.now() - Date.parse(job.created_at) > MAX_JOB_AGE_MS) {
      return await deps.finish("failed", null, model, sha256, "GEMINI_TOO_SLOW", "Gemini chạy quá 20 phút nên đã dừng. Hãy thử lại sau.");
    }
    await deps.release(15, "background", interactionId, null);
  };

  if (job.interaction_id) return await follow(job.interaction_id, chain[0], started);

  const input = await deps.loadInput();
  sha256 = input.sha256;
  if (job.use_cache) {
    const hit = await deps.findCached(input.sha256);
    if (hit) return await deps.finish("succeeded", hit.result, hit.model, sha256, null, null);
  }

  let sawQuota = false;
  let last = "";
  for (const model of chain) {
    if (remaining() < 15_000) break;
    const request = {
      model, prompt: input.prompt, pdfBase64: input.pdfBase64,
      schema: task.schema, thinking: task.thinking[job.depth],
    };
    const since = deps.now();
    const outcome = job.mode === "direct"
      ? await gemini.generate(deps.apiKey, request, remaining(), deps.fetcher)
      : await gemini.submit(deps.apiKey, request, deps.fetcher);
    await record(model, job.mode, outcome, since);
    if (outcome.kind === "ok") return await complete(outcome.text, model);
    if (outcome.kind === "pending") return await follow(outcome.interactionId, model, since);
    last = outcome.detail;
    if (outcome.kind === "fatal") {
      return await deps.finish("failed", null, model, sha256, "GEMINI_REQUEST_REJECTED", `HTTP ${outcome.status}: ${last}`);
    }
    if (outcome.kind === "timeout") return await retry("GEMINI_TIMEOUT", 0, "background", "Gemini phản hồi quá chậm. Hãy thử lại sau.");
    if (outcome.kind === "bad_output") return await retry("MODEL_OUTPUT_INVALID", 5, job.mode, last);
    if (outcome.kind === "quota") sawQuota = true;
  }
  if (sawQuota) {
    return await retry("GEMINI_QUOTA_EXHAUSTED", 65, job.mode,
      "Đã hết quota Gemini miễn phí. Hệ thống không tự chuyển sang trả phí.");
  }
  await retry("GEMINI_UNAVAILABLE", 20 * job.attempt_count, job.mode, last || "Gemini was not available.");
}
