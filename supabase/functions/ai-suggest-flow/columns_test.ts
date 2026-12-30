import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { parseSheet, validateColumns } from "./columns.ts";

const rows = [{ row: 3, cells: { A: "x", B: "Start", C: "Dur" } }, { row: 4, cells: { A: "y", B: "0", C: "1" } }];

Deno.test("keeps only existing columns, each once", () => {
  const out = validateColumns(JSON.stringify({ start: "b", duration: "C", end: "C", cluster: "Z", operation: "A", firstDataRow: 4 }), rows);
  assertEquals(out.columns, { start: "B", duration: "C", end: "", cluster: "", operation: "A", remark: "" });
  assertEquals(out.firstDataRow, 4);
});
Deno.test("needs start and a second time column", () => {
  assertThrows(() => validateColumns(JSON.stringify({ start: "B" }), rows));
  assertEquals(parseSheet({ rows: [rows[0]] }), null);
});
