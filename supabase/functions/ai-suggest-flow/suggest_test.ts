import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseInput, validate, validateOrder } from "./suggest.ts";

const ops = [1, 2, 3].map((id) => ({ id, name: "op", equipment: "e", start: id, duration: 1 }));

Deno.test("drops unknown, self, duplicate and looping links", () => {
  const text = JSON.stringify({ links: [
    { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 2, to: 2 }, { from: 9, to: 1 },
    { from: 3, to: 1 }, { from: 2, to: 3 },
  ] });
  assertEquals(validate(text, ops, [{ from: 1, to: 2 }]).map((l) => [l.from, l.to]), [[2, 3]]);
});
Deno.test("rejects bad input", () => {
  assertEquals(parseInput({ operations: [ops[0]] }), null);
  assertEquals(parseInput({ operations: [ops[0], ops[0]] }), null);
  assertEquals(parseInput({ operations: ops })?.operations.length, 3);
});
Deno.test("lane order is always a full permutation", () => {
  const list = ["a", "b", "c"].map((equipment, id) => ({ id, name: "op", equipment, start: id, duration: 1 }));
  assertEquals(validateOrder(JSON.stringify({ order: ["c", "zz", "c", "a"] }), list).order, ["c", "a", "b"]);
});
