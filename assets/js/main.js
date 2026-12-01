// AMARA ONE — site interactions
document.documentElement.classList.add("js");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMobile = () => matchMedia("(max-width: 680px)").matches;

/* Header: solid on scroll, hide on scroll-down, mobile menu */
const header = document.querySelector("[data-header]");
const toggle = document.querySelector(".menu-toggle");
const menu = document.getElementById("mobile-menu");
let lastY = scrollY;
const onScroll = () => {
  const y = scrollY;
  header.classList.toggle("is-scrolled", y > 40);
  header.classList.toggle("is-hidden", y > 500 && y > lastY && !document.body.classList.contains("menu-open"));
  lastY = y;
};
addEventListener("scroll", onScroll, { passive: true });
header.addEventListener("focusin", () => header.classList.remove("is-hidden")); // keyboard users must never lose the nav
onScroll();

const setMenu = (open) => {
  document.body.classList.toggle("menu-open", open);
  document.body.classList.toggle("no-scroll", open);
  toggle.setAttribute("aria-expanded", open);
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  menu.setAttribute("aria-hidden", !open);
};
toggle?.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
menu?.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));
matchMedia("(min-width: 1025px)").addEventListener("change", (e) => e.matches && setMenu(false));

const normPath = (p) => (p.replace(/#.*$/, "").replace(/\.html$/, "").replace(/\/index$/, "").replace(/\/$/, "") || "/");
const here = normPath(location.pathname);
document.querySelectorAll(".nav a, .mobile-menu__nav a").forEach((a) => {
  const link = normPath(new URL(a.getAttribute("href"), location.href).pathname);
  if (link === here) { a.classList.add("is-active"); a.setAttribute("aria-current", "page"); }
});

/* Hero video: poster first; the video itself starts only after the page has loaded and the loader is gone,
   so it never competes with the first paint. Skipped for reduced motion, data saver and very slow networks. */
document.querySelectorAll(".hero__video").forEach((v) => {
  const mobile = isMobile() && v.dataset.mobile;
  if (reduceMotion || navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || "")) return;
  const start = () => {
    if (document.documentElement.classList.contains("is-loading")) return setTimeout(start, 400);
    v.src = mobile ? v.dataset.mobile : v.dataset.desktop;
    v.play().catch(() => {});
  };
  const arm = () => setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 3000 }) : start()), 2500);
  document.readyState === "complete" ? arm() : addEventListener("load", arm, { once: true });
});

/* Run after the intro loader has finished (immediately when there is none) */
const afterLoader = (fn) => {
  const h = document.documentElement;
  if (!h.classList.contains("is-loading")) return fn();
  const mo = new MutationObserver(() => { if (!h.classList.contains("is-loading")) { mo.disconnect(); fn(); } });
  mo.observe(h, { attributes: true, attributeFilter: ["class"] });
};
/* Hero posters are set once the loader is up, so the first paint only fetches what the loader itself needs */
const setPosters = () => document.querySelectorAll("[data-poster-d]").forEach((el) => {
  el.style.setProperty("--poster-d", `url(${el.dataset.posterD})`);
  el.style.setProperty("--poster-m", `url(${el.dataset.posterM || el.dataset.posterD})`);
});
document.documentElement.classList.contains("is-loading") ? addEventListener("load", setPosters, { once: true }) : setPosters();

/* Lazy images: start loading shortly before they scroll into view */
const lazyIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  const i = e.target; lazyIO.unobserve(i);
  if (i.dataset.lazySrcset) i.srcset = i.dataset.lazySrcset;
  i.src = i.dataset.lazySrc;
}), { rootMargin: "600px 600px" });
const loadLazy = (i) => { lazyIO.unobserve(i); if (i.dataset.lazySrcset) i.srcset = i.dataset.lazySrcset; i.src = i.dataset.lazySrc; };
// pictures that are already on screen load straight away; the rest wait for the intro loader to finish
document.querySelectorAll("img[data-lazy-src]").forEach((i) => { const r = i.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0) loadLazy(i); });
afterLoader(() => document.querySelectorAll("img[data-lazy-src]").forEach((i) => lazyIO.observe(i)));
if (location.hash) addEventListener("load", () => document.querySelectorAll("img[data-lazy-src]").forEach((i) => { const r = i.getBoundingClientRect(); if (r.top < innerHeight + 700) { lazyIO.unobserve(i); if (i.dataset.lazySrcset) i.srcset = i.dataset.lazySrcset; i.src = i.dataset.lazySrc; } }));

/* Reveal on scroll (+ staggered children) */
document.querySelectorAll("[data-stagger]").forEach((g) => [...g.children].forEach((c, i) => c.style.setProperty("--i", i % 8)));
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
  { threshold: 0.12, rootMargin: "0px 0px -60px 0px" }
);
document.querySelectorAll("[data-reveal], [data-stagger]").forEach((el) => io.observe(el));

/* Count-up numbers */
const fmt = new Intl.NumberFormat("en-IN");
const countIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  countIO.unobserve(e.target);
  const end = +e.target.dataset.count, t0 = performance.now(), dur = 1800;
  const step = (t) => {
    const p = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 4)));
    e.target.textContent = fmt.format(v);
    if (p < 1) requestAnimationFrame(step);
  };
  reduceMotion ? (e.target.textContent = fmt.format(end)) : requestAnimationFrame(step);
}), { threshold: 0.6 });
document.querySelectorAll("[data-count]").forEach((el) => { el.textContent = "0"; countIO.observe(el); });

/* Subtle parallax */
const px = [...document.querySelectorAll("[data-parallax]")];
if (px.length && !reduceMotion) {
  const run = () => {
    px.forEach((el) => {
      const r = el.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const off = (r.top + r.height / 2 - innerHeight / 2) * -(+el.dataset.parallax || 0.1);
      el.style.transform = `translate3d(0, ${off.toFixed(1)}px, 0)`;
    });
  };
  addEventListener("scroll", () => requestAnimationFrame(run), { passive: true });
  run();
}

/* Marquees: duplicate the track for a seamless loop */
document.querySelectorAll("[data-marquee]").forEach((m) => {
  const t = m.querySelector(".marquee__track");
  m.appendChild(t.cloneNode(true)).setAttribute("aria-hidden", "true");
});

/* Interior slideshow with progress dots */
document.querySelectorAll(".slides").forEach((wrap) => {
  const imgs = wrap.querySelectorAll("img");
  const dots = document.querySelector(".slide-dots");
  if (!imgs.length) return;
  let i = 0, timer;
  const btns = [...imgs].map((_, n) => {
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", `Show image ${n + 1}`);
    b.onclick = () => go(n);
    dots?.appendChild(b);
    return b;
  });
  const go = (n) => {
    imgs[i].classList.remove("on"); btns[i].classList.remove("on");
    i = n; imgs[i].classList.add("on"); void btns[i].offsetWidth; btns[i].classList.add("on");
    clearTimeout(timer); timer = setTimeout(() => go((i + 1) % imgs.length), 5000);
  };
  go(0);
});

/* Lightbox for any [data-lightbox] container */
(() => {
  const groups = document.querySelectorAll("[data-lightbox]");
  if (!groups.length) return;
  const lb = document.createElement("div");
  lb.className = "lightbox"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Image viewer");
  lb.innerHTML = '<img alt=""><button class="lb-close" aria-label="Close">✕</button><button class="lb-prev" aria-label="Previous">←</button><button class="lb-next" aria-label="Next">→</button><span class="lb-count"></span>';
  document.body.appendChild(lb);
  const img = lb.querySelector("img"), count = lb.querySelector(".lb-count");
  let items = [], idx = 0, opener;
  const show = (n) => {
    idx = (n + items.length) % items.length;
    const a = items[idx];
    img.src = a.getAttribute("href"); img.alt = a.querySelector("img")?.alt || "";
    img.style.animation = "none"; void img.offsetWidth; img.style.animation = "";
    count.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(items.length).padStart(2, "0")}`;
  };
  const close = () => { lb.classList.remove("open"); document.body.classList.remove("no-scroll"); opener?.focus(); };
  groups.forEach((g) => g.addEventListener("click", (e) => {
    const a = e.target.closest("a"); if (!a || !g.contains(a)) return;
    e.preventDefault(); opener = a;
    items = [...g.querySelectorAll("a")].filter((x) => !x.classList.contains("is-hidden"));
    show(items.indexOf(a)); lb.classList.add("open"); document.body.classList.add("no-scroll");
    lb.querySelector(".lb-close").focus();
  }));
  lb.querySelector(".lb-close").onclick = close;
  lb.querySelector(".lb-prev").onclick = () => show(idx - 1);
  lb.querySelector(".lb-next").onclick = () => show(idx + 1);
  lb.addEventListener("click", (e) => e.target === lb && close());
  addEventListener("keydown", (e) => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowLeft") show(idx - 1);
    if (e.key === "ArrowRight") show(idx + 1);
  });
  let sx = 0;
  lb.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); });
})();

/* Gallery filters */
document.querySelectorAll("[data-filters]").forEach((bar) => {
  const grid = document.querySelector(bar.dataset.filters);
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    grid.querySelectorAll("a").forEach((a) => a.classList.toggle("is-hidden", b.dataset.f !== "all" && a.dataset.cat !== b.dataset.f));
  });
});

/* Enquiry form. The site is static (no mail server), so after validation we show a "Review & send" card
   with reliable one-tap channels: WhatsApp, Gmail compose and the default email app, plus copy. */
const ENQUIRY_EMAIL = "sandhatrijv@gmail.com", ENQUIRY_WA = "919676801658";
document.querySelectorAll(".enquiry-form").forEach((form) => {
  const note = form.querySelector(".form-note");
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const showDone = (d) => {
    const lines = [
      "Hello Sandhatri Group, I'd like to enquire about AMARA ONE.", "",
      `Name: ${d.fullName}`, `Mobile: ${d.mobile}`, `Email: ${d.email}`,
      `Interested in: ${d.interest || "-"}`, `Preferred date: ${d.visitDate || "-"}`, `Preferred time: ${d.visitTime || "-"}`,
    ];
    const text = lines.join("\n"), subject = "AMARA ONE enquiry, " + d.fullName;
    const wa = `https://wa.me/${ENQUIRY_WA}?text=${encodeURIComponent(text)}`;
    const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${ENQUIRY_EMAIL}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    const mail = `mailto:${ENQUIRY_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    form.querySelector(".form-done")?.remove();
    const done = document.createElement("div");
    done.className = "form-done"; done.setAttribute("role", "region"); done.setAttribute("aria-label", "Review and send your enquiry");
    done.innerHTML = `
      <div class="form-done__check" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="23"/><path d="m16 27 7 7 14-15"/></svg></div>
      <h3>Almost there, ${esc(d.fullName.split(" ")[0])}.</h3>
      <p>Your details are ready. Choose how to send them to our team, it takes one tap.</p>
      <dl class="form-done__sum">
        <div><dt>Interested in</dt><dd>${esc(d.interest || "Not specified")}</dd></div>
        <div><dt>Preferred day</dt><dd>${esc(d.visitDate || "Any day")}</dd></div>
        <div><dt>Preferred time</dt><dd>${esc(d.visitTime || "Any time")}</dd></div>
        <div><dt>Contact</dt><dd>${esc(d.mobile)}</dd></div>
      </dl>
      <div class="form-done__actions">
        <a class="btn btn--gold" href="${wa}" target="_blank" rel="noopener">Send on WhatsApp <span class="btn__arrow"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 9 9 3M4 3h5v5"/></svg></span></a>
        <a class="btn btn--light" href="${gmail}" target="_blank" rel="noopener">Send via Gmail <span class="btn__arrow"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 9 9 3M4 3h5v5"/></svg></span></a>
      </div>
      <p class="form-done__alt"><a href="${mail}">Open my email app</a> · <button type="button" data-copy-enq>Copy details</button> · <button type="button" data-edit-enq>Edit details</button></p>`;
    form.classList.add("is-done");
    form.append(done);
    done.querySelector("[data-copy-enq]").addEventListener("click", async (ev) => {
      try { await navigator.clipboard.writeText(text); ev.target.textContent = "Copied ✓"; } catch { ev.target.textContent = "Copy failed"; }
      setTimeout(() => (ev.target.textContent = "Copy details"), 1800);
    });
    done.querySelector("[data-edit-enq]").addEventListener("click", () => { form.classList.remove("is-done"); done.remove(); form.querySelector("#fullName")?.focus(); });
    form.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (form.website.value) return; // honeypot
    let ok = true;
    form.querySelectorAll("[required]").forEach((f) => {
      const bad = !f.checkValidity();
      f.closest(".field").classList.toggle("is-invalid", bad);
      if (bad && ok) { f.focus(); ok = false; }
    });
    if (!ok) { note.textContent = "Please complete the highlighted fields."; return; }
    note.textContent = "";
    showDone(Object.fromEntries(new FormData(form)));
  });
  form.addEventListener("input", (e) => e.target.closest(".field")?.classList.remove("is-invalid"));
});

/* Phone swipe carousels: progress bar, counter, depth effect and a one-time swipe nudge */
const phoneMQ = matchMedia("(max-width: 680px)");
document.querySelectorAll("[data-swipe]").forEach((track) => {
  let ui = track.nextElementSibling?.classList.contains("swipe-ui") ? track.nextElementSibling : null;
  const ensureUI = () => {
    if (ui) return;
    ui = document.createElement("div");
    ui.className = "swipe-ui"; ui.setAttribute("aria-hidden", "true");
    ui.innerHTML = '<span class="swipe-ui__bar"><i></i></span><span class="swipe-ui__hint">Swipe</span>';
    track.after(ui);
  };
  const update = () => {
    if (!phoneMQ.matches) { [...track.children].forEach((c) => { c.style.removeProperty("--ss"); c.style.removeProperty("--so"); }); return; }
    ensureUI();
    const kids = [...track.children], max = track.scrollWidth - track.clientWidth;
    const frac = max > 0 ? track.scrollLeft / max : 0;
    const visible = Math.min(1, track.clientWidth / track.scrollWidth);
    ui.style.setProperty("--sw-w", `${visible * 100}%`);
    ui.style.setProperty("--sw-x", `${(frac * (1 - visible) / visible) * 100}%`);
    const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    let idx = 0, best = Infinity;
    kids.forEach((c, i) => {
      const d = c.offsetLeft - pad - track.scrollLeft, w = c.offsetWidth || 1;
      const k = Math.min(1, Math.abs(d) / w);
      if (Math.abs(d) < best) { best = Math.abs(d); idx = i; }
      if (!reduceMotion) { c.style.setProperty("--ss", (1 - k * 0.07).toFixed(3)); c.style.setProperty("--so", (1 - k * 0.4).toFixed(3)); }
    });
    if (frac > 0.98) idx = kids.length - 1;
    ui.querySelector(".swipe-ui__hint")?.toggleAttribute("hidden", track.scrollLeft > 20);
    if (track._idx !== idx) { track._idx = idx; track.dispatchEvent(new CustomEvent("swipe:change", { detail: idx })); }
  };
  track.addEventListener("scroll", () => requestAnimationFrame(update), { passive: true });
  phoneMQ.addEventListener("change", update);
  addEventListener("resize", update);
  new MutationObserver(update).observe(track, { childList: true });
  update();
  if (!reduceMotion) {
    const nio = new IntersectionObserver((es) => {
      if (!es[0].isIntersecting || !phoneMQ.matches) return;
      nio.disconnect();
      setTimeout(() => { if (track.scrollLeft < 5) { track.classList.add("is-nudge"); setTimeout(() => track.classList.remove("is-nudge"), 1800); } }, 500);
    }, { threshold: 0.6 });
    nio.observe(track);
  }
});
