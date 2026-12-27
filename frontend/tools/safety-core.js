/* Safety factors by application case. Each helper returns { v, why }. Pure, no DOM.
 * Maker values are marked with the maker; "H871" marks our own design choice, not a catalog number. */
(function (root) {
  "use strict";
  // Friction gripping (air gripper, or clamp jaws holding a part that is being moved).
  function grip(dynamic) {
    return dynamic
      ? { v: 6, why: "Có xoay, lật hoặc dừng khựng: S = 6. SMC yêu cầu lấy cao hơn 4 khi gia tốc lớn hoặc va đập nhưng không cho con số; 6 là lựa chọn của H871." }
      : { v: 4, why: "Chỉ nâng hạ, di chuyển thẳng: S = 4 (SMC: dư cho va đập vận chuyển thông thường)." };
  }
  // Vacuum pad. method "schmalz": accelerations are inside the formula. "smc": S multiplies the static weight only.
  function vacuum(method, surface, rotates, padVertical) {
    if (method === "smc") {
      if (padVertical) return { v: 8, why: "Mặt pad nghiêng, đứng hoặc bị lật: S = 8 trên trọng lượng tĩnh (SMC cho nâng đứng; H871 áp cả khi nghiêng trên 5°). SMC khuyên tránh kiểu này nếu được." };
      if (rotates) return { v: 8, why: "Pad nằm ngang nhưng phôi bị xoay: S = 8 (H871, lấy bằng mức nâng đứng của SMC; phôi vừa xoay vừa đi ngang nên lấy lớn hơn nữa)." };
      return { v: 4, why: "Pad nằm ngang, nâng và di chuyển thẳng: S = 4 trên trọng lượng tĩnh (SMC)." };
    }
    const rough = surface === "rough";
    if (rotates) return { v: 2.5, why: "Phôi bị xoay, lật: S ≥ 2.5 (Schmalz), gia tốc đã tính riêng trong công thức." };
    return rough
      ? { v: 2, why: "Chỉ đi thẳng, bề mặt xốp, nhám hoặc dính dầu: S ≥ 2 (Schmalz), gia tốc đã tính riêng." }
      : { v: 1.5, why: "Chỉ đi thẳng, bề mặt nhẵn kín khí: S ≥ 1.5 (Schmalz), gia tốc đã tính riêng. Schmalz khuyên dùng 2 nếu chưa thử thực tế." };
  }
  // Air cylinder load ratio η (required thrust = load / η).
  function cylinder(duty) {
    if (duty === "static") return { v: 0.7, why: "Kẹp tĩnh, chỉ cần lực ở cuối hành trình: η = 0.7 (SMC: ≤ 0.7)." };
    if (duty === "guide") return { v: 0.7, why: "Đẩy ngang, tải nằm trên ray dẫn hướng: η = 0.7 (SMC cho phép ≤ 1; 0.7 là lựa chọn của H871 để còn dư tốc độ)." };
    return { v: 0.5, why: "Xylanh trực tiếp di chuyển tải (đứng, nghiêng hoặc không có ray): η = 0.5 (SMC: ≤ 0.5)." };
  }
  // Motor torque factor. gravity: the axis holds or lifts a load against gravity.
  function motor(gravity) {
    return gravity
      ? { v: 2, why: "Trục đứng, nghiêng hoặc quay có moment trọng lực: S = 2 (mức cao trong khoảng 1.5–2 của Oriental Motor; phân theo hướng trục là lựa chọn của H871)." }
      : { v: 1.5, why: "Trục ngang, không phải thắng trọng lực: S = 1.5 (mức thấp trong khoảng 1.5–2 của Oriental Motor; phân theo hướng trục là lựa chọn của H871)." };
  }
  // Fixture clamping against process forces.
  function fixture(process) {
    const why = " (kinh nghiệm thiết kế đồ gá, không phải số của một hãng).";
    if (process === "assembly") return { v: 2, why: "Lắp ráp, kiểm tra, lực êm: S = 2" + why };
    if (process === "impact") return { v: 3.5, why: "Cắt gián đoạn (phay), có va đập, rung: S = 3.5" + why };
    return { v: 2.5, why: "Gia công cắt liên tục: S = 2.5" + why };
  }
  const api = { grip, vacuum, cylinder, motor, fixture };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.H871Safety = api;
})(this);
