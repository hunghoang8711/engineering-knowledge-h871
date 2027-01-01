/* Moves the hologram light and tilt of the card under the pointer. Visual only. */
(() => {
  "use strict";
  const SEL = ".metric-card,.knowledge-tool-card";
  let card = null;
  const release = () => { if (card) { card.classList.remove("is-holo"); ["--hx", "--hy", "--rx", "--ry"].forEach((p) => card.style.removeProperty(p)); card = null; } };
  const move = (e) => {
    const next = e.target.closest?.(SEL) || null;
    if (next !== card) { release(); card = next; card?.classList.add("is-holo"); }
    if (!card) return;
    const b = card.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
    // Wide cards tilt less so their far edge does not swing.
    const max = Math.min(8, 2400 / b.width);
    card.style.setProperty("--hx", x * 100 + "%"); card.style.setProperty("--hy", y * 100 + "%");
    card.style.setProperty("--rx", (.5 - y) * max + "deg"); card.style.setProperty("--ry", (x - .5) * max + "deg");
  };
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerdown", move, { passive: true });
  document.addEventListener("pointercancel", release);
  document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") release(); });
  document.documentElement.addEventListener("pointerleave", release);
})();
