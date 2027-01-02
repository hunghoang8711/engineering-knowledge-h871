/* Moves the hologram light and tilt of the card under the pointer. Visual only. */
(() => {
  "use strict";
  const SEL = ".metric-card,.knowledge-tool-card,.project-card,.customer-card,.project-detail-header,.detail-section,.project-customer-card,.project-cycle-chart-item,.document-card,.sheet-row";
  let lit = [];
  const clear = (card) => { card.classList.remove("is-holo"); ["--hx", "--hy", "--rx", "--ry"].forEach((p) => card.style.removeProperty(p)); };
  const release = () => { lit.forEach(clear); lit = []; };
  const move = (e) => {
    // A card inside a card keeps both lit; only the innermost one tilts.
    const chain = [];
    for (let el = e.target.closest?.(SEL); el; el = el.parentElement?.closest(SEL)) chain.push(el);
    lit.filter((card) => !chain.includes(card)).forEach(clear);
    lit = chain;
    chain.forEach((card, i) => {
      card.classList.add("is-holo");
      const b = card.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      // Wide cards tilt less so their far edge does not swing.
      const max = i ? 0 : Math.min(8, 2400 / b.width);
      card.style.setProperty("--hx", x * 100 + "%"); card.style.setProperty("--hy", y * 100 + "%");
      card.style.setProperty("--rx", (.5 - y) * max + "deg"); card.style.setProperty("--ry", (x - .5) * max + "deg");
    });
  };
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerdown", move, { passive: true });
  document.addEventListener("pointercancel", release);
  document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") release(); });
  document.documentElement.addEventListener("pointerleave", release);
})();
