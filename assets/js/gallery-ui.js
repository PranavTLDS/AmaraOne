// Gallery: immersive showcase viewer (wipe transitions, autoplay with progress, thumbnails, drag/swipe, 3D tilt),
// driven by the photos in #masonry and its filter bar; plus filter counts.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const masonry = document.querySelector("#masonry");
  if (!masonry) return;
  const all = [...masonry.querySelectorAll("a[data-cat]")];

  /* filter counts */
  const counts = {}; all.forEach((a) => (counts[a.dataset.cat] = (counts[a.dataset.cat] || 0) + 1));
  document.querySelectorAll(".filters button").forEach((b) => b.insertAdjacentHTML("beforeend", `<sup>${b.dataset.f === "all" ? all.length : counts[b.dataset.f] || 0}</sup>`));

  const sc = document.querySelector("[data-showcase]");
  if (!sc) return;
  const stage = sc.querySelector(".sc__stage"), slides = sc.querySelector(".sc__slides"), rail = sc.querySelector(".sc__rail");
  const capEl = sc.querySelector(".sc__cap"), capCat = capEl.querySelector("em"), capTitle = capEl.querySelector("b"), bar = sc.querySelector(".sc__bar i");
  let list = [], idx = 0, started = false, moved = 0, dragX = 0, dragging = false, visible = false;
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // thumbnails load only when they come near the viewport, from the small 720px variants (full size as a fallback)
  const thumbIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const i = e.target; thumbIO.unobserve(i);
    i.onerror = () => { i.onerror = null; i.src = i.dataset.full; };
    i.src = i.dataset.th;
  }), { rootMargin: "0px 300px" });
  const buildRail = () => {
    rail.innerHTML = "";
    list.forEach((a, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.style.setProperty("--k", Math.min(i, 14)); b.setAttribute("aria-label", a.querySelector("img").alt || `Photo ${i + 1}`);
      const href = a.getAttribute("href"), th = href.replace(".webp", "-m.webp");
      b.innerHTML = `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==" data-th="${th}" data-full="${href}" alt="" width="720" height="405" decoding="async" draggable="false">`;
      thumbIO.observe(b.firstChild);
      b.addEventListener("click", () => show(i, i >= idx ? 1 : -1));
      rail.append(b);
    });
  };
  const restartBar = () => {
    sc.classList.remove("is-playing"); void bar.offsetWidth;
    if (!reduce) sc.classList.add("is-playing");
  };
  const show = (i, dir = 1) => {
    if (!list.length) return;
    idx = ((i % list.length) + list.length) % list.length;
    const a = list[idx], img = a.querySelector("img");
    const old = slides.querySelector(".sc__slide.is-in");
    const s = document.createElement("div");
    s.className = "sc__slide is-in" + (dir < 0 ? " rev" : "");
    s.innerHTML = `<img src="${a.getAttribute("href")}" alt="${img.alt || ""}" draggable="false">`;
    slides.querySelectorAll(".sc__slide.is-out").forEach((o) => o.remove());
    if (old) { old.classList.remove("is-in", "rev"); old.classList.add("is-out"); setTimeout(() => old.remove(), 1200); }
    slides.append(s);
    capEl.classList.add("is-swap");
    setTimeout(() => { const t = img.alt || ""; capCat.textContent = t.toLowerCase() === a.dataset.cat ? "AMARA ONE" : cap(a.dataset.cat); capTitle.textContent = t; capEl.classList.remove("is-swap"); }, 220);
    [...rail.children].forEach((b, n) => b.classList.toggle("on", n === idx));
    const on = rail.children[idx];
    if (on) rail.scrollTo({ left: on.offsetLeft - rail.clientWidth / 2 + on.offsetWidth / 2, behavior: started && !reduce ? "smooth" : "auto" });
    started = true; restartBar();
  };
  const next = (d = 1) => show(idx + d, d);

  const rebuild = () => { list = all.filter((a) => !a.classList.contains("is-hidden")); buildRail(); idx = 0; started = false; slides.innerHTML = ""; show(0, 1); };

  // advance when the progress bar completes (pausing the bar pauses autoplay)
  bar.addEventListener("animationend", () => { if (document.querySelector(".lightbox.open")) return restartBar(); next(1); });
  const setHold = (v) => sc.classList.toggle("is-hold", v);
  stage.addEventListener("pointerenter", () => setHold(true)); stage.addEventListener("pointerleave", () => setHold(false));
  sc.addEventListener("focusin", () => setHold(true)); sc.addEventListener("focusout", () => setHold(false));
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (!visible) setHold(true); else if (!stage.matches(":hover")) setHold(false); }, { threshold: 0.35 }).observe(sc);

  sc.querySelector(".sc__nav--prev").addEventListener("click", (e) => { e.stopPropagation(); next(-1); });
  sc.querySelector(".sc__nav--next").addEventListener("click", (e) => { e.stopPropagation(); next(1); });
  sc.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") { e.preventDefault(); next(-1); } if (e.key === "ArrowRight") { e.preventDefault(); next(1); } });

  // drag / swipe + pointer 3D tilt + click to enlarge
  stage.addEventListener("pointerdown", (e) => { if (e.button > 0 || e.target.closest(".sc__nav")) return; dragging = true; moved = 0; dragX = e.clientX; });
  addEventListener("pointermove", (e) => { if (dragging) moved = Math.max(moved, Math.abs(e.clientX - dragX)); }, { passive: true });
  addEventListener("pointerup", (e) => {
    if (!dragging) return; dragging = false;
    const dx = e.clientX - dragX;
    if (Math.abs(dx) > 55) next(dx < 0 ? 1 : -1);
  });
  stage.addEventListener("click", (e) => {
    if (e.target.closest(".sc__nav") || moved > 6) return;
    list[idx]?.click(); // opens the same photo in the full-screen viewer
  });
  if (!reduce) {
    stage.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = stage.getBoundingClientRect();
      slides.style.setProperty("--ry", `${(((e.clientX - r.left) / r.width - 0.5) * 3.4).toFixed(2)}deg`);
      slides.style.setProperty("--rx", `${((0.5 - (e.clientY - r.top) / r.height) * 2.4).toFixed(2)}deg`);
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { slides.style.setProperty("--ry", "0deg"); slides.style.setProperty("--rx", "0deg"); });
  }

  // follow the shared filter bar
  document.querySelector(".filters")?.addEventListener("click", () => setTimeout(rebuild, 0));
  rebuild();
})();
