const assert = require("assert");
const P = require("../../frontend/tools/motion-parts.js");
const read = (n) => { const r = P.readName(n); return r && [r.kind, r.bore ?? null, r.stroke ?? r.angle ?? null]; };
[
  ["CDQ2B32-50DZ", "cylinder", 32, 50], ["CDM2B20_100Z#2", "cylinder", 20, 100], ["CDG1BN32-100Z", "cylinder", 32, 100], ["MDBB40-100Z", "cylinder", 40, 100],
  ["CP96SDB32-160", "cylinder", 32, 160], ["CXSM20-30", "cylinder", 20, 30], ["MGPM20-50Z", "guided", 20, 50], ["MXS16-50A", "slide", 16, 50], ["MY1B25-300", "rodless", 25, 300],
  ["SC63x100", "cylinder", 63, 100], ["SDA32X50-S", "cylinder", 32, 50], ["MAL20×75", "cylinder", 20, 75], ["TN16x30", "cylinder", 16, 30], ["DSBC-40-200", "cylinder", 40, 200]
].forEach(([name, ...want]) => assert.deepStrictEqual(read(name), want, name));
assert.deepStrictEqual(read("CDRB2BW30-180S"), ["rotary", null, 180]);
assert.deepStrictEqual(read("MSQB30A"), ["rotary", null, null]);
["Rail_HGR20", "LM guide", "MGN12H", "Ray trượt"].forEach((n) => assert.strictEqual(read(n)[0], "guide", n));
["Hinge_shaft", "Trục quay", "chốt bản lề"].forEach((n) => assert.strictEqual(read(n)[0], "shaft", n));
["Door_panel", "M8x30", "MA10x20x3", "Plate 100x50", "Bracket-32-100", "Base", "Spray nozzle", "SC33x10", "Pusher_rod"].forEach((n) => assert.strictEqual(P.readName(n), null, n));

const box = (min, max) => ({ min, max });
const info = P.readName("CDQ2B32-50");
assert.deepStrictEqual(P.axisOf(info, box([0, 0, 0], [180, 50, 60]), [{ name: "Body", box: box([0, 0, 0], [60, 50, 60]) }, { name: "Piston_rod", box: box([60, 20, 20], [180, 30, 30]) }]), { axis: "x", sign: 1, how: "theo vị trí ty" });
assert.strictEqual(P.axisOf(info, box([0, 0, 0], [50, 60, 55])), null);
assert.strictEqual(P.axisOf({ kind: "guide" }, box([0, 0, 0], [20, 20, 400])).axis, "z");

const parts = [{ path: "M/St/CDQ2B32-50", kind: "cylinder", stroke: 50, box: box([0, 0, 0], [10, 10, 10]) }, { path: "Rail", kind: "guide", box: box([200, 0, 0], [600, 10, 10]) }, { path: "Hinge_shaft", kind: "shaft", box: box([0, 0, 0], [5, 50, 5]) }];
assert.deepStrictEqual(P.match("M/St/CDQ2B32-50/Rod", null, "move", parts).map((p) => [p.path, p.rank]), [["M/St/CDQ2B32-50", 0]]);
assert.strictEqual(P.match("M/St/Plate", null, "move", parts)[0].rank, 1);
assert.strictEqual(P.match("M/Plate", null, "move", parts).length, 0);
assert.strictEqual(P.match("Carriage", box([195, 0, 0], [260, 40, 40]), "move", parts)[0].path, "Rail");
assert.strictEqual(P.match("Flap", box([4, 0, 0], [80, 5, 5]), "rotate", parts)[0].path, "Hinge_shaft");
assert.strictEqual(P.match("Far", box([900, 900, 900], [901, 901, 901]), "move", parts).length, 0);
console.log("motion-parts: all checks passed");
assert.deepStrictEqual(read("ACE20X15SB"), ["cylinder", 20, 15]);
assert.deepStrictEqual(["HRQ50", "HFZ32", "MHZ2-16D"].map((n) => [P.readName(n).kind, P.readName(n).size]), [["rotary", 50], ["gripper", 32], ["gripper", 16]]);
assert.strictEqual(P.readName("TRUC-DO"), null);
assert.strictEqual(P.readName("Trục dẫn hướng").kind, "guide");
assert.strictEqual(P.readName("TRUC").kind, "shaft");
console.log("motion-parts: field checks passed");
