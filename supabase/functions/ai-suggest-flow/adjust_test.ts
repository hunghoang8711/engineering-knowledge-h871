import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { validatePlan } from "./adjust.ts";

const ops = [1, 2, 3].map((id) => ({ id, name: "op", equipment: "e", start: id, duration: 1 }));

Deno.test("drops unknown ids, loops and unknown equipment", () => {
  const plan = validatePlan(JSON.stringify({
    addLinks: [{ from: 2, to: 1 }, { from: 2, to: 3 }, { from: 9, to: 1 }],
    mainPath: [1, 9], sides: [{ equipment: "zz", side: "before" }],
  }), ops, [{ from: 1, to: 2 }]);
  assertEquals(plan.addLinks.map((l) => [l.from, l.to]), [[2, 3]]);
  assertEquals([plan.mainPath, plan.sides], [[1], []]);
});
