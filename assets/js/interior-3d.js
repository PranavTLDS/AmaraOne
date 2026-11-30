// Model Flat: depth layer for the Framer page. It never edits Framer's components or frames; it only
// adds a 3D transform to the image *inside* each rounded, clipped frame, so every photo behaves like a
// window into the room: it tilts with scroll and leans toward the pointer, with a soft light glint.
// Respects prefers-reduced-motion. Safe if Framer re-renders (frames are re-scanned).
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const items = [];
  let raf = 0, lastScan = 0;

  const scan = () => {
    lastScan = performance.now();
    document.querySelectorAll("[data-framer-background-image-wrapper]").forEach((w) => {
      const f = w.parentElement;
      if (!f || "t3d" in f.dataset) return;
      if (f.closest("nav, footer, amara-header, amara-footer, .framer-ivdnu2-container")) return;
      const r = f.getBoundingClientRect();
      if (r.width < 220 || r.height < 140) return;
      const cs = getComputedStyle(f);
      if (parseFloat(cs.borderTopLeftRadius) < 4 || cs.overflow === "visible") return; // only rounded, clipped photo frames
      f.dataset.t3d = "";
      if (cs.position !== "static") f.dataset.t3dGlare = "";
      items.push({ f, w, rx: 0, ry: 0, tx: 0, ty: 0, tRX: 0, tRY: 0, tTX: 0, tTY: 0 });
    });
  };

  const render = () => {
    raf = 0;
    const vh = innerHeight;
    let busy = false;
    items.forEach((it) => {
      if (!it.f.isConnected) return;
      const r = it.f.getBoundingClientRect();
      if (r.bottom < -60 || r.top > vh + 60 || r.width < 1) return;
      it.rx = lerp(it.rx, it.tRX, 0.11); it.ry = lerp(it.ry, it.tRY, 0.11);
      it.tx = lerp(it.tx, it.tTX, 0.11); it.ty = lerp(it.ty, it.tTY, 0.11);
      if (Math.abs(it.rx - it.tRX) + Math.abs(it.ry - it.tRY) + Math.abs(it.tx - it.tTX) + Math.abs(it.ty - it.tTY) > 0.02) busy = true;
      const st = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1); // -1 (above centre) … 1 (below)
      it.w.style.setProperty(
        "transform",
        `perspective(1100px) rotateX(${(it.rx - st * 5).toFixed(2)}deg) rotateY(${it.ry.toFixed(2)}deg) translate3d(${it.tx.toFixed(1)}px, ${(it.ty - st * 10).toFixed(1)}px, 0) scale(1.15)`,
        "important"
      );
    });
    if (busy) raf = requestAnimationFrame(render);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(render); };

  const settle = (it) => { it.tRX = it.tRY = it.tTX = it.tTY = 0; delete it.f.dataset.t3dOn; };

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const f = e.target.closest ? e.target.closest("[data-t3d]") : null;
    items.forEach((it) => {
      if (it.f !== f) { if (it.f.dataset.t3dOn !== undefined) settle(it); return; }
      const r = f.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      it.tRY = nx * 11; it.tRX = -ny * 9; it.tTX = -nx * 20; it.tTY = -ny * 16;
      it.f.style.setProperty("--gx", `${((nx + 0.5) * 100).toFixed(1)}%`);
      it.f.style.setProperty("--gy", `${((ny + 0.5) * 100).toFixed(1)}%`);
      it.f.dataset.t3dOn = "";
    });
    kick();
  }, { passive: true });
  document.addEventListener("pointerleave", () => { items.forEach(settle); kick(); });

  addEventListener("scroll", () => { kick(); if (performance.now() - lastScan > 700) scan(); }, { passive: true });
  addEventListener("resize", () => { scan(); kick(); });
  const boot = () => { scan(); kick(); };
  addEventListener("load", () => { boot(); setTimeout(boot, 1200); setTimeout(boot, 3000); });
  document.readyState === "complete" ? boot() : null;
})();
