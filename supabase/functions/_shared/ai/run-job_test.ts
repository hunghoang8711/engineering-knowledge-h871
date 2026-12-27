import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { type Deps, type Job, runJob } from "./run-job.ts";
import { TASKS } from "./tasks.ts";

const task = TASKS.document_analysis;
const good = JSON.stringify({ summary: "ok", document_review: { coverage_status: "complete" } });
const answer = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }] }));
const err = (status: number, body = "x") => new Response(body, { status });

function setup(responses: Response[], job: Partial<Job> = {}, cached = false) {
  const events: unknown[][] = [];
  const urls: string[] = [];
  let clock = 0;
  const deps: Deps = {
    apiKey: "k", plan: "free",
    fetcher: ((url: string) => {
      urls.push(String(url));
      return Promise.resolve(responses.shift() ?? err(500));
    }) as typeof fetch,
    now: () => clock,
    sleep: (ms) => { clock += ms; return Promise.resolve(); },
    loadInput: () => Promise.resolve({ prompt: "p", pdfBase64: "QQ==", sha256: "h" }),
    findCached: () => Promise.resolve(cached ? { result: { summary: "c" }, model: "m" } : null),
    log: () => Promise.resolve(),
    release: (delay, mode, id, code) => { events.push(["release", delay, mode, id, code]); return Promise.resolve(); },
    finish: (status, _r, model, _s, code) => { events.push(["finish", status, model, code]); return Promise.resolve(); },
  };
  const full: Job = {
    id: "j", depth: "standard", mode: "direct", interaction_id: null, model: null,
    attempt_count: 1, max_attempts: 3, use_cache: false, created_at: new Date(0).toISOString(), ...job,
  };
  return { events, urls, run: () => runJob(full, task, deps) };
}

Deno.test("direct success finishes at once", async () => {
  const t = setup([answer(good)]);
  await t.run();
  assertEquals(t.events, [["finish", "succeeded", "gemini-3.5-flash-lite", null]]);
});
Deno.test("quota on the first model falls back to the second", async () => {
  const t = setup([err(429), answer(good)]);
  await t.run();
  assertEquals(t.events, [["finish", "succeeded", "gemini-3.1-flash-lite", null]]);
});
Deno.test("quota everywhere requeues, then ends as quota_exhausted", async () => {
  const first = setup([err(429), err(429)]);
  await first.run();
  assertEquals(first.events, [["release", 65, "direct", null, "GEMINI_QUOTA_EXHAUSTED"]]);
  const final = setup([err(429), err(429)], { attempt_count: 3 });
  await final.run();
  assertEquals(final.events, [["finish", "quota_exhausted", null, "GEMINI_QUOTA_EXHAUSTED"]]);
});
Deno.test("broken JSON can never loop forever", async () => {
  const t = setup([answer("not json")], { attempt_count: 3 });
  await t.run();
  assertEquals(t.events, [["finish", "failed", null, "MODEL_OUTPUT_INVALID"]]);
});
Deno.test("a rejected request is not retried", async () => {
  const t = setup([err(403, "denied")]);
  await t.run();
  assertEquals(t.events[0].slice(0, 2), ["finish", "failed"]);
  assertEquals(t.urls.length, 1);
});
Deno.test("schema rejection repeats without the schema", async () => {
  const t = setup([err(400, "invalid schema"), answer(good)]);
  await t.run();
  assertEquals(t.events[0].slice(0, 2), ["finish", "succeeded"]);
});
Deno.test("cache hit makes no model call", async () => {
  const t = setup([], { use_cache: true }, true);
  await t.run();
  assertEquals(t.urls.length, 0);
});
Deno.test("background job is polled in the same run", async () => {
  const t = setup([
    new Response(JSON.stringify({ id: "i1" })),
    new Response(JSON.stringify({ status: "in_progress" })),
    new Response(JSON.stringify({ status: "completed", output_text: good })),
  ], { mode: "background" });
  await t.run();
  assertEquals(t.events[0].slice(0, 2), ["finish", "succeeded"]);
});
Deno.test("unfinished background job keeps its interaction id", async () => {
  const t = setup(Array.from({ length: 40 }, () => new Response(JSON.stringify({ status: "in_progress" }))),
    { interaction_id: "i1", mode: "background" });
  await t.run();
  assertEquals(t.events, [["release", 15, "background", "i1", null]]);
});
Deno.test("second direct attempt uses the fallback model", async () => {
  const t = setup([answer(good)], { depth: "deep", attempt_count: 2 });
  await t.run();
  assertEquals(t.events, [["finish", "succeeded", "gemini-3.6-flash", null]]);
});
Deno.test("a resumed job records the model Google actually ran", async () => {
  const t = setup(
    [new Response(JSON.stringify({ status: "completed", model: "models/gemini-3.6-flash", output_text: good }))],
    { depth: "deep", mode: "background", attempt_count: 1, interaction_id: "i1" },
  );
  await t.run();
  assertEquals(t.events, [["finish", "succeeded", "gemini-3.6-flash", null]]);
});
