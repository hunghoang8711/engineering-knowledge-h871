/* Motion Simulator kinematic tree: which groups of parts stay, which move, and relative to what.
 * A joint is a rigid group with one motion against its parent joint ("" = the fixed frame).
 * A time chart operation sends one or several joints to position A (as modelled) or B.
 * Pure, no DOM. Boxes are { min, max } in the model's own frame. */
(function (root) {
  "use strict";
  const P = typeof module !== "undefined" && module.exports ? require("./motion-parts.js") : root.H871Parts;
  const AXES = ["x", "y", "z"];
  const clean = (s) => String(s || "").normalize("NFC").toLowerCase();
  const leafName = (path) => path.split("/").pop().replace(/#\d+$/, "");
  const parentPath = (path) => path.split("/").slice(0, -1).join("/");
  const inside = (path, base) => !base || path === base || path.startsWith(base + "/");
  const center = (b) => b.min.map((v, i) => (v + b.max[i]) / 2);
  const size = (b) => b.min.map((v, i) => b.max[i] - v);
  const touching = (a, b, gap) => [0, 1, 2].every((i) => a.min[i] - gap <= b.max[i] && b.min[i] - gap <= a.max[i]);
  const longest = (b) => { const s = size(b); return s.indexOf(Math.max(...s)); };
  const thinnest = (b) => { const s = size(b); return s.indexOf(Math.min(...s)); };
  const round = (v) => Math.round(v * 100) / 100 || 0;

  // Names that designers give to the part of a unit that moves (common typing slips included).
  const MOVING = /di[ _.-]*chuy[eể]n|chuy[eể][nb][ _.-]*[dđ][oộ]ng/i;
  const TURNING = /(^|[^\p{L}])xoay(?!\p{L})/iu;
  const SHAFT = /(^|[^\p{L}])(tr[uụ]c|shaft)(?!\p{L})(?![ _-]*([dđ][oỡ]|d[aẫ]n))/iu;
  const JAW = /(^|[_ .-])(f[lr]|finger|jaw)([_ .-]|\d|$)|m[aá][ _-]*k[eẹ]p|ng[oó]n/i;
  const LINEAR = ["cylinder", "rodless", "guided", "slide"];

  // parts: [{ path, box }] for every node of the model. Returns joints, parents before children.
  function draft(parts) {
    const byPath = new Map(parts.map((p) => [p.path, p]));
    const leaves = parts.filter((p) => !parts.some((q) => q.path.startsWith(p.path + "/")));
    const code = new Map(parts.map((p) => [p.path, P.readName(leafName(p.path))]));
    const movers = parts.filter((p) => MOVING.test(clean(leafName(p.path)))).sort((a, b) => a.path.split("/").length - b.path.split("/").length);
    const ownerOf = (path) => [...movers].reverse().find((m) => inside(path, m.path));
    const joints = [], idOf = new Map();
    const add = (j) => { const joint = { id: "j" + (joints.length + 1), parent: "", pivot: [0, 0, 0], ...j }; joints.push(joint); return joint; };

    movers.forEach((m) => {
      const up = parentPath(m.path), host = ownerOf(up);
      // What drives it sits beside it, in the part of the unit that does not do this motion.
      const beside = parts.filter((p) => inside(p.path, up) && p.path !== up && !inside(p.path, m.path) && !movers.some((o) => o !== host && inside(p.path, o.path) && inside(o.path, up)));
      const first = (kinds) => beside.filter((p) => kinds.includes(code.get(p.path)?.kind)).sort((a, b) => a.path.length - b.path.length)[0];
      const rotary = first(["rotary"]), linear = first(LINEAR), shaft = beside.find((p) => SHAFT.test(clean(leafName(p.path))) && size(p.box)[longest(p.box)] >= 3 * size(p.box).sort((a, b) => a - b)[1]);
      const turning = TURNING.test(clean(leafName(up))) || TURNING.test(clean(leafName(m.path)));
      const type = turning || (rotary && !linear) ? "rotate" : linear ? "slide" : rotary ? "rotate" : "none";
      const actuator = type === "rotate" ? rotary : linear;
      const joint = add({ name: m.path.split("/").slice(-2).join(" / "), path: m.path, parent: host ? idOf.get(host.path) : "", type, nodes: [m.path], axis: "x", stroke: type === "rotate" ? 90 : 50, sure: false,
        why: actuator ? "Tên có chữ chuyển động, dẫn động bởi " + leafName(actuator.path) : "Tên có chữ chuyển động, chưa thấy cơ cấu dẫn động: hãy chọn loại" });
      idOf.set(m.path, joint.id);
      const mine = leaves.filter((p) => inside(p.path, m.path));
      if (type === "slide") {
        const a = longest(actuator.box), found = code.get(actuator.path);
        joint.axis = AXES[a];
        if (found.stroke) { joint.stroke = found.stroke; joint.sure = true; }
        // The carriage sits at one end of the actuator; it travels towards the other.
        const carriage = mine.filter((p) => touching(p.box, actuator.box, 2));
        const at = carriage.length ? carriage.reduce((s, p) => s + center(p.box)[a], 0) / carriage.length : center(actuator.box)[a];
        if (at > center(actuator.box)[a]) joint.stroke = -joint.stroke;
      } else if (type === "rotate") {
        if (shaft) {
          joint.axis = AXES[longest(shaft.box)];
          joint.pivot = center(shaft.box).map(round);
          joint.why += ", tâm quay theo " + leafName(shaft.path);
        } else if (actuator) {
          const a = thinnest(actuator.box), seat = mine.filter((p) => touching(p.box, actuator.box, 6)).sort((x, y) => size(x.box)[a] - size(y.box)[a])[0];
          joint.axis = AXES[a];
          joint.pivot = center((seat || actuator).box).map(round);
        }
      }
    });

    // Grippers: two jaws closing on each other, carried by whatever the gripper sits on.
    parts.filter((p) => code.get(p.path)?.kind === "gripper").sort((a, b) => a.path.length - b.path.length)
      .filter((p, i, all) => !all.slice(0, i).some((o) => inside(p.path, o.path)))
      .forEach((g) => {
        const own = leaves.filter((p) => inside(p.path, g.path)), jaws = own.filter((p) => JAW.test(clean(leafName(p.path))));
        if (jaws.length !== 2) return;
        const host = ownerOf(g.path), body = own.filter((p) => !jaws.includes(p));
        const d = center(jaws[1].box).map((v, i) => v - center(jaws[0].box)[i]);
        const a = [0, 1, 2].sort((x, y) => Math.abs(d[y]) - Math.abs(d[x]))[0];
        // Finger extensions touch a jaw but not the body, and go with the nearer jaw.
        const gapTo = (p, q) => Math.hypot(...center(p.box).map((v, i) => v - center(q.box)[i]));
        const extensions = leaves.filter((p) => !inside(p.path, g.path) && (!host || inside(p.path, host.path)) && jaws.some((jaw) => touching(p.box, jaw.box, 1)) && !body.some((b) => touching(p.box, b.box, 1)));
        jaws.forEach((jaw, i) => {
          const followers = extensions.filter((p) => gapTo(p, jaw) <= gapTo(p, jaws[1 - i]));
          add({ name: "Má kẹp " + (i + 1) + " / " + leafName(g.path), path: jaw.path, parent: host ? idOf.get(host.path) : "", type: "slide", jaw: true, nodes: [jaw.path, ...followers.map((p) => p.path)],
            axis: AXES[a], stroke: (i === 0 ? 4 : -4) * (Math.sign(d[a]) || 1), sure: false, why: "Ngón của tay kẹp, hành trình chưa biết (ước lượng)" });
        });
      });

    // An arm with a gripper turns towards the product it has to pick up.
    const product = parts.find((p) => /san[ _.-]*pham|sản[ _.-]*phẩm|product|phoi|phôi/i.test(clean(leafName(p.path))));
    joints.filter((j) => j.type === "rotate").forEach((j) => {
      const jaws = joints.filter((k) => k.jaw && chain(joints, k.id).some((c) => c.id === j.id));
      if (!jaws.length || !product) return;
      const a = AXES.indexOf(j.axis), u = (a + 1) % 3, v = (a + 2) % 3;
      const tip = [0, 1, 2].map((i) => jaws.reduce((s, k) => s + center(byPath.get(k.path).box)[i], 0) / jaws.length), goal = center(product.box);
      const angle = (p) => Math.atan2(p[v] - j.pivot[v], p[u] - j.pivot[u]);
      let turn = ((angle(goal) - angle(tip)) * 180) / Math.PI;
      turn = ((turn + 540) % 360) - 180;
      j.stroke = Math.round(turn);
      j.why += ", góc ước lượng theo hướng tới " + leafName(product.path);
    });
    return joints;
  }

  // The joint and everything that carries it, frame side first.
  function chain(joints, id) {
    const byId = new Map(joints.map((j) => [j.id, j])), out = [], seen = new Set();
    for (let j = byId.get(id); j && !seen.has(j.id); j = byId.get(j.parent)) { seen.add(j.id); out.unshift(j); }
    return out;
  }

  // Which words of a chart mechanism name which kind of unit in the model.
  const ALIASES = [
    [/tay h[ứu]ng|catcher/i, /catcher|tay[ _.-]*h[uứ]ng/i],
    [/c[ụu]m l[ậa]t|flip|turnover/i, /output|flip|l[aậ]t|xoay/i],
    [/transfer|c[ấa]p ph[ôo]i|loader|g[ắa]p/i, /transfer|loader|c[aấ]p[ _.-]*ph[oô]i/i],
    [/c[ửu]a|door/i, /door|c[ửu]a/i],
    [/m[âa]m c[ặa]p|chuck|m[áa]y ti[ệe]n/i, /chuck|m[aâ]m[ _.-]*c[aặ]p/i]
  ];
  const words = (s) => clean(s).split(/[^\p{L}\d]+/u).filter((w) => w.length > 2);
  function unitJoints(joints, mechanism) {
    const rule = ALIASES.find(([chart]) => chart.test(clean(mechanism)));
    const fits = (j) => (rule ? rule[1].test(clean(j.path)) : words(mechanism).length > 0 && words(mechanism).every((w) => clean(j.path).includes(w)));
    const direct = joints.filter(fits);
    // Jaws and anything else carried by a matching group belong to the same unit.
    return joints.filter((j) => direct.some((d) => chain(joints, j.id).some((c) => c.id === d.id)));
  }

  const has = (text, list) => new RegExp("(^|[^\\p{L}])(" + list + ")(?!\\p{L})", "iu").test(text);
  // records -> { actions: { key: [{ joint, to }] }, notes: { key: why nothing moves }, angles: { jointId: degrees } }
  function chartActions(records, joints) {
    const actions = {}, notes = {}, angles = {};
    records.forEach((r) => {
      const unit = unitJoints(joints, r.mechanism);
      if (!unit.length) { notes[r.key] = "Không có cụm chuyển động nào trong file 3D ứng với “" + r.mechanism + "”"; return; }
      const out = new Map();
      const set = (list, to) => list.forEach((j) => out.set(j.id, to));
      const turns = unit.filter((j) => j.type === "rotate"), slides = unit.filter((j) => j.type === "slide" && !j.jaw), jaws = unit.filter((j) => j.jaw);
      clean(r.operation).split(/[,;+]| và | rồi /).forEach((part) => {
        const text = part.trim();
        if (/^(mâm cặp|chuck)/.test(text)) return; // another machine's action mentioned in passing
        // Names of things are not actions: "vào cụm lật" turns nothing.
        const verbs = text.replace(/tay kẹp|mâm cặp|má kẹp|cụm (xoay|lật)/g, " ");
        if (has(verbs, "xoay|quay|lật")) {
          const back = has(verbs, "hạ|về|ngược|trả");
          set(turns, back ? "A" : "B");
          const degrees = verbs.match(/(\d{1,3})\s*(°|độ)/);
          if (degrees) turns.forEach((j) => { angles[j.id] = Number(degrees[1]) * (Math.sign(j.stroke) || 1); });
        }
        if (has(verbs, "rút|lùi|thu")) set(slides, "A");
        else if (has(verbs, "tiến|đẩy|vươn")) set(slides, "B");
        if (has(verbs, "nhả|mở")) set(jaws, "A");
        else if (has(verbs, "kẹp|gắp")) set(jaws, "B");
      });
      if (out.size) actions[r.key] = [...out].map(([joint, to]) => ({ joint, to }));
      else notes[r.key] = "Chưa hiểu công đoạn này cần khớp nào: hãy tự thêm";
    });
    return { actions, notes, angles };
  }

  // Allowed travel of a joint: what the user locked, else between as-modelled (0) and the full stroke.
  const limits = (j) => [j.min ?? Math.min(0, j.stroke), j.max ?? Math.max(0, j.stroke)];
  const clamp = (j, v) => Math.min(limits(j)[1], Math.max(limits(j)[0], v));
  // Where an operation sends a joint: a typed value, else position A (0) or B (the stroke).
  const targetOf = (j, action) => clamp(j, action.value ?? (action.to === "B" ? j.stroke : 0));

  // What happens to the product in each operation, read from the wording: { key: [step, …] }.
  // A step is { do: "grab" | "release" | "ride" | "rest" | "move" | "fall", carrier }. grab takes hold at the
  // end of the operation, release and ride act from its start; rest (set down), move (slide) and fall travel
  // to a place picked on the model and then stay fixed to the carrier ("" = the frame).
  const TRAVELS = ["rest", "move", "fall"];
  function productEvents(records, joints) {
    const events = {};
    records.forEach((r) => {
      const unit = unitJoints(joints, r.mechanism);
      if (!unit.length) return;
      const jaws = unit.filter((j) => j.jaw), turns = unit.filter((j) => j.type === "rotate"), steps = [];
      const push = (step) => { if (steps[steps.length - 1]?.do !== step.do) steps.push(step); };
      clean(r.operation).split(/[,;+]| và | rồi /).forEach((part) => {
        const text = part.trim();
        if (/^(mâm cặp|chuck)/.test(text)) return;
        const verbs = text.replace(/tay kẹp|mâm cặp|má kẹp|cụm (xoay|lật)|(máng|bàn) trượt/g, " ");
        const product = has(text, "sp|sản phẩm|phôi|chi tiết|product");
        if (product && has(verbs, "rơi")) push({ do: "fall", carrier: turns[0]?.id || "" });
        else if (product && has(verbs, "trượt|lăn")) push({ do: "move", carrier: turns[0]?.id || "" });
        else if (jaws.length && has(verbs, "nhả|thả|đặt")) push({ do: "release" });
        else if (jaws.length && has(verbs, "kẹp|gắp|hút")) push({ do: "grab", carrier: jaws[0].parent });
        else if (!jaws.length && turns.length && has(verbs, "lật")) push({ do: "ride", carrier: turns[0].id });
      });
      if (steps.length) events[r.key] = steps;
    });
    return events;
  }

  // Saved setups from before steps hold one event per operation.
  const stepList = (v) => (Array.isArray(v) ? v : v ? [v] : []);

  // When each step happens: travels share the operation's time (or take their own "seconds"), one after another.
  function productTimeline(records, events) {
    const out = [];
    [...records].sort((a, b) => a.start - b.start).forEach((r) => {
      const steps = stepList(events[r.key]);
      const travels = steps.filter((s) => TRAVELS.includes(s.do));
      const typed = travels.reduce((sum, s) => sum + (s.seconds > 0 ? s.seconds : 0), 0);
      const open = travels.filter((s) => !(s.seconds > 0)).length;
      const share = open ? Math.max(0, r.duration - typed) / open : 0;
      let at = r.start, travelled = false;
      steps.forEach((step, index) => {
        const travel = TRAVELS.includes(step.do), seconds = travel ? (step.seconds > 0 ? step.seconds : share) : 0;
        out.push({ key: r.key, index, step, seconds, time: step.do === "grab" && !travelled ? r.end : at });
        if (travel) { at += seconds; travelled = true; }
      });
    });
    return out.sort((a, b) => a.time - b.time);
  }

  // Estimates for a part let loose, lengths in mm: free fall through a height, and sliding a distance
  // down a straight slope with friction coefficient mu (null: friction holds it, something must push).
  const G = 9810;
  const fallTime = (drop) => (drop > 0 ? Math.sqrt((2 * drop) / G) : null);
  function slideTime(distance, drop, mu) {
    if (!(distance > 0) || !(drop > 0)) return null;
    const sin = Math.min(1, drop / distance), a = G * (sin - mu * Math.sqrt(1 - sin * sin));
    return a > 1e-6 ? Math.sqrt((2 * distance) / a) : null;
  }
  const frictionAngle = (mu) => (Math.atan(mu) * 180) / Math.PI;

  // Position of every joint at time t: mm for slides, degrees for rotations.
  function valuesAt(joints, records, actions, t) {
    const out = {};
    joints.forEach((j) => { out[j.id] = 0; });
    [...records].sort((a, b) => a.start - b.start).forEach((r) => {
      if (t <= r.start) return;
      const f = r.duration > 0 ? Math.min(1, (t - r.start) / r.duration) : 1;
      (actions[r.key] || []).forEach((action) => {
        const j = joints.find((x) => x.id === action.joint);
        if (j) out[j.id] += (targetOf(j, action) - out[j.id]) * f;
      });
    });
    return out;
  }

  // Parent choices that would not make a joint carry itself.
  const canCarry = (joints, child, parent) => parent === "" || !chain(joints, parent).some((j) => j.id === child);

  // The chart and tree an AI reading belongs to.
  const jointSignature = (joints) => JSON.stringify(joints.map((j) => [j.id, j.name, j.type]));
  const chartSignature = (records, joints) => JSON.stringify([records.map((r) => [r.key, r.mechanism, r.operation, r.start, r.duration]), jointSignature(joints)]);
  // The AI's reading of one operation, if it may be used: same tree, and it is not guessing.
  function reading(ai, key, joints) {
    const found = ai?.ops?.[key];
    return found && found.confidence !== "low" && ai.joints === jointSignature(joints) ? found : null;
  }

  const api = { jointSignature, chartSignature, reading, draft, chain, chartActions, valuesAt, canCarry, unitJoints, limits, targetOf, productEvents, stepList, productTimeline, fallTime, slideTime, frictionAngle, TRAVELS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.H871Kin = api;
})(typeof window !== "undefined" ? window : globalThis);
