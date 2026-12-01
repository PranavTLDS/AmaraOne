// Loads heavy scripts (map engine etc.) only when they are about to be needed:
// when the target section is near the viewport, or (optionally) on the first user interaction.
(() => {
  const me = document.currentScript;
  const target = document.querySelector(me.dataset.target);
  if (!target) return;
  const css = (me.dataset.css || "").split(",").filter(Boolean);
  const js = (me.dataset.js || "").split(",").filter(Boolean);
  let started = false;
  const add = (src) => new Promise((ok) => { const s = document.createElement("script"); s.src = src; s.onload = s.onerror = ok; document.head.append(s); });
  const go = async () => {
    if (started) return; started = true;
    css.forEach((href) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.append(l); });
    for (const src of js) await add(src);
  };
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: "1200px 0px" }).observe(target);
  if (me.dataset.interact) ["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => addEventListener(t, go, { once: true, passive: true }));
  if (location.hash) addEventListener("load", () => setTimeout(go, 50));
})();
