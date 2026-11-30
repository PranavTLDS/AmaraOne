// 3D depth for photo tiles ([data-depth]): the image inside each rounded, clipped tile tilts with scroll and
// leans toward the pointer, with a soft light glint. Respects prefers-reduced-motion. Used by Gallery + Model Flat.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const items = [...document.querySelectorAll("[data-depth]")].map((f) => ({ f, img: f.querySelector("img"), rx: 0, ry: 0, tx: 0, ty: 0, tRX: 0, tRY: 0, tTX: 0, tTY: 0 })).filter((i) => i.img);
  if (!items.length) return;
  let raf = 0;
  const render = () => {
    raf = 0;
    const vh = innerHeight; let busy = false;
    items.forEach((it) => {
      if (it.f.offsetParent === null) return;
      const r = it.f.getBoundingClientRect();
      if (r.bottom < -60 || r.top > vh + 60) return;
      it.rx = lerp(it.rx, it.tRX, 0.11); it.ry = lerp(it.ry, it.tRY, 0.11); it.tx = lerp(it.tx, it.tTX, 0.11); it.ty = lerp(it.ty, it.tTY, 0.11);
      if (Math.abs(it.rx - it.tRX) + Math.abs(it.ry - it.tRY) + Math.abs(it.tx - it.tTX) + Math.abs(it.ty - it.tTY) > 0.02) busy = true;
      const st = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
      it.img.style.transform = `perspective(1100px) rotateX(${(it.rx - st * 5).toFixed(2)}deg) rotateY(${it.ry.toFixed(2)}deg) translate3d(${it.tx.toFixed(1)}px, ${(it.ty - st * 10).toFixed(1)}px, 0) scale(1.15)`;
    });
    if (busy) raf = requestAnimationFrame(render);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(render); };
  const settle = (it) => { it.tRX = it.tRY = it.tTX = it.tTY = 0; delete it.f.dataset.depthOn; };
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const f = e.target.closest ? e.target.closest("[data-depth]") : null;
    items.forEach((it) => {
      if (it.f !== f) { if (it.f.dataset.depthOn !== undefined) settle(it); return; }
      const r = f.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
      it.tRY = nx * 11; it.tRX = -ny * 9; it.tTX = -nx * 20; it.tTY = -ny * 16;
      f.style.setProperty("--gx", `${((nx + 0.5) * 100).toFixed(1)}%`); f.style.setProperty("--gy", `${((ny + 0.5) * 100).toFixed(1)}%`);
      f.dataset.depthOn = "";
    });
    kick();
  }, { passive: true });
  document.addEventListener("pointerleave", () => { items.forEach(settle); kick(); });
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", kick);
  addEventListener("load", kick);
  kick();
})();
