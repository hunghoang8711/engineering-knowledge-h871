// Run: node tools/calc-tests/motion-kin.js
const assert = require("assert");
const K = require("../../frontend/tools/motion-kin.js");

// A made-up cell following the naming style the tree builder reads: swing arm carrying a slide
// carrying a gripper, a turn table, and a group nobody drives.
const box = (x, y, z, dx, dy, dz) => ({ min: [x, y, z], max: [x + dx, y + dy, z + dz] });
const parts = [];
const add = (path, b) => parts.push({ path, box: b });
const A = "M/CATCHER";
add("M", box(0, -200, -100, 1000, 700, 400));
add(A, box(0, -200, -100, 600, 300, 300));
add(A + "/SANPHAM", box(0, -200, 0, 100, 60, 60));
add(A + "/02.CO-DINH/HRQ50A.stp", box(10, -10, -40, 60, 200, 160));
add(A + "/01.DI-CHUYEN-02", box(100, -20, -20, 500, 200, 100));
add(A + "/01.DI-CHUYEN-02/02.CO-DINH/RMH25X150S.ASM", box(200, 0, 0, 330, 60, 80));
add(A + "/01.DI-CHUYEN-02/02.CO-DINH/TRUC", box(80, -10, -10, 500, 20, 20));
add(A + "/01.DI-CHUYEN-02/01.DI-CHUYEN-03/PLATE", box(400, 60, 0, 120, 10, 80));
const G = A + "/01.DI-CHUYEN-02/01.DI-CHUYEN-03/HFZ32_CL.ASM";
add(A + "/01.DI-CHUYEN-02/01.DI-CHUYEN-03", box(100, 60, -20, 420, 100, 100));
add(G, box(200, 70, 0, 120, 60, 60));
add(G + "/BODY", box(240, 70, 0, 80, 60, 60));
add(G + "/FL_PRT", box(200, 75, 20, 40, 20, 20));
add(G + "/FR_PRT", box(200, 105, 20, 40, 20, 20));
add(A + "/01.DI-CHUYEN-02/01.DI-CHUYEN-03/T-L", box(100, 76, 22, 101, 18, 16));
add(A + "/01.DI-CHUYEN-02/01.DI-CHUYEN-03/T-R", box(100, 106, 22, 101, 18, 16));
add("M/output/02.XOAY/HRQ50.stp", box(700, 300, 0, 200, 60, 80));
add("M/output/02.XOAY/01.chuyen-dong/TABLE", box(740, 360, 10, 120, 10, 90));
add("M/output/02.XOAY/01.chuyen-dong", box(740, 360, 10, 120, 100, 90));
add("M/tool/01.chuyeb-dong.1", box(900, 0, 0, 20, 20, 20));

const joints = K.draft(parts);
const by = (text) => joints.find((j) => j.name.includes(text));
const arm = joints.find((j) => j.name.endsWith("DI-CHUYEN-02")), slide = joints.find((j) => j.name.endsWith("DI-CHUYEN-03")), table = by("chuyen-dong"), jaws = joints.filter((j) => j.jaw);
assert.strictEqual(joints.length, 6);
assert.strictEqual(arm.type, "rotate");
assert.strictEqual(arm.axis, "x"); // along the shaft
assert.strictEqual(arm.parent, "");
assert.strictEqual(slide.type, "slide");
assert.strictEqual(slide.parent, arm.id); // nested moving group
assert.strictEqual(slide.axis, "x");
assert.strictEqual(slide.stroke, -150); // carriage sits at the far end
assert.strictEqual(table.type, "rotate");
assert.strictEqual(table.axis, "y");
assert.strictEqual(by("chuyeb-dong").type, "none"); // typo still read as moving, drive unknown
assert.strictEqual(jaws.length, 2);
jaws.forEach((j) => { assert.strictEqual(j.parent, slide.id); assert.strictEqual(j.axis, "y"); assert.strictEqual(j.nodes.length, 2); });
assert(jaws[0].stroke > 0 && jaws[1].stroke < 0); // closing on each other

const rec = (key, mechanism, operation, start) => ({ key, mechanism, operation, start, duration: 1, end: start + 1 });
const records = [
  rec("a", "Tay hứng", "Tay hứng xoay vào, tiến tới mâm cặp", 0),
  rec("b", "Tay hứng", "Tay hứng kẹp SP, mâm cặp nhả kẹp", 1),
  rec("c", "Tay hứng", "Tay hứng rút SP ra khỏi mâm cặp", 2),
  rec("d", "Cụm lật", "SP trượt theo máng vào cụm lật", 3),
  rec("e", "Cụm lật", "Cụm xoay lật SP đứng 90°", 4),
  rec("f", "Transfer", "Tay kẹp nhả phôi, transfer lùi", 5),
  rec("g", "Tay hứng", "Tay hứng xoay hạ, nhả và lùi về", 6)
];
const { actions, notes, angles } = K.chartActions(records, joints);
const said = (key) => (actions[key] || []).map((a) => a.joint + a.to).sort().join(" ");
const list = (...x) => x.sort().join(" ");
assert.strictEqual(said("a"), list(arm.id + "B", slide.id + "B")); // one operation, two joints
assert.strictEqual(said("b"), list(...jaws.map((j) => j.id + "B"))); // the chuck's release is not ours
assert.strictEqual(said("c"), slide.id + "A");
assert.strictEqual(said("d"), ""); // "cụm lật" is a name, not a turn
assert.strictEqual(said("e"), table.id + "B");
assert.strictEqual(said("f"), ""); // the transfer is not in this model
assert(notes.f.includes("Transfer"));
assert.strictEqual(said("g"), list(arm.id + "A", slide.id + "A", ...jaws.map((j) => j.id + "A")));
assert.strictEqual(angles[table.id], 90);

const at = (t) => K.valuesAt(joints, records, actions, t);
assert.strictEqual(at(0)[slide.id], 0);
assert.strictEqual(at(0.5)[slide.id], -75);
assert.strictEqual(at(1.5)[slide.id], -150); // holds until told otherwise
assert.strictEqual(at(10)[slide.id], 0);
assert.deepStrictEqual(K.chain(joints, jaws[0].id).map((j) => j.id), [arm.id, slide.id, jaws[0].id]);
assert.strictEqual(K.canCarry(joints, arm.id, jaws[0].id), false); // would be a loop
assert.strictEqual(K.canCarry(joints, table.id, arm.id), true);
console.log("motion-kin: OK");

// Locked travel limits and typed positions.
slide.min = -100; slide.max = 0;
assert.deepStrictEqual(K.limits(slide), [-100, 0]);
assert.strictEqual(K.valuesAt(joints, records, actions, 1.5)[slide.id], -100); // B is held inside the lock
assert.strictEqual(K.valuesAt(joints, records, { a: [{ joint: table.id, value: 30 }] }, 1)[table.id], 30);
assert.strictEqual(K.targetOf(table, { joint: table.id, value: 500 }), 90);
console.log("motion-kin: limits OK");

// The product follows the wording: grabbed, let go, slid into the cradle, turned with it.
const story = [
  rec("p1", "Tay hứng", "Tay hứng kẹp SP, mâm cặp nhả kẹp", 0),
  rec("p2", "Tay hứng", "Tay hứng xoay hạ, đưa SP về máng trượt", 1),
  rec("p3", "Tay hứng", "Tay hứng đặt SP xuống máng, nhả và lùi về", 2),
  rec("p4", "Cụm lật", "SP trượt theo máng vào cụm lật", 3),
  rec("p5", "Cụm lật", "Cụm xoay lật SP đứng 90°", 4),
  rec("p6", "Transfer", "Tay kẹp kẹp SP đã gia công", 5)
];
const events = K.productEvents(story, joints);
assert.deepStrictEqual(events.p1, [{ do: "grab", carrier: slide.id }]);
assert.strictEqual(events.p2, undefined); // "máng trượt" is a name, the gripper keeps holding
assert.deepStrictEqual(events.p3, [{ do: "release" }]);
assert.deepStrictEqual(events.p4, [{ do: "move", carrier: table.id }]);
assert.deepStrictEqual(events.p5, [{ do: "ride", carrier: table.id }]);
assert.strictEqual(events.p6, undefined); // no transfer in this model
assert.deepStrictEqual(K.productEvents([rec("f1", "Tay hứng", "Tay hứng nhả, SP rơi xuống máng", 0)], joints).f1.map((s) => s.do), ["release", "fall"]);

// Travels run one after another inside the operation; a typed time is kept, the rest is shared.
const line = K.productTimeline([{ key: "a", start: 2, end: 5, duration: 3 }], { a: [{ do: "release" }, { do: "fall", seconds: 0.5 }, { do: "move" }] });
assert.deepStrictEqual(line.map((x) => [x.step.do, x.time, x.seconds]), [["release", 2, 0], ["fall", 2, 0.5], ["move", 2.5, 2.5]]);
assert.strictEqual(K.productTimeline([{ key: "a", start: 2, end: 5, duration: 3 }], { a: { do: "grab" } })[0].time, 5); // old saves
assert.ok(Math.abs(K.fallTime(490.5) - Math.sqrt(0.1)) < 1e-9);
assert.strictEqual(K.slideTime(1000, 100, 0.2), null); // 5.7° does not beat a friction angle of 11.3°
assert.ok(Math.abs(K.slideTime(1000, 500, 0) - Math.sqrt(2000 / 4905)) < 1e-9);
console.log("motion-kin: product OK");

// An AI reading counts only for the tree it read, and only when it is not a guess.
const ai = { joints: K.jointSignature(joints), ops: { a: { confidence: "high", actions: [], product: [] }, b: { confidence: "low", actions: [], product: [] } } };
assert.ok(K.reading(ai, "a", joints));
assert.strictEqual(K.reading(ai, "b", joints), null);
assert.strictEqual(K.reading(ai, "a", joints.slice(1)), null);
assert.notStrictEqual(K.chartSignature(story, joints), K.chartSignature(story.slice(1), joints));
console.log("motion-kin: AI reading OK");
