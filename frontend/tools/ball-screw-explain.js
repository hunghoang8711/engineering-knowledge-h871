/* Locked (auto-calculated) fields, "?" formula explanations with input highlighting, and hints for constants. */
(() => {
  "use strict";
  const n = (v, d) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: d != null ? d : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const kgcm2 = (v) => n(v * 1e4, 3);
  const MOUNTS = () => window.H871BallScrew.MOUNTS;

  // id: group = form group it sits in; deps = input ids or other calculated ids; f = formula in words; s = with numbers
  const CALC = {
    mTotal: { g: "load", label: "Total mass (tổng khối lượng)", unit: "kg", v: ({ r }) => r.m, deps: ["mTool", "mWork"],
      f: "Khối lượng bàn trượt và đồ gá + Khối lượng sản phẩm", s: ({ p, r }) => `${n(p.mTool)} + ${n(p.mWork)} = ${n(r.m)} kg` },
    Fg: { g: "load", label: "Gravity force (lực trọng trường dọc trục)", unit: "N", v: ({ r }) => r.Fg, deps: ["mTotal", "angle"],
      f: "Tổng khối lượng × g (9.81) × sin(Góc nghiêng)", s: ({ p, r }) => `${n(r.m)} × 9.81 × sin(${n(p.angle)}°) = ${n(r.Fg)} N` },
    Ff: { g: "load", label: "Friction force (lực cản ma sát)", unit: "N", v: ({ r }) => r.Ff, deps: ["mu", "mTotal", "angle", "fGuide"],
      f: "Hệ số ma sát × Tổng khối lượng × g × cos(Góc nghiêng) + Lực cản ray và phớt", s: ({ p, r }) => `${n(p.mu, 4)} × ${n(r.m)} × 9.81 × cos(${n(p.angle)}°) + ${n(p.fGuide)} = ${n(r.Ff)} N` },
    Fmax: { g: "load", label: "Required axial load (tải dọc trục yêu cầu)", unit: "N", v: ({ r }) => r.Fmax, deps: ["mTotal", "acc", "Fg", "Ff", "fExt"],
      f: "Giá trị lớn nhất của |Tổng khối lượng × Gia tốc + Lực trọng trường ± Lực ma sát + Lực công tác| trong các giai đoạn",
      s: ({ r }) => { const q = r.phases.filter((x) => x.dir).reduce((a, b) => Math.abs(b.F) > Math.abs(a.F) ? b : a); return `Giai đoạn lớn nhất: ${q.name}, |F| = ${n(r.Fmax)} N`; } },

    acc: { g: "motion", label: "Acceleration (gia tốc)", unit: "m/s²", v: ({ r }) => r.profile.acc / 1000, deps: ["vmax", "ta", "td", "stroke"],
      f: "Vận tốc lớn nhất ÷ Thời gian tăng tốc (giảm tốc: ÷ Thời gian giảm tốc)", s: ({ p, r }) => `${n(p.vmax)} ÷ ${n(p.ta, 3)} ÷ 1000 = ${n(r.profile.acc / 1000, 3)} m/s² ; giảm tốc ${n(r.profile.dec / 1000, 3)} m/s²` },
    cycle: { g: "motion", label: "Cycle time (thời gian chu kỳ)", unit: "s", v: ({ r }) => r.cycle, deps: ["stroke", "vmax", "ta", "td", "dwell"],
      f: "2 × (Thời gian tăng tốc + Thời gian chạy đều + Thời gian giảm tốc) + 2 × Thời gian dừng", s: ({ p, r }) => `2 × (${n(r.profile.t1, 3)} + ${n(r.profile.t2, 3)} + ${n(r.profile.t3, 3)}) + 2 × ${n(p.dwell)} = ${n(r.cycle, 3)} s` },

    nScrew: { g: "screw", label: "Screw speed (tốc độ quay vít)", unit: "rpm", v: ({ r }) => r.nScrew, deps: ["vmax", "lead"],
      f: "Vận tốc lớn nhất ÷ Lead × 60", s: ({ p, r }) => `${n(r.profile.v)} ÷ ${n(p.lead)} × 60 = ${n(r.nScrew)} rpm` },
    Tpre: { g: "screw", label: "Preload torque (moment do preload)", unit: "N·m", v: ({ r }) => r.Tpre, deps: ["preload", "lead", "pcd"],
      f: "0.05 × (tan β)^-0.5 × Preload × Lead ÷ 2π, với tan β = Lead ÷ (π × PCD)", s: ({ p, r }) => `β = ${n(r.leadAngle)}° ; 0.05 × (tan β)^-0.5 × ${n(p.preload)} × ${n(p.lead / 1000, 4)} ÷ 2π = ${n(r.Tpre, 3)} N·m` },
    caReq: { g: "screw", label: "Required Ca (tải động yêu cầu của vít)", unit: "N", v: ({ r }) => r.caReq, deps: ["fw", "Fm", "lifeReq", "nScrew", "cycle"],
      f: "Hệ số tải × Tải trung bình × ∛(Tuổi thọ yêu cầu × 60 × Tốc độ quay trung bình ÷ 10⁶). Chọn vít có Ca lớn hơn giá trị này", s: ({ p, r }) => `${n(p.fw)} × ${n(r.Fm)} × ∛(${n(p.lifeReq)} × 60 × ${n(r.nMean)} ÷ 10⁶) = ${n(r.caReq)} N` },
    c0aReq: { g: "screw", label: "Required C0a (tải tĩnh yêu cầu của vít)", unit: "N", v: ({ r }) => r.c0aReq, deps: ["fsMin", "Fmax"],
      f: "Hệ số an toàn tĩnh tối thiểu × Lực dọc trục lớn nhất. Chọn vít có C0a lớn hơn giá trị này", s: ({ p, r }) => `${n(p.fsMin)} × ${n(r.Fmax)} = ${n(r.c0aReq)} N` },
    Fm: { g: "screw", label: "Mean axial load (tải trung bình)", unit: "N", v: ({ r }) => r.Fm, deps: ["Fmax", "preload", "stroke", "ta", "td"],
      f: "Căn bậc 3 của [ Σ(Lực tương đương³ × Tốc độ quay × Thời gian) ÷ Σ(Tốc độ quay × Thời gian) ]. Có preload: lực tương đương = Preload × (1 + |F| ÷ (2.83 × Preload))^1.5 khi |F| < 2.83 × Preload, lấy phía nut chịu tải nặng hơn (ISO 3408-5)", s: ({ r }) => `Tính trên ${r.phases.filter((q) => q.dir).length} giai đoạn chuyển động: Fm = ${n(r.Fm)} N` },
    Lh: { g: "screw", label: "Life L10h (tuổi thọ)", unit: "h", v: ({ r }) => r.Lh, deps: ["ca", "fw", "Fm", "nScrew", "cycle"],
      f: "(Tải động Ca ÷ (Hệ số tải × Tải trung bình))³ × 10⁶ ÷ (60 × Tốc độ quay trung bình)", s: ({ p, r }) => `(${n(p.ca)} ÷ (${n(p.fw)} × ${n(r.Fm)}))³ × 10⁶ ÷ (60 × ${n(r.nMean)}) = ${n(r.Lh)} h` },
    Ncrit: { g: "screw", label: "Critical speed (tốc độ tới hạn)", unit: "rpm", v: ({ r }) => r.Ncrit, deps: ["mount", "lb", "root"],
      f: "0.8 × 60 × λ² ÷ (2π × Chiều dài không đỡ²) × √(E×I ÷ (ρ×A)) ; λ theo kiểu gối đỡ, I và A theo d1", s: ({ p, r }) => `λ = ${n(MOUNTS()[p.mount].lambda, 3)} ; lb = ${n(p.lb)} mm ; d1 = ${n(p.root)} mm → ${n(r.Ncrit)} rpm` },
    Paxial: { g: "screw", label: "Allowable axial load (tải dọc trục cho phép)", unit: "N", v: ({ r }) => Math.min(r.Pbuck, r.Pyield), deps: ["mount", "lb", "root"],
      f: "Giá trị nhỏ hơn giữa: 0.5 × η × π² × E × I ÷ Chiều dài không đỡ²  và  147 × π × d1² ÷ 4", s: ({ p, r }) => `min(${n(r.Pbuck)} ; ${n(r.Pyield)}) với η = ${MOUNTS()[p.mount].eta} → ${n(Math.min(r.Pbuck, r.Pyield))} N` },

    gCreq: { g: "guide", label: "Required block C (tải động yêu cầu của block)", unit: "N", v: ({ r }) => r.guide.Creq, deps: ["gfw", "gPm", "lifeReq", "stroke", "cycle"],
      f: "Hệ số tải × Tải trung bình trên block × ∛(Quãng đường yêu cầu (km) ÷ 50) ; quãng đường yêu cầu = Tuổi thọ yêu cầu × 2 × Hành trình × số chu kỳ mỗi giờ", s: ({ p, r }) => { const km = p.lifeReq * r.guide.travel / 1e6 * 3600 / r.cycle; return `${n(p.gfw)} × ${n(r.guide.Pm)} × ∛(${n(km)} ÷ 50) = ${n(r.guide.Creq)} N`; } },
    gC0req: { g: "guide", label: "Required block C0 (tải tĩnh yêu cầu của block)", unit: "N", v: ({ r }) => r.guide.C0req, deps: ["gFsMin", "gPmax"],
      f: "Hệ số an toàn tĩnh tối thiểu × Tải lớn nhất trên 1 block", s: ({ p, r }) => `${n(p.gFsMin)} × ${n(r.guide.Pmax)} = ${n(r.guide.C0req)} N` },
    gPick: { g: "guide", label: "Suggested block (block đề xuất)", unit: "", v: ({ r }) => r.blockPick, deps: ["gCreq", "gC0req"],
      f: "Cỡ HIWIN HGH..CA nhỏ nhất trong danh sách có C ≥ C yêu cầu và C0 ≥ C0 yêu cầu", s: ({ r }) => `C ≥ ${n(r.guide.Creq)} N ; C0 ≥ ${n(r.guide.C0req)} N → ${r.blockPick}` },

    gPmax: { g: "guide", label: "Max block load (tải lớn nhất trên 1 block)", unit: "N", v: ({ r }) => r.guide.Pmax, deps: ["mTool", "mWork", "angle", "acc", "fExt", "railSpan", "blockSpan", "wx", "wy", "wz", "hTool", "hScrew"],
      f: "|Tải pháp tuyến ÷ 4 ∓ Moment lật ngang ÷ (2 × Khoảng cách ray) ± Moment chúc ngẩng ÷ (2 × Khoảng cách block)| + |Moment xoay ÷ (2 × Khoảng cách block)|",
      s: ({ r }) => { const q = r.guide.loads.reduce((a, b) => Math.max(...b.blocks) > Math.max(...a.blocks) ? b : a); return `Mx = ${n(q.Mx / 1000)} ; My = ${n(q.My / 1000)} ; Mz = ${n(q.Mz / 1000)} N·m → P_max = ${n(r.guide.Pmax)} N`; } },
    gPm: { g: "guide", label: "Mean block load (tải trung bình trên block)", unit: "N", v: ({ r }) => r.guide.Pm, deps: ["gPmax", "stroke", "ta", "td"],
      f: "Căn bậc 3 của [ Σ(Tải block³ × Quãng đường) ÷ Σ Quãng đường ], lấy block chịu tải nặng nhất", s: ({ r }) => `Pm = ${n(r.guide.Pm)} N` },
    gFs: { g: "guide", label: "Guide static safety factor (hệ số an toàn tĩnh ray)", unit: "", v: ({ r }) => r.guide.fs, deps: ["gC0", "gPmax"],
      f: "Tải tĩnh C0 ÷ Tải lớn nhất trên 1 block", s: ({ p, r }) => `${n(p.gC0)} ÷ ${n(r.guide.Pmax)} = ${n(r.guide.fs)}` },
    gLkm: { g: "guide", label: "Guide life distance (tuổi thọ theo quãng đường)", unit: "km", v: ({ r }) => r.guide.Lkm, deps: ["gC", "gfw", "gPm"],
      f: "(Tải động C ÷ (Hệ số tải × Tải trung bình))³ × 50 km", s: ({ p, r }) => `(${n(p.gC)} ÷ (${n(p.gfw)} × ${n(r.guide.Pm)}))³ × 50 = ${n(r.guide.Lkm)} km` },
    gLh: { g: "guide", label: "Guide life (tuổi thọ ray trượt)", unit: "h", v: ({ r }) => r.guide.Lh, deps: ["gLkm", "stroke", "cycle"],
      f: "Tuổi thọ (km) ÷ (2 × Hành trình × số chu kỳ mỗi giờ)", s: ({ p, r }) => `${n(r.guide.Lkm)} ÷ (2 × ${n(p.stroke)} × 3600 ÷ ${n(r.cycle, 2)} ÷ 10⁶) = ${n(r.guide.Lh)} h` },

    tRated: { g: "motor", label: "Rated torque (moment định mức motor)", unit: "N·m", v: ({ p }) => p.tRated, deps: ["pRated", "nRated"],
      f: "Công suất định mức × 60 ÷ (2π × Rated speed của hãng)", s: ({ p }) => `${n(p.pRated)} × 60 ÷ (2π × ${n(p.nRated)}) = ${n(p.tRated, 3)} N·m` },
    nMotor: { g: "motor", label: "Required motor speed (tốc độ motor yêu cầu)", unit: "rpm", v: ({ r }) => r.nMotor, deps: ["nScrew", "ratio"],
      f: "Tốc độ quay vít × Tỉ số truyền", s: ({ p, r }) => `${n(r.nScrew)} × ${n(p.ratio)} = ${n(r.nMotor)} rpm` },
    JL: { g: "motor", label: "Load inertia J_L (quán tính tải quy về motor)", unit: "kg·cm²", v: ({ r }) => r.JL * 1e4, deps: ["mTotal", "lead", "dia", "screwLength", "ratio", "jCoupling"],
      f: "(Quán tính trục vít + Tổng khối lượng × (Lead ÷ 2π)²) ÷ Tỉ số truyền² + Quán tính khớp nối", s: ({ p, r }) => `(${kgcm2(r.Js)} + ${kgcm2(r.Jmass)}) ÷ ${n(p.ratio)}² + ${kgcm2(p.jCoupling)} = ${kgcm2(r.JL)} kg·cm²` },
    jRatio: { g: "motor", label: "Inertia ratio (tỉ số quán tính)", unit: "lần", v: ({ r }) => r.inertiaRatio, deps: ["JL", "jMotor"],
      f: "Quán tính tải J_L ÷ Quán tính rotor J_M", s: ({ p, r }) => `${kgcm2(r.JL)} ÷ ${kgcm2(p.jMotor)} = ${n(r.inertiaRatio)}` },
    TpeakReq: { g: "motor", label: "Required peak torque (moment đỉnh yêu cầu)", unit: "N·m", v: ({ p, r }) => r.Tpeak * p.sf, deps: ["Fmax", "acc", "lead", "eta", "Tpre", "tBearing", "dia", "screwLength", "ratio", "etaGear", "jMotor", "jCoupling", "sf"],
      f: "[ (Lực dọc trục × Lead ÷ (2π × η) + Quán tính vít × Gia tốc góc + Moment preload + Moment cản ổ đỡ) ÷ (Tỉ số truyền × Hiệu suất hộp số) + (J_M + J khớp nối) × Gia tốc góc motor ] × Hệ số an toàn",
      s: ({ p, r }) => `${n(r.Tpeak, 3)} × ${n(p.sf)} = ${n(r.Tpeak * p.sf, 3)} N·m (giá trị lớn nhất trong các giai đoạn)` },
    TrmsReq: { g: "motor", label: "Required RMS torque (moment hiệu dụng yêu cầu)", unit: "N·m", v: ({ p, r }) => r.Trms * p.sf, deps: ["TpeakReq", "cycle"],
      f: "√( Σ(Moment từng giai đoạn² × Thời gian) ÷ Thời gian chu kỳ ) × Hệ số an toàn", s: ({ p, r }) => `${n(r.Trms, 3)} × ${n(p.sf)} = ${n(r.Trms * p.sf, 3)} N·m` },
    Thold: { g: "motor", label: "Holding torque (moment giữ)", unit: "N·m", v: ({ r }) => r.Thold, deps: ["Fg", "lead", "ratio"],
      f: "|Lực trọng trường| × Lead ÷ (2π × Tỉ số truyền)", s: ({ p, r }) => `${n(Math.abs(r.Fg))} × ${n(p.lead / 1000, 4)} ÷ (2π × ${n(p.ratio)}) = ${n(r.Thold, 3)} N·m` },
    power: { g: "motor", label: "Peak power (công suất đỉnh)", unit: "W", v: ({ r }) => r.power, deps: ["TpeakReq", "nMotor"],
      f: "Moment đỉnh (chưa nhân hệ số an toàn) × 2π × Tốc độ motor ÷ 60", s: ({ r }) => `≈ ${n(r.power)} W` }
  };

  // Hints for constants: [text, [[value, note]]]
  const HINTS = {
    mu: ["Ray trượt bi/con lăn thường 0.002–0.02 (lấy 0.01–0.02 để dự phòng); trượt kim loại 0.1–0.2.", [[0.01, "ray bi"], [0.02, "ray bi, dự phòng"], [0.15, "trượt kim loại"]]],
    fGuide: ["Phụ thuộc số block và loại phớt, tra catalog ray. Thường 10–50 N.", [[10], [20], [50]]],
    eta: ["Vít me bi 0.85–0.95.", [[0.9, "thông dụng"], [0.95, "ray/vít tốt"]]],
    etaGear: ["Hộp số hành tinh, đai răng khoảng 0.95; bánh vít 0.5–0.8. Không dùng khi i = 1.", [[0.95, "hành tinh, đai"], [0.7, "bánh vít"]]],
    preload: ["Không preload: 0. Preload nhẹ thường khoảng 2–5% Ca.", [[0, "không"], ["0.02ca", "2% Ca"], ["0.05ca", "5% Ca"]]],
    tBearing: ["Moment cản của cặp ổ đỡ và phớt, thường 0.05–0.3 N·m.", [[0.05], [0.1], [0.3]]],
    jCoupling: ["Tra catalog khớp nối / puly. Khớp nối cỡ nhỏ thường 0.05–0.5 kg·cm².", [[0.1], [0.3], [0.5]]],
    sf: ["Auto: trục ngang 1.5, trục đứng hoặc nghiêng 2 (Oriental Motor khuyên 1.5–2 cho servo). Đổi số ở đây thì chọn mode Nhập tay.", [[1.2], [1.5], [2]]],
    jRatioMax: ["Đáp ứng nhanh ≤ 5; thông thường ≤ 10; chuyển động chậm có thể tới 30 (theo hãng motor).", [[5, "nhanh"], [10, "thường"], [30, "chậm"]]],
    fw: ["Êm, không va đập 1.0–1.2; thông thường 1.2–1.5; có va đập 1.5–2.0.", [[1.1, "êm"], [1.3, "thường"], [1.8, "va đập"]]],
    fsMin: ["Chạy êm 1–2; có va đập, rung 2–3.", [[1.5, "êm"], [2], [3, "va đập"]]],
    dnMax: ["Vít mài (precision) ≤ 70,000; vít cán (rolled) ≤ 50,000. Nut tốc độ cao xem catalog.", [[70000, "mài"], [50000, "cán"]]],
    lifeReq: ["Theo yêu cầu thiết bị: số giờ/ngày × số ngày/năm × số năm.", [[10000], [20000, "≈ 1 ca trong 8–10 năm"], [30000]]],
    jMotor: ["Lấy từ catalog servo theo model (đơn vị kg·cm²).", []],
    nRated: ["Rated speed ghi trên catalog servo, không lấy từ tốc độ cơ cấu yêu cầu.", [[1500], [2000], [3000]]],
    tMax: ["Catalog servo, thường khoảng 3 × moment định mức.", []]
  };

  Object.assign(HINTS, {
    railSpan: ["Ray càng cách xa thì moment lật ngang chia ra càng nhỏ.", []],
    blockSpan: ["Nên lấy khoảng ≥ 0.5–1 lần khoảng cách 2 ray để bàn chạy ổn định.", []],
    gfw: ["Theo HIWIN: êm, V ≤ 15 m/min: 1.0–1.2; V 15–60: 1.2–1.5; V 60–120: 1.5–2.0; va đập hoặc V > 120: 2.0–3.5.", [[1.2, "chậm, êm"], [1.5, "thường"], [2, "nhanh"]]],
    gFsMin: ["Theo HIWIN: tải thường 1.0–3.0; có va đập, rung 3.0–5.0.", [[2, "thường"], [3], [5, "va đập mạnh"]]]
  });

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const fieldOf = (id) => $(CALC[id] ? "c-" + id : id)?.closest(".bs-field");
  let open = null; // id whose explanation is shown

  const helpButton = (id, label) => { const b = el("button", "bs-help", "?"); b.type = "button"; b.dataset.explain = id; b.setAttribute("aria-label", "Giải thích: " + label); b.setAttribute("aria-expanded", "false"); return b; };

  function calcRow(id) {
    const c = CALC[id], row = el("div", "bs-field bs-locked"), name = el("span");
    name.append(el("span", "", c.label + " "), helpButton(id, c.label));
    const out = el("output", "bs-calc", "—"); out.id = "c-" + id;
    row.append(name, out, el("span", "bs-unit", c.unit));
    return row;
  }

  function inputs(id, set) { // leaf inputs behind a calculated value
    CALC[id].deps.forEach((d) => { if (CALC[d]) inputs(d, set); else set.add(d); });
    return set;
  }

  function close() {
    document.querySelectorAll(".bs-explain").forEach((x) => x.remove());
    document.querySelectorAll(".bs-hl,.bs-hl-soft,.bs-hl-target").forEach((x) => x.classList.remove("bs-hl", "bs-hl-soft", "bs-hl-target"));
    document.querySelectorAll(".bs-help[aria-expanded=true]").forEach((x) => x.setAttribute("aria-expanded", "false"));
    open = null;
  }

  function fill(box, id) {
    box.replaceChildren();
    const c = CALC[id], state = window.h871BS;
    if (c) {
      box.append(el("div", "", "= " + c.f));
      if (state) box.append(el("code", "", c.s(state)));
      box.append(el("small", "", "Ô tô vàng đậm: dùng trực tiếp. Viền vàng nhạt: thông số gốc của giá trị trung gian."));
      return;
    }
    const [text, chips] = HINTS[id];
    box.append(el("div", "", "Gợi ý: " + text));
    const bar = el("div", "bs-chips");
    chips.forEach(([value, note]) => {
      let v = value;
      if (typeof v === "string") v = Math.round(parseFloat(v) * Number($("ca").value));
      const b = el("button", "", v.toLocaleString("en-US") + (note ? " · " + note : "")); b.type = "button";
      b.addEventListener("click", () => { if (id === "sf" && $("sfMode")) $("sfMode").value = "manual"; $(id).value = v; $(id).dispatchEvent(new Event("input", { bubbles: true })); });
      bar.append(b);
    });
    box.append(bar);
  }

  function show(id, scroll) {
    const same = open === id; close(); if (same && !scroll) return;
    const row = fieldOf(id); if (!row) return;
    open = id;
    const box = el("div", "bs-explain"); fill(box, id); row.append(box);
    row.querySelector(".bs-help").setAttribute("aria-expanded", "true");
    const reveal = (node) => { const d = node?.closest("details"); if (d) d.open = true; };
    reveal(row);
    if (CALC[id]) {
      row.classList.add("bs-hl-target");
      const direct = new Set(CALC[id].deps);
      const mark = (dep, cls) => { const f = fieldOf(dep); if (f) { f.classList.add(cls); reveal(f); } };
      direct.forEach((d) => mark(d, "bs-hl"));
      inputs(id, new Set()).forEach((d) => { if (!direct.has(d)) mark(d, "bs-hl-soft"); });
    }
    if (scroll) row.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-explain]");
    if (b) { e.preventDefault(); show(b.dataset.explain, !!b.closest("#bs-tiles")); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  function update() {
    const state = window.h871BS;
    Object.keys(CALC).forEach((id) => { const out = $("c-" + id); if (out) out.textContent = state ? n(CALC[id].v(state)) : "—"; });
    if (open && CALC[open]) { const box = fieldOf(open)?.querySelector(".bs-explain"); if (box) fill(box, open); }
  }

  window.H871Explain = { CALC, HINTS, calcRow, helpButton, update };
})();
