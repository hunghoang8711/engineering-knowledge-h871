/* Motion Simulator: what a part is, read from its catalogue code or name and its bounding box.
 * Pure, no DOM. Boxes are { min: [x, y, z], max: [x, y, z] } in mm. */
(function (root) {
  "use strict";
  const AXES = ["x", "y", "z"];
  const BORES = new Set([2.5, 4, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200]);
  const DASH = "[-_ ]", BY = "[xX×*]";
  // [brand, kind, series pattern, separator between bore and stroke]
  const CODES = [
    ["SMC", "cylinder", "C(D)?(Q2|QS|J2|M2|G1|A2|UJ?)[A-Z]{0,4}", DASH],
    ["SMC", "cylinder", "CP?96[SN][A-Z]{0,3}", DASH],
    ["SMC", "cylinder", "MD?B[A-Z]{0,2}", DASH],
    ["SMC", "cylinder", "CXS[A-Z]{0,2}", DASH],
    ["SMC", "rodless", "(CY[13]|MY[123])[A-Z]{0,3}", DASH],
    ["SMC", "guided", "MGP[A-Z]{0,2}", DASH],
    ["SMC", "slide", "MX[SQHFWY][A-Z]{0,2}", DASH],
    ["AirTAC", "cylinder", "(SC|SU|SAI|SDA|ACQ|ACE)[A-Z]{0,2}", "[xX×*_ -]"],
    ["AirTAC", "cylinder", "(MAL|MA|MI|MF|MBL|TN|TR|TCL|TCM|STM)[A-Z]?", BY],
    ["AirTAC", "slide", "(HLQ|HLS|HLH)[A-Z]?", BY],
    ["AirTAC", "rodless", "(RMH|RMS|RMT|RMTL)", BY],
    ["Festo", "cylinder", "(DSBC|DNC|ADN|ADVU|DSNU)-", "-"]
  ].map(([brand, kind, series, sep]) => ({ brand, kind, re: new RegExp("(?:^|[^A-Za-z0-9])(" + series + "(\\d{1,3})" + (kind === "rodless" || kind === "guided" || kind === "slide" ? "[A-Z]?" : "") + sep + "(\\d{1,4}))(?![0-9]|[xX×*]\\d)", "i") }));
  const ROTARY = /(?:^|[^A-Za-z0-9])((?:C?D?RB2|CDRB2|CRB2)[A-Z]{0,3}(\d{2})-(90|180|270)|MD?SQ[A-Z]?(\d{2,3})[A-Z]?)/i;
  // Rotary tables and grippers: the code gives the size only, not the angle or jaw travel.
  const SIZED = [
    ["rotary", "AirTAC", /(?:^|[^A-Za-z0-9])(HRQ(\d{1,3})[A-Z]?)(?![0-9])/i],
    ["gripper", "AirTAC", /(?:^|[^A-Za-z0-9])(HF[ZYKPR][A-Z]?(\d{1,2}))(?![0-9])/i],
    ["gripper", "SMC", /(?:^|[^A-Za-z0-9])(MH[ZLFSCKY][A-Z]?\d[-_ ](\d{1,3})[A-Z]?)(?![0-9])/i]
  ];
  const word = (list) => new RegExp("(?:^|[^\\p{L}])(?:" + list + ")(?!\\p{L})", "iu");
  const GUIDE = word("trục[ _-]?dẫn|truc[ _-]?dan|rail|ray|lm[ _-]?guide|linear[ _-]?guide|(?:mgn|mgw|hgr|hgw|hsr|shs|sbr)\\d+[a-z]?");
  const SUPPORT = word("trục[ _-]?đỡ|truc[ _-]?do"); // may well stand still
  const SHAFT = word("shaft|hinge|pivot|trục|truc|chốt|chot|bản[ _-]?lề|ban[ _-]?le");
  const ROD = word("rod|piston|plunger|table|slider|ty|ti|cần|bàn[ _-]?trượt");
  const LABEL = { cylinder: "Xylanh", rodless: "Xylanh không ty", guided: "Xylanh dẫn hướng", slide: "Bàn trượt khí", rotary: "Cơ cấu xoay khí", gripper: "Tay kẹp khí", guide: "Ray trượt", shaft: "Trục (theo tên, chưa chắc quay)" };

  // { kind, brand, code, bore, stroke, angle } or null.
  function readName(name) {
    const text = String(name || "").normalize("NFC").replace(/#\d+$/, "");
    for (const c of CODES) {
      const m = text.match(c.re);
      if (!m) continue;
      const nums = m[1].match(/(\d{1,3})[A-Z]?[-_ xX×*](\d{1,4})$/i);
      if (!nums) continue;
      const bore = Number(nums[1]), stroke = Number(nums[2]);
      if (!BORES.has(bore) || !stroke) continue;
      return { kind: c.kind, brand: c.brand, code: m[1], bore, stroke };
    }
    const r = text.match(ROTARY);
    if (r) return { kind: "rotary", brand: "SMC", code: r[1], ...(r[3] ? { angle: Number(r[3]) } : {}) };
    for (const [kind, brand, re] of SIZED) {
      const m = text.match(re);
      if (m) return { kind, brand, code: m[1], size: Number(m[2]) };
    }
    if (GUIDE.test(text)) return { kind: "guide", code: text };
    if (SHAFT.test(text) && !SUPPORT.test(text)) return { kind: "shaft", code: text };
    return null;
  }

  const center = (b) => b.min.map((v, i) => (v + b.max[i]) / 2);
  const size = (b) => b.min.map((v, i) => b.max[i] - v);
  const union = (boxes) => ({ min: [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i]))), max: [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i]))) });

  // Motion axis of an actuator, guide or shaft. sign is the extend direction (0 when unknown).
  // children: [{ name, box }] of the part's direct sub-parts.
  function axisOf(info, box, children = []) {
    if (info.kind === "rotary") return null;
    const rod = children.find((c) => ROD.test(c.name)), rest = children.filter((c) => c !== rod);
    if (info.kind === "cylinder" && rod && rest.length) {
      const d = center(rod.box).map((v, i) => v - center(union(rest.map((c) => c.box)))[i]);
      const order = [0, 1, 2].sort((a, b) => Math.abs(d[b]) - Math.abs(d[a]));
      if (Math.abs(d[order[0]]) > 1 && Math.abs(d[order[0]]) > 2 * Math.abs(d[order[1]])) return { axis: AXES[order[0]], sign: Math.sign(d[order[0]]), how: "theo vị trí ty" };
    }
    const s = size(box), order = [0, 1, 2].sort((a, b) => s[b] - s[a]);
    // Compact cylinders are short and wide, so only a clearly long body says anything.
    return s[order[0]] >= 1.8 * s[order[1]] && s[order[0]] > 0 ? { axis: AXES[order[0]], sign: 0, how: "theo chiều dài" } : null;
  }

  const inside = (a, b) => a === b || a.startsWith(b + "/");
  const parent = (p) => p.split("/").slice(0, -1).join("/");
  const touching = (a, b, gap) => [0, 1, 2].every((i) => a.min[i] - gap <= b.max[i] && b.min[i] - gap <= a.max[i]);
  const FITS = { move: ["cylinder", "rodless", "guided", "slide", "guide"], rotate: ["rotary", "shaft"] };

  // Parts that could drive a moving part, strongest evidence first:
  // rank 0 one contains the other, 1 same sub-assembly (not the top one, which holds the whole machine), 2 next to it.
  function match(node, box, type, parts) {
    const found = [];
    parts.forEach((p) => {
      if (!FITS[type]?.includes(p.kind)) return;
      const rank = inside(node, p.path) || inside(p.path, node) ? 0 : parent(node).includes("/") && parent(node) === parent(p.path) ? 1 : box && p.box && touching(box, p.box, 5) ? 2 : -1;
      if (rank >= 0) found.push({ ...p, rank });
    });
    const best = Math.min(...found.map((f) => f.rank));
    // A code with a stroke tells more than a bare rail.
    return found.filter((f) => f.rank === best).sort((a, b) => !!b.stroke - !!a.stroke).slice(0, 3);
  }

  function describe(p) {
    return LABEL[p.kind] + " " + (p.brand ? p.brand + " " : "") + p.code +
      (p.bore ? ", đường kính " + p.bore : "") + (p.size ? ", cỡ " + p.size : "") + (p.stroke ? ", hành trình " + p.stroke + " mm" : "") + (p.angle ? ", góc " + p.angle + "°" : "") +
      (p.dir ? ", trục " + p.dir.axis.toUpperCase() + (p.dir.sign ? " (đẩy ra phía " + (p.dir.sign > 0 ? "+" : "−") + p.dir.axis.toUpperCase() + ")" : "") + " " + p.dir.how : "");
  }

  const api = { readName, axisOf, match, describe };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.H871Parts = api;
})(typeof window !== "undefined" ? window : globalThis);
