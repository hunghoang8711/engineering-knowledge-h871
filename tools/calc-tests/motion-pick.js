// Run: node tools/calc-tests/motion-pick.js
const assert = require("assert");
const { faceAt } = require("../../frontend/tools/motion-pick.js");
const close = (a, b, tol = 0.05) => a.forEach((v, i) => assert(Math.abs(v - b[i]) < tol, a + " != " + b));

// A shaft along Z centred at (10, 20), radius 5, length 40, with its end cap; no shared vertices.
const positions = [], N = 24, ring = (i, z) => [10 + 5 * Math.cos((i / N) * 2 * Math.PI), 20 + 5 * Math.sin((i / N) * 2 * Math.PI), z];
for (let i = 0; i < N; i++) positions.push(...ring(i, 0), ...ring(i + 1, 0), ...ring(i + 1, 40), ...ring(i, 0), ...ring(i + 1, 40), ...ring(i, 40));
for (let i = 0; i < N; i++) positions.push(10, 20, 40, ...ring(i, 40), ...ring(i + 1, 40));

const side = faceAt(positions, null, 0);
assert.strictEqual(side.type, "cylinder");
close(side.center, [10, 20, 20]);
close(side.axis.map(Math.abs), [0, 0, 1]);
assert(Math.abs(side.radius - 5) < 0.05);
const cap = faceAt(positions, null, 2 * N + 3);
assert.strictEqual(cap.type, "plane");
close(cap.center, [10, 20, 40]);
close(cap.axis, [0, 0, 1]);

// A box face, indexed.
const box = [0, 0, 0, 8, 0, 0, 8, 6, 0, 0, 6, 0, 0, 0, 2, 8, 0, 2, 8, 6, 2, 0, 6, 2];
const index = [4, 5, 6, 4, 6, 7, 0, 2, 1, 0, 3, 2, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
const top = faceAt(box, index, 0);
assert.strictEqual(top.type, "plane");
close(top.center, [4, 3, 2]);
close(top.axis, [0, 0, 1]);
console.log("motion-pick: OK");

// Edges and round faces.
const { faceOf, edgeAt, topology } = require("../../frontend/tools/motion-pick.js");
const topo = topology(positions, null), capFace = faceOf(topo, 2 * N + 3);
assert.strictEqual(capFace.round, true);
const rim = edgeAt(topo, capFace, [15, 20, 40], 1);
assert.strictEqual(rim.type, "circle");
close(rim.center, [10, 20, 40]);
assert(Math.abs(rim.radius - 5) < 0.05);
assert.strictEqual(edgeAt(topo, capFace, [10, 20, 40], 1), null); // middle of the face
const boxTopo = topology(box, index), lid = faceOf(boxTopo, 0);
assert.strictEqual(lid.round, false);
const side2 = edgeAt(boxTopo, lid, [3, 0.1, 2], 0.5);
assert.strictEqual(side2.type, "line");
close(side2.axis.map(Math.abs), [1, 0, 0]);
close(side2.center, [4, 0, 2]);
console.log("motion-pick: edges OK");
