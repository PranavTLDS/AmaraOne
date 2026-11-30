// Shared page motion (About + Amenities): word-mask headline reveals, scroll-lit manifesto, expanding tower image,
// pinned level-by-level story, horizontal clubhouse showcase, count-ups, hover-expanding principles, scroll progress and hero parallax.
// Everything degrades to static content with prefers-reduced-motion or without JS.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const vh = () => innerHeight;

  /* ---------- 1. Split text into masked words ---------- */
  const splitInto = (root, wordClass, innerClass) => {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) return frag.append(" ");
            const w = document.createElement("span");
            w.className = wordClass;
            if (innerClass) {
              const i = document.createElement("span");
              i.className = innerClass; i.textContent = tok; w.append(i);
            } else w.textContent = tok;
            frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(root);
  };

  const splits = [...document.querySelectorAll("[data-split]")];
  if (!reduce) {
    splits.forEach((el) => {
      splitInto(el, "sw", "sw__i");
      el.querySelectorAll(".sw__i").forEach((s, i) => s.style.setProperty("--wi", i));
      el.classList.add("is-split");
    });
  }
  const splitIO = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add("in"); splitIO.unobserve(e.target); }
  }), { threshold: 0.35, rootMargin: "0px 0px -6% 0px" });
  splits.forEach((el) => (el.hasAttribute("data-split-now") ? setTimeout(() => el.classList.add("in"), 350) : splitIO.observe(el)));

  /* ---------- 2. Scroll-lit manifesto ---------- */
  const fills = [...document.querySelectorAll("[data-fill]")].map((el) => {
    if (!reduce) splitInto(el, "fw");
    return { el, words: [...el.querySelectorAll(".fw")] };
  });
  const updateFill = ({ el, words }) => {
    if (reduce || !words.length) return;
    const r = el.getBoundingClientRect();
    if (r.bottom < -100 || r.top > vh() + 100) return;
    const p = clamp((vh() * 0.86 - r.top) / (r.height + vh() * 0.3));
    const n = words.length;
    words.forEach((w, i) => { w.style.opacity = (0.16 + 0.84 * clamp((p * 1.12 - i / n) * 7)).toFixed(3); });
  };

  /* ---------- 3. Expanding image ---------- */
  const expands = [...document.querySelectorAll("[data-expand]")];
  const updateExpand = (s) => {
    const r = s.getBoundingClientRect(), total = s.offsetHeight - vh();
    if (r.bottom < 0 || r.top > vh()) return;
    const p = clamp(-r.top / total);
    const e = reduce ? 1 : ease(clamp(p / 0.62));
    s.style.setProperty("--e", e.toFixed(4));
    s.style.setProperty("--h", (1 - clamp(p / 0.3)).toFixed(3));
    s.style.setProperty("--c", clamp((p - 0.55) / 0.25).toFixed(3));
  };

  /* ---------- 4. Level-by-level story ---------- */
  const lvl = document.querySelector("[data-levels]");
  let setLevel = () => {};
  if (lvl) {
    const imgs = [...lvl.querySelectorAll(".lvl__frame img")];
    const items = [...lvl.querySelectorAll(".lvl__item")];
    const tag = lvl.querySelector("[data-lvl-tag]");
    const dotsEl = lvl.querySelector("[data-lvl-dots]");
    const elev = [...lvl.querySelectorAll(".lvl__elev span")];
    const dots = items.map((_, i) => { const d = document.createElement("span"); dotsEl.append(d); return d; });
    let cur = -1;
    setLevel = (i) => {
      if (i === cur) return;
      cur = i;
      imgs.forEach((im, n) => im.classList.toggle("on", n === i));
      items.forEach((it, n) => it.classList.toggle("is-on", n === i));
      dots.forEach((d, n) => d.classList.toggle("on", n <= i));
      elev.forEach((e) => e.classList.toggle("on", +e.dataset.l === i));
      tag.textContent = items[i].querySelector(".eyebrow").textContent;
    };
    setLevel(0);
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting && !matchMedia("(max-width: 680px)").matches) setLevel(items.indexOf(e.target));
    }), { rootMargin: "-46% 0px -46% 0px" });
    items.forEach((it) => io.observe(it));
    lvl.querySelector(".lvl__list").addEventListener("swipe:change", (e) => setLevel(e.detail)); // phone swipe row
  }

  /* ---------- 5. Count-ups (supports decimals) ---------- */
  const fmt = (v, dec) => (dec ? v.toFixed(dec) : new Intl.NumberFormat("en-IN").format(Math.round(v)));
  const nums = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    nums.unobserve(e.target);
    const end = +e.target.dataset.num, dec = +(e.target.dataset.dec || 0), t0 = performance.now(), dur = 2000;
    if (reduce) { e.target.textContent = fmt(end, dec); return; }
    const step = (t) => {
      const p = clamp((t - t0) / dur);
      e.target.textContent = fmt(end * (1 - Math.pow(1 - p, 4)), dec);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.7 });
  document.querySelectorAll("[data-num]").forEach((el) => { if (!reduce) el.textContent = fmt(0, +(el.dataset.dec || 0)); nums.observe(el); });

  /* ---------- 6. Principles: hover / focus expands one panel ---------- */
  document.querySelectorAll("[data-principles]").forEach((wrap) => {
    const items = [...wrap.querySelectorAll(".pr__item")];
    const open = (it) => items.forEach((x) => x.classList.toggle("is-open", x === it));
    items.forEach((it) => {
      it.addEventListener("mouseenter", () => matchMedia("(hover: hover) and (min-width: 1025px)").matches && open(it));
      it.addEventListener("focus", () => open(it));
    });
  });

  /* ---------- 6b. Horizontal showcase: pinned, cards glide sideways ---------- */
  const hs = document.querySelector("[data-hscroll]");
  const isPhone = () => matchMedia("(max-width: 680px)").matches;
  let hsMax = 0;
  const hsEls = hs && {
    track: hs.querySelector(".hs__track"), view: hs.querySelector(".hs__viewport"),
    bar: hs.querySelector(".hs__bar i"), cards: [...hs.querySelectorAll(".hs__card")],
  };
  const measureHs = () => {
    if (!hs) return;
    if (isPhone() || reduce) {
      hs.style.height = ""; hsEls.track.style.transform = "";
      hsEls.cards.forEach((c) => (c.firstElementChild.style.transform = ""));
      hsMax = 0; return;
    }
    hsMax = Math.max(0, hsEls.track.offsetWidth - hsEls.view.clientWidth);
    hs.style.height = `${Math.round(hsMax * 1.1 + vh())}px`;
  };
  const updateHs = () => {
    if (!hs || !hsMax) return;
    const r = hs.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh() + 50) return;
    const p = clamp(-r.top / Math.max(1, hs.offsetHeight - vh()));
    hsEls.track.style.transform = `translate3d(${(-p * hsMax).toFixed(1)}px, 0, 0)`;
    hsEls.bar.style.transform = `scaleX(${p.toFixed(4)})`;
    const vw = innerWidth;
    hsEls.cards.forEach((c) => {
      const b = c.getBoundingClientRect();
      if (b.right < -80 || b.left > vw + 80) return;
      const off = clamp(((b.left + b.width / 2 - vw / 2) / vw) * -70, -55, 55);
      c.firstElementChild.style.transform = `translate3d(${off.toFixed(1)}px, 0, 0)`;
    });
  };

  /* ---------- 7. Scroll progress + hero parallax + driver ---------- */
  const bar = document.createElement("div");
  bar.className = "scrollbar"; bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  const lvlList = document.querySelector(".lvl__list");
  const heroMedia = document.querySelector("[data-hero-media]");
  const heroContent = document.querySelector("[data-hero-content]");
  let ticking = false;
  const frame = () => {
    ticking = false;
    const y = scrollY, max = document.documentElement.scrollHeight - vh();
    bar.style.transform = `scaleX(${max > 0 ? clamp(y / max).toFixed(4) : 0})`;
    if (!reduce && heroMedia && heroContent && y < vh() * 1.3) {
      heroMedia.style.transform = `translate3d(0, ${(y * 0.22).toFixed(1)}px, 0) scale(${(1 + y / 4200).toFixed(4)})`;
      heroContent.style.transform = `translate3d(0, ${(y * -0.1).toFixed(1)}px, 0)`;
      heroContent.style.opacity = String(clamp(1 - y / (vh() * 0.75)).toFixed(3));
    }
    if (lvlList && !matchMedia("(max-width: 680px)").matches) {
      const r = lvlList.getBoundingClientRect();
      lvlList.style.setProperty("--lp", clamp((vh() * 0.5 - r.top) / r.height).toFixed(4));
    }
    fills.forEach(updateFill);
    expands.forEach(updateExpand);
    updateHs();
  };
  const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", () => { measureHs(); request(); });
  addEventListener("load", () => { measureHs(); request(); });
  document.fonts?.ready.then(() => { measureHs(); request(); });
  measureHs();
  frame();
})();
