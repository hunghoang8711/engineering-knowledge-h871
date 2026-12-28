/* Marks the rows of the input column that belong to failing checks. Shared by all calculators. */
(() => {
  "use strict";
  const fmt = (v) => typeof v === "string" ? v : !Number.isFinite(v) ? "∞" : v.toLocaleString("en-US", { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2 });
  const rowOf = (id) => document.getElementById(id)?.closest(".bs-field");
  // fails: failing check objects; idsOf(check): element ids, the first visible one carries the note.
  window.H871Mark = (fails, idsOf) => {
    const form = document.getElementById("bs-form");
    const before = new Set(form.querySelectorAll(".bs-group.bs-fail-group"));
    form.querySelectorAll(".bs-fail-note").forEach((x) => x.remove());
    form.querySelectorAll(".bs-fail,.bs-fail-group").forEach((x) => x.classList.remove("bs-fail", "bs-fail-group"));
    fails.forEach((c) => {
      const rows = [...new Set(idsOf(c).map(rowOf))].filter((r) => r && !r.hidden);
      rows.forEach((r) => {
        r.classList.add("bs-fail");
        const g = r.closest(".bs-group"); if (!g) return;
        // Open a group only when it starts failing, so the user can still collapse it.
        if (!before.has(g)) g.open = true;
        g.classList.add("bs-fail-group");
      });
      if (!rows.length) return;
      const note = document.createElement("small"); note.className = "bs-fail-note";
      const unit = c.unit ? " " + c.unit : "";
      note.textContent = "✕ " + c.label + ": " + fmt(c.value) + unit + ", yêu cầu " + (c.min ? "≥ " : "≤ ") + fmt(c.limit) + unit + ". " + c.hint;
      rows[0].append(note);
    });
  };
})();
