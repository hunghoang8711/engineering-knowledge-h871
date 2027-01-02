import { buildChartPrompt, parseChart, pickChartLessons, validateChart } from "./chart.ts";

const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const body = {
  mode: "chart", modelName: "cell.stp", hasProduct: true,
  operations: [{ id: 0, mechanism: "Arm", operation: "Grip part", start: 0, duration: 1 }],
  joints: [{ id: "j1", name: "Arm_slide", type: "slide", min: 0, max: 150 }, { id: "j9", name: "Fixed", type: "none" }],
};

Deno.test("chart input is bounded and keeps moving joints only", () => {
  eq(parseChart({}), null);
  eq(parseChart({ ...body, joints: [] }), null);
  eq(parseChart(body)!.joints.map((j) => j.id), ["j1"]);
  if (!buildChartPrompt(parseChart(body)!).includes("Arm_slide")) throw new Error("joint missing");
});

Deno.test("chart answer keeps only known joints and steps", () => {
  const input = parseChart(body)!;
  const reading = {
    op: 0, note: "n", confidence: "x",
    actions: [{ joint: "j1", to: "B", value: 80 }, { joint: "j1", to: "A" }, { joint: "j7", to: "B" }],
    product: [{ do: "grab", joint: "j7" }, { do: "fall", joint: "j1" }, { do: "fly" }],
  };
  const out = validateChart(JSON.stringify({ readings: [{ ...reading, op: 5 }, reading, reading] }), input);
  eq(out.readings, [{ op: 0, actions: [{ joint: "j1", to: "B", value: 80 }], product: [{ do: "fall", carrier: "j1" }], note: "n", confidence: "low" }]);
});

Deno.test("saved corrections of the same operation come first and reach the prompt", () => {
  const input = parseChart(body)!;
  const l = (operation: string, mechanism: string, note: string) => ({ model_name: "", part_name: "", mechanism, operation, link: {}, note });
  const picked = pickChartLessons([l("Other", "Else", ""), l("", "Arm", "mech"), l("grip part", "", "op")], input);
  eq(picked.map((x) => x.note), ["op", "mech"]);
  if (!buildChartPrompt(input, picked).includes('"note":"op"')) throw new Error("lesson missing");
});
