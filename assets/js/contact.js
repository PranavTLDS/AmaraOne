// Contact page: copy-to-clipboard, visit planner (pre-fills the enquiry form), landmark map, animated FAQ.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- toast ---------- */
  const toastEl = document.createElement("div");
  toastEl.className = "toast"; toastEl.setAttribute("role", "status"); toastEl.setAttribute("aria-live", "polite");
  document.body.append(toastEl);
  let toastT;
  const toast = (msg) => { toastEl.textContent = msg; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2200); };

  /* ---------- copy buttons ---------- */
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async () => {
    const text = b.dataset.copy;
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); }
    const old = b.textContent; b.textContent = "Copied"; b.classList.add("is-done"); toast("Copied to clipboard");
    setTimeout(() => { b.textContent = old; b.classList.remove("is-done"); }, 1600);
  }));

  /* ---------- visit planner ---------- */
  const pl = document.querySelector(".planner");
  if (pl) {
    const state = { interest: "Site visit", day: "", dayLabel: "", time: "" };
    const daysEl = pl.querySelector('[data-pl="day"]');
    const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    for (let i = 1; i <= 10; i++) {
      const d = new Date(); d.setDate(d.getDate() + i);
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-pressed", "false"); b.dataset.v = iso(d); b.dataset.l = `${wd[d.getDay()]}, ${d.getDate()} ${mo[d.getMonth()]}`;
      b.innerHTML = `<small>${wd[d.getDay()]}</small><b>${d.getDate()}</b><small>${mo[d.getMonth()]}</small>`;
      daysEl.append(b);
    }
    const sum = (k, v) => (pl.querySelector(`[data-sum="${k}"]`).textContent = v);
    const go = pl.querySelector("[data-pl-go]"), pct = pl.querySelector("[data-pl-pct]"), ring = pl.querySelector(".pl-ring__fg");
    const refresh = () => {
      const p = Math.round(((1 + (state.day ? 1 : 0) + (state.time ? 1 : 0)) / 3) * 100);
      pct.textContent = `${p}%`; ring.style.strokeDashoffset = String(100 - p);
      sum("interest", state.interest); sum("day", state.dayLabel || "Choose a day"); sum("time", state.time || "Choose a time");
      go.disabled = !(state.day && state.time);
    };
    pl.querySelectorAll("[data-pl]").forEach((group) => group.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      group.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      const k = group.dataset.pl;
      if (k === "interest") state.interest = b.dataset.v;
      if (k === "day") { state.day = b.dataset.v; state.dayLabel = b.dataset.l; }
      if (k === "time") state.time = b.dataset.v;
      refresh();
    }));
    go.addEventListener("click", () => {
      const f = document.querySelector(".enquiry-form"); if (!f) return;
      const radio = [...f.querySelectorAll('input[name="interest"]')].find((r) => r.value === state.interest); if (radio) radio.checked = true;
      const date = f.querySelector("#visitDate"), time = f.querySelector("#visitTime");
      if (date) { date.value = state.day; date.dispatchEvent(new Event("input", { bubbles: true })); }
      if (time) { time.value = state.time; time.dispatchEvent(new Event("input", { bubbles: true })); }
      document.getElementById("enquiry").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      setTimeout(() => f.querySelector("#fullName")?.focus({ preventScroll: true }), reduce ? 0 : 800);
      toast("Your visit details were added to the form");
    });
    refresh();
  }

  /* ---------- FAQ accordion ---------- */
  const faq = document.querySelector("[data-faq]");
  if (faq) faq.addEventListener("click", (e) => {
    const q = e.target.closest(".faq__q"); if (!q) return;
    const item = q.parentElement, open = !item.classList.contains("is-open");
    faq.querySelectorAll(".faq__item").forEach((i) => { i.classList.remove("is-open"); i.querySelector(".faq__q").setAttribute("aria-expanded", "false"); });
    if (open) { item.classList.add("is-open"); q.setAttribute("aria-expanded", "true"); }
  });

  /* ---------- cinematic map: flight from space, orbit, landmarks, Google Maps view ---------- */
  const wrap = document.querySelector("[data-cmap]");
  if (wrap && window.maplibregl) {
    const HOME = { name: "AMARA ONE", lng: 80.5495044, lat: 16.4049069 };
    const LM = {
      home: { ...HOME, note: "Haailand Road, Chinakakani · Mangalagiri" },
      nh16: { cat: "connect", name: "NH16 · Vijayawada–Guntur Highway", lng: 80.5532, lat: 16.4083, time: "1 min" },
      haailand: { cat: "fun", name: "Haailand Theme Park & Resort", lng: 80.5521, lat: 16.4069, time: "1 min" },
      hospital: { cat: "health", name: "NRI General Hospital", lng: 80.5573958, lat: 16.415035, time: "2 mins" },
      rail: { cat: "connect", name: "Mangalagiri Railway Station", lng: 80.5646446, lat: 16.4376562, time: "10 mins" },
      airport: { cat: "connect", name: "Vijayawada International Airport", lng: 80.7968, lat: 16.5304, time: "35 mins" },
    };
    const km = (a, b) => { const R = 6371, t = Math.PI / 180, dLa = (b.lat - a.lat) * t, dLo = (b.lng - a.lng) * t; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
    const card = wrap.querySelector("[data-cm-card]"); card.hidden = true;
    const hudStage = wrap.querySelector("[data-hud-stage]"), hudAlt = wrap.querySelector("[data-hud-alt]"), hudCoords = wrap.querySelector("[data-hud-coords]");
    const small = () => matchMedia("(max-width: 1024px)").matches;
    const K = window.AmaraMapKit;
    let map, tilted = true, marker, inited = false, orbiting = false, orbitRaf = 0, flying = false, stageName = "";
    const clearRoute = () => { map?.getSource("croute")?.setData(K.fc([])); };
    const esri = (p) => [`https://server.arcgisonline.com/ArcGIS/rest/services/${p}/MapServer/tile/{z}/{y}/{x}`];

    const stops = [[4.2, "Earth"], [6.4, "India"], [8.6, "Andhra Pradesh"], [11, "Krishna–Guntur region"], [13.6, "Mangalagiri"], [99, "AMARA ONE"]];
    const fmt = new Intl.NumberFormat("en-IN");
    const hud = () => {
      const z = map.getZoom(), c = map.getCenter();
      const alt = (156543 * Math.cos((c.lat * Math.PI) / 180) / Math.pow(2, z)) * 640; // metres, approx.
      hudAlt.textContent = "ALT " + (alt > 2000 ? fmt.format(Math.round(alt / 1000)) + " km" : fmt.format(Math.round(alt)) + " m");
      hudCoords.textContent = `${Math.abs(c.lat).toFixed(4)}° ${c.lat >= 0 ? "N" : "S"} · ${Math.abs(c.lng).toFixed(4)}° ${c.lng >= 0 ? "E" : "W"}`;
      const name = stops.find(([zz]) => z < zz)[1];
      if (name !== stageName) { stageName = name; hudStage.classList.remove("swap"); void hudStage.offsetWidth; hudStage.textContent = name; hudStage.classList.add("swap"); }
    };
    const stopOrbit = () => { orbiting = false; cancelAnimationFrame(orbitRaf); wrap.querySelector('[data-cm="orbit"]').setAttribute("aria-pressed", "false"); };
    const startOrbit = () => {
      if (reduce) return;
      orbiting = true; wrap.querySelector('[data-cm="orbit"]').setAttribute("aria-pressed", "true");
      const spin = () => { if (!orbiting) return; map.setBearing(map.getBearing() + 0.09); orbitRaf = requestAnimationFrame(spin); };
      spin();
    };
    const flyover = () => {
      stopOrbit(); card.hidden = true; marker?.remove(); marker = null; flying = true; clearRoute();
      wrap.classList.remove("is-arrived");
      wrap.querySelectorAll(".cmap__chips button").forEach((b) => b.classList.toggle("is-on", b.dataset.lm === "home"));
      if (reduce) { map.jumpTo({ center: [HOME.lng, HOME.lat], zoom: 16.6, pitch: 62, bearing: -30 }); return arrived(); }
      map.jumpTo({ center: [78.4, 21.2], zoom: 2.6, pitch: 0, bearing: 0 });
      map.flyTo({ center: [HOME.lng, HOME.lat], zoom: 16.6, pitch: 64, bearing: -40, duration: 10500, curve: 1.9, speed: 0.6, essential: true });
      map.once("moveend", arrived);
    };
    const arrived = () => {
      flying = false; wrap.classList.add("is-arrived"); hud();
      showCard("home", false); startOrbit();
    };
    const showCard = (key, fly = true) => {
      const p = LM[key]; marker?.remove(); marker = null; clearRoute();
      wrap.querySelectorAll(".cmap__chips button").forEach((b) => b.classList.toggle("is-on", b.dataset.lm === key));
      card.hidden = false; card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
      if (key === "home") {
        card.innerHTML = `<small>The address</small><strong>AMARA ONE</strong><p>${p.note}</p><div class="map__card-actions"><a href="https://maps.app.goo.gl/vZHztfCYB1mAu66L8" target="_blank" rel="noopener">Open in Google Maps ↗</a></div>`;
        if (fly) map.flyTo({ center: [HOME.lng, HOME.lat], zoom: 16.4, pitch: tilted ? 62 : 0, bearing: tilted ? -30 : 0, duration: reduce ? 0 : 2200 });
        return;
      }
      const el = K.pinEl(p.cat, p.name);
      K.route(HOME, p).then((route) => {
        if (LM[key] !== p || !marker) return;
        map.getSource("croute")?.setData(K.fc([K.lineF(route)]));
      });
      marker = new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(map);
      card.innerHTML = `<small>${p.time} from AMARA ONE</small><strong>${p.name}</strong><p>${km(HOME, p).toFixed(1)} km away</p><div class="map__card-actions"><a href="https://www.google.com/maps/dir/?api=1&origin=${HOME.lat},${HOME.lng}&destination=${p.lat},${p.lng}" target="_blank" rel="noopener">Get directions ↗</a></div>`;
      const b = new maplibregl.LngLatBounds([HOME.lng, HOME.lat], [HOME.lng, HOME.lat]).extend([p.lng, p.lat]);
      map.fitBounds(b, { padding: small() ? { top: 120, bottom: 170, left: 50, right: 50 } : { top: 110, bottom: 130, left: 140, right: 140 }, pitch: tilted ? 58 : 0, bearing: tilted ? -22 : 0, maxZoom: 15.6, duration: reduce ? 0 : 2400 });
    };
    const init = () => {
      if (inited) return; inited = true;
      map = new maplibregl.Map({
        container: "cmap", attributionControl: { compact: true }, cooperativeGestures: true,
        center: [78.4, 21.2], zoom: 2.6, pitch: 0, bearing: 0, maxPitch: 75,
        style: { version: 8,
          sources: { sat: { type: "raster", tiles: esri("World_Imagery"), tileSize: 256, maxzoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" }, roads: { type: "raster", tiles: esri("Reference/World_Transportation"), tileSize: 256, maxzoom: 19 }, labels: { type: "raster", tiles: esri("Reference/World_Boundaries_and_Places"), tileSize: 256, maxzoom: 19 } },
          layers: [{ id: "sat", type: "raster", source: "sat", paint: { "raster-saturation": -0.08, "raster-contrast": 0.08, "raster-brightness-max": 0.92 } }, { id: "roads", type: "raster", source: "roads", paint: { "raster-opacity": 0.55 } }, { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.85 } }],
          sky: { "sky-color": "#1a1610", "horizon-color": "#c9a56f", "fog-color": "#2a2218", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.4 } },
      });
      const homeEl = document.createElement("div");
      homeEl.className = "home-pin";
      homeEl.innerHTML = '<span class="home-pin__ring"></span><span class="home-pin__ring"></span><span class="home-pin__ring"></span><span class="home-pin__disc"><img src="/assets/img/logo-mark.png" alt="" width="34" height="34"></span><span class="home-pin__label">AMARA ONE</span>';
      new maplibregl.Marker({ element: homeEl, anchor: "center" }).setLngLat([HOME.lng, HOME.lat]).addTo(map);
      map.on("load", () => { K.addRoad(map, "croute", { width: 4.5 }); });
      map.on("move", hud); map.on("dragstart", () => { if (!flying) stopOrbit(); });
      hud();
    };
    wrap.querySelector(".cmap__chips").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { stopOrbit(); showCard(b.dataset.lm); } });
    wrap.querySelector('[data-cm="home"]').addEventListener("click", () => { stopOrbit(); showCard("home"); });
    wrap.querySelector('[data-cm="replay"]').addEventListener("click", flyover);
    wrap.querySelector('[data-cm="orbit"]').addEventListener("click", () => (orbiting ? stopOrbit() : startOrbit()));
    wrap.querySelector('[data-cm="tilt"]').addEventListener("click", (e) => {
      tilted = !tilted; e.currentTarget.setAttribute("aria-pressed", tilted); e.currentTarget.textContent = tilted ? "3D" : "2D";
      map.easeTo({ pitch: tilted ? 62 : 0, bearing: tilted ? map.getBearing() || -30 : 0, duration: 1100 });
    });

    // tabs: cinematic 3D <-> Google Maps (iframe loads lazily, only when first opened)
    const gPanel = wrap.querySelector(".cmap__google"), gFrame = gPanel.querySelector("iframe");
    document.querySelectorAll(".cmap__tabs [data-view]").forEach((t) => t.addEventListener("click", () => {
      const google = t.dataset.view === "google";
      document.querySelectorAll(".cmap__tabs [data-view]").forEach((x) => x.setAttribute("aria-selected", x === t));
      wrap.classList.toggle("is-google", google);
      gPanel.hidden = !google;
      if (google) { stopOrbit(); if (!gFrame.src) gFrame.src = gFrame.dataset.src; } else if (map) { setTimeout(() => map.resize(), 50); }
    }));

    new IntersectionObserver((es, io) => { if (es[0].isIntersecting) { io.disconnect(); init(); map.on("load", () => setTimeout(flyover, 400)); } }, { threshold: 0.3 }).observe(wrap);
  }
})();
