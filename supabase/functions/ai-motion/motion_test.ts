import { buildPrompt, parseInput, pickLessons, validate } from "./motion.ts";

const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const body = {
  modelName: "cell.glb", operations: [{ id: 0, mechanism: "Door", operation: "Open", start: 0, duration: 1 }],
  parts: [{ id: 0, name: "Door_panel", parent: null, size: [1, 2, 3], center: [0, 0, 0] }], images: ["AAAA", "not base64 !"],
};

Deno.test("input is bounded", () => {
  eq(parseInput({}), null);
  eq(parseInput({ ...body, parts: [] }), null);
  eq(parseInput(body)!.images.length, 1);
});

Deno.test("lessons for the same model or part come first", () => {
  const l = (model_name: string, part_name: string, note: string) => ({ model_name, part_name, mechanism: "", operation: "", link: {}, note });
  const picked = pickLessons([l("other.glb", "X", "no"), l("", "door_panel", "part"), l("cell.glb", "", "model")], parseInput(body)!);
  eq(picked.map((p) => p.note), ["model", "part"]);
});

Deno.test("answer keeps only known ids and bounded values", () => {
  const input = parseInput(body)!;
  const change = { op: 0, part: 0, type: "move", axis: "y", value: 150, carriedBy: 0, confidence: "x", basis: "x", reason: "r" };
  const out = validate(JSON.stringify({ reply: "ok", questions: ["q"], changes: [{ ...change, part: 9 }, change, change], lessons: [{ note: "" }, { note: "n", part: 9 }] }), input);
  eq(out.changes.length, 1);
  eq([out.changes[0].carriedBy, out.changes[0].confidence, out.changes[0].basis], [null, "low", "guess"]);
  eq(out.lessons, [{ note: "n", part: null, op: null }]);
  if (!buildPrompt(input, []).includes("Door_panel")) throw new Error("part missing");
});
