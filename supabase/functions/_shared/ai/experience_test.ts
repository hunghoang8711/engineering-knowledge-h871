import { BUILTIN, experienceBlock, loadExperience } from "./experience.ts";

const has = (text: string, part: string) => { if (!text.includes(part)) throw new Error(`missing ${part}`); };

Deno.test("each AI gets the common rules, its own and the saved notes of its scope", () => {
  const block = experienceBlock("flow", [{ scope: "flow", note: "kiểm tra\n cửa" }, { scope: "motion", note: "không lấy" }, { scope: "all", note: "chung" }]);
  has(block, BUILTIN.all[0]);
  has(block, BUILTIN.flow[0]);
  has(block, "- kiểm tra cửa");
  has(block, "- chung");
  if (block.includes("không lấy") || block.includes(BUILTIN.motion[0])) throw new Error("other scope leaked");
});

Deno.test("no table still gives the built-in rules", async () => {
  has(await loadExperience({ from: () => { throw new Error("no table"); } }, "analysis"), BUILTIN.analysis[0]);
});
