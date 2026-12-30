const assert = require("assert");
const M = require("../../frontend/tools/motion-core.js");
const r = M.recordsFromText("A\tOut\t0\t1\nA\tBack\t2\t1\nA\tOut\t4\t0,5\nbad\trow\tx\t1");
assert.strictEqual(r.length, 3);
assert.strictEqual(r[2].key, "A|Out|1");
assert.strictEqual(M.cycleTime(r), 4.5);
const links = { "A|Out|0": { node: "n", type: "move", axis: "x", value: 100 }, "A|Back|0": { node: "n", type: "move", axis: "x", value: -100 } };
assert.strictEqual(M.poseAt(r, links, 0.5).n.move[0], 50);
assert.strictEqual(M.poseAt(r, links, 1.5).n.move[0], 100);
assert.strictEqual(M.poseAt(r, links, 3).n.move[0], 0);
let c = M.checks(r, links, new Set(["n"]));
assert.ok(c.length === 1 && /chưa gắn/.test(c[0].text));
links["A|Out|1"] = { node: "n", type: "move", axis: "x", value: 10 };
assert.ok(M.checks(r, links, new Set(["n"])).some((x) => /không về vị trí đầu/.test(x.text)));
assert.deepStrictEqual(M.carryChain("a/b/c", {}, new Set(["a", "a/b/c"])), ["a"]);
assert.deepStrictEqual(M.carryChain("g", { g: "x", x: "g" }, new Set()), ["x"]);
const snap = { sheetOrder: ["s"], sheets: { s: { cellData: { 1: { 0: { v: "M" }, 1: { v: "Op" }, 2: { v: 1 }, 3: { v: 2 } } } } } };
const fromSheet = M.recordsFromChart({ univerSnapshot: snap, dataRangeConfig: { cluster: "A2:A3", operation: "B2:B3", start: "C2:C3", duration: "D2:D3" } });
assert.deepStrictEqual([fromSheet.length, fromSheet[0].end], [1, 3]);
assert.strictEqual(M.recordsFromChart({ rows: [{ cluster: "M", activity: "Op", start: "0", duration: "", end: "2" }] })[0].duration, 2);
console.log("motion-core: all checks passed");
// Turning the model four times about one axis restores the setup; one turn maps the axes.
let s = { links: { k: { node: "n", type: "move", axis: "y", value: 5 } }, pivots: { n: [1, 2, 3] } };
const once = M.turnSetup(s.links, s.pivots, "x");
assert.deepStrictEqual([once.links.k.axis, once.links.k.value, once.pivots.n], ["z", 5, [1, -3, 2]]);
for (const about of ["x", "y", "z"]) {
  let r4 = s;
  for (let i = 0; i < 4; i++) r4 = M.turnSetup(r4.links, r4.pivots, about);
  assert.deepStrictEqual(r4, s);
}
console.log("motion-core: turn checks passed");
// Go/return pairing
const p = M.recordsFromText("Door\tOpen\t0\t1\nPusher\tForward\t1\t1\nArm\tSwing to chute\t2\t1\nPusher\tBack\t3\t1\nArm\tReturn\t4\t1\nDoor\tClose\t5\t1\nXL\tĐi xuống\t0\t1\nXL\tĐi lên\t1\t1\nXL\tSpin\t2\t1");
assert.deepStrictEqual(M.pairOperations(p).map((x) => x.join(">")).sort(), ["Arm|Swing to chute|0>Arm|Return|0", "Door|Open|0>Door|Close|0", "Pusher|Forward|0>Pusher|Back|0", "XL|Đi xuống|0>XL|Đi lên|0"].sort());
const go = { node: "n", type: "move", axis: "x", value: 90, estimated: true };
let done = M.completePairs(p, { "Pusher|Forward|0": go });
assert.deepStrictEqual([done.links["Pusher|Back|0"].value, done.links["Pusher|Back|0"].estimated, done.filled], [-90, true, ["Pusher|Back|0"]]);
done = M.completePairs(p, { "Pusher|Forward|0": go, "Pusher|Back|0": { ...go, value: -40 } }, new Set(["Pusher|Back|0"]));
assert.strictEqual(done.links["Pusher|Forward|0"].value, 40, "a locked return drives the go");
done = M.completePairs(p, { "Pusher|Forward|0": go, "Pusher|Back|0": go }, new Set(["Pusher|Forward|0", "Pusher|Back|0"]));
assert.strictEqual(done.filled.length, 0);
console.log("motion-core: pairing checks passed");
// Group corrections
let g = { "Pusher|Forward|0": go, "Pusher|Back|0": { ...go, value: -90, confirmed: true } };
const grp = M.groupsOf(p, g);
assert.deepStrictEqual([grp.length, grp[0].keys.length, grp[0].stroke, grp[0].axis], [1, 2, 90, "x"]);
assert.deepStrictEqual(Object.values(M.reverse(g, grp[0].keys)).map((l) => [l.value, l.confirmed]), [[-90, undefined], [90, undefined]]);
assert.deepStrictEqual(Object.values(M.setStroke(g, grp[0].keys, 40)).map((l) => [l.value, l.estimated]), [[40, false], [-40, false]]);
assert.strictEqual(M.setAxis(g, grp[0].keys, "z")["Pusher|Back|0"].axis, "z");
const mp = M.mirrorPartners(p, g, new Set(["Pusher|Back|0"]));
assert.deepStrictEqual([mp.links["Pusher|Forward|0"].value, mp.filled], [90, ["Pusher|Forward|0"]]);
assert.strictEqual(M.mirrorPartners(p, g, new Set(["Pusher|Back|0", "Pusher|Forward|0"])).filled.length, 0);
assert.strictEqual(M.mirrorPartners(p, g, new Set(["Pusher|Forward|0"]), true).filled.length, 0);
console.log("motion-core: review checks passed");
// Field fixes: "về" as a destination is not a return; summary rows are not operations
const vn = M.recordsFromText("Kep\tRút SP ra khỏi mâm cặp\t0\t1\nKep\tXoay hạ, đưa SP về máng\t1\t1\nKep\tXoay về vị trí ban đầu\t2\t1\n\tKết thúc vòng\t3\t0\nKết thúc vòng\t\t3\t0\nEnd effector\tEnd\t3\t1");
assert.deepStrictEqual(vn.map((r) => r.mechanism), ["Kep", "Kep", "Kep", "End effector"]);
assert.deepStrictEqual(M.pairOperations(vn), [[vn[1].key, vn[2].key]]);
console.log("motion-core: field checks passed");
