// AMARA ONE — interactive satellite location map (MapLibre GL + Esri World Imagery)
(() => {
  const root = document.querySelector("[data-loc]");
  if (!root) return;

  const HOME = { name: "AMARA ONE", lng: 80.5495044, lat: 16.4049069 };
  const ICONS = {
    connect: '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M4 11h16M8 19l-1.5 2M16 19l1.5 2M8 16v3M16 16v3"/>',
    health: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 9v6M9 12h6"/>',
    gov: '<path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10 12 4l10 6z"/>',
    cafe: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
    fun: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7"/>',
    shop: '<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  };
  // Coordinates: OpenStreetMap / Google Maps where available; entries marked ≈ are approximate.
  const CATS = [
    { id: "connect", label: "Connectivity", icon: "connect", places: [
      { name: "NH16 · Vijayawada–Guntur Highway", time: "1", unit: "min", lng: 80.5532, lat: 16.4083 },
      { name: "Mangalagiri Railway Station", time: "10", unit: "mins", lng: 80.5646446, lat: 16.4376562 },
      { name: "Vijayawada City Centre", note: "Benz Circle", time: "20", unit: "mins", lng: 80.6526978, lat: 16.4984418 },
      { name: "Vijayawada International Airport", note: "Gannavaram", time: "35", unit: "mins", lng: 80.7968, lat: 16.5304 },
    ]},
    { id: "health", label: "Healthcare", icon: "health", places: [
      { name: "NRI General Hospital", time: "2", unit: "mins", lng: 80.5573958, lat: 16.415035 },
      { name: "NRI Medical College", time: "2", unit: "mins", lng: 80.5588, lat: 16.4167 }, // ≈
    ]},
    { id: "gov", label: "Government", icon: "gov", places: [
      { name: "Amaravati Capital Region", time: "15", unit: "mins", lng: 80.5225, lat: 16.4985 }, // ≈
      { name: "AP Secretariat & Government Offices", note: "Velagapudi", time: "15–20", unit: "mins", lng: 80.5142766, lat: 16.513824 },
    ]},
    { id: "cafe", label: "Cafés & Dining", icon: "cafe", places: [
      { name: "Hust & Trees Restaurant and Café", time: "2", unit: "mins", lng: 80.5552, lat: 16.4108 }, // ≈
      { name: "meAme Café", time: "3", unit: "mins", lng: 80.5601, lat: 16.4139 }, // ≈
    ]},
    { id: "fun", label: "Entertainment", icon: "fun", places: [
      { name: "Haailand Theme Park & Resort", time: "1", unit: "min", lng: 80.5521, lat: 16.4069 }, // ≈
      { name: "Amaravati Riverfront & Krishna River", time: "15–20", unit: "mins", lng: 80.5816953, lat: 16.4966702 },
    ]},
    { id: "shop", label: "Shopping", icon: "shop", places: [
      { name: "Mangalagiri Shopping & Commercial Hub", time: "10", unit: "mins", lng: 80.5688069, lat: 16.4318209 },
      { name: "Global Emperor Mall", time: "10", unit: "mins", lng: 80.5635, lat: 16.4262 }, // ≈
    ]},
  ];

  const tabsEl = root.querySelector("[data-loc-tabs]");
  const listEl = root.querySelector("[data-loc-list]");
  const card = root.querySelector("[data-map-card]");
  const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">${ICONS[k]}</svg>`;
  const km = (a, b) => {
    const R = 6371, t = Math.PI / 180, dLat = (b.lat - a.lat) * t, dLng = (b.lng - a.lng) * t;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };
  const dirUrl = (p) => `https://www.google.com/maps/dir/?api=1&origin=${HOME.lat},${HOME.lng}&destination=${p.lat},${p.lng}`;

  tabsEl.innerHTML = CATS.map((c, i) =>
    `<button class="loc-tab" role="tab" type="button" tabindex="${i === 0 ? 0 : -1}" data-cat="${c.id}" aria-selected="${i === 0}">${svg(c.icon)}<span>${c.label}</span><b>${c.places.length}</b></button>`
  ).join("");

  const renderList = (cat) => {
    listEl.innerHTML = cat.places.map((p, i) =>
      `<li><button class="loc-item" type="button" data-i="${i}" style="--i:${i}"><span class="loc-item__n">${i + 1}</span><span class="loc-item__name">${p.name}<small>${p.note ? p.note + " · " : ""}${km(HOME, p).toFixed(1)} km away</small></span><span class="loc-item__time">${p.time}<small>${p.unit}</small></span></button></li>`
    ).join("");
  };

  let current = CATS[0];
  renderList(current);

  if (!window.maplibregl) {
    root.querySelector(".loc__map").insertAdjacentHTML("beforeend", '<div class="map-fallback"><img src="assets/img/tUsXHcoAEETe1Rxeao3OWB193c.webp" alt="Location map of AMARA ONE" style="max-height:100%;object-fit:contain"></div>');
    tabsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".loc-tab"); if (!b) return;
      tabsEl.querySelectorAll(".loc-tab").forEach((x) => x.setAttribute("aria-selected", x === b));
      renderList((current = CATS.find((c) => c.id === b.dataset.cat)));
    });
    return;
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mapEl = document.getElementById("map");
  mapEl.setAttribute("aria-label", "Interactive satellite map of AMARA ONE. Use the category tabs and the list of places to explore it; zoom with Ctrl or Command and scroll.");
  ["tilt:Toggle 3D view", "orbit:Orbit around AMARA ONE", "tour:Play a tour of this category", "full:Full screen map", "home:Recenter on AMARA ONE"].forEach((x) => { const [k, l] = x.split(":"); root.querySelector(`[data-map="${k}"]`)?.setAttribute("aria-label", l); });
  card.setAttribute("aria-live", "polite");
  const small = () => matchMedia("(max-width: 1024px)").matches;
  const esri = (path) => [`https://server.arcgisonline.com/ArcGIS/rest/services/${path}/MapServer/tile/{z}/{y}/{x}`];

  const map = new maplibregl.Map({
    container: "map",
    attributionControl: { compact: true },
    cooperativeGestures: true, // never hijack page scroll: ctrl/⌘ + scroll to zoom, two fingers on touch
    dragRotate: true, pitchWithRotate: true,
    center: [HOME.lng, HOME.lat], zoom: 11.2, pitch: 0, bearing: 0, maxPitch: 75,
    style: {
      version: 8,
      sources: {
        sat: { type: "raster", tiles: esri("World_Imagery"), tileSize: 256, maxzoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
        roads: { type: "raster", tiles: esri("Reference/World_Transportation"), tileSize: 256, maxzoom: 19 },
        labels: { type: "raster", tiles: esri("Reference/World_Boundaries_and_Places"), tileSize: 256, maxzoom: 19 },
        dem: { type: "raster-dem", tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: "Terrain © Mapzen/AWS" },
      },
      layers: [
        { id: "sat", type: "raster", source: "sat", paint: { "raster-saturation": -0.08, "raster-contrast": 0.08, "raster-brightness-max": 0.92 } },
        { id: "roads", type: "raster", source: "roads", paint: { "raster-opacity": 0.55 } },
        { id: "labels", type: "raster", source: "labels", paint: { "raster-opacity": 0.85 } },
      ],
      terrain: { source: "dem", exaggeration: 1.6 },
      sky: { "sky-color": "#1a1610", "horizon-color": "#c9a56f", "fog-color": "#2a2218", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.4 },
    },
  });

  // Home marker
  const HOME_INFO = { name: "AMARA ONE", note: "Haailand Road, Chinakakani · Mangalagiri", home: true };
  const homeEl = document.createElement("div");
  homeEl.className = "home-pin";
  homeEl.innerHTML = '<span class="home-pin__ring"></span><span class="home-pin__ring"></span><span class="home-pin__ring"></span><span class="home-pin__disc"><img src="assets/img/logo-mark.png" alt="" width="34" height="34"></span><span class="home-pin__label">AMARA ONE</span>';
  homeEl.setAttribute("role", "button"); homeEl.tabIndex = 0; homeEl.setAttribute("aria-label", "AMARA ONE — show address");
  homeEl.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showCard(HOME_INFO); } });
  homeEl.addEventListener("click", (e) => { e.stopPropagation(); showCard(HOME_INFO); });
  new maplibregl.Marker({ element: homeEl, anchor: "center" }).setLngLat([HOME.lng, HOME.lat]).addTo(map);
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 90, unit: "metric" }), "bottom-right");

  let markers = [], active = -1, drawRaf, lines = [], flowRaf, chip, ready = false;
  let tilted = true, orbiting = false, orbitRaf, touring = false, tourTimer;

  const pinSVG = '<svg viewBox="0 0 36 46"><path d="M18 45s15-15.2 15-27A15 15 0 0 0 3 18c0 11.8 15 27 15 27Z" fill="#e3c896" stroke="#14110d" stroke-width="1.5"/></svg>';
  const fc = (features) => ({ type: "FeatureCollection", features });
  const lineF = (coords, props = {}) => ({ type: "Feature", properties: props, geometry: { type: "LineString", coordinates: coords } });

  const arc = (a, b, n = 72) => {
    // quadratic bezier bowed to one side for a flight-path look
    const mx = (a.lng + b.lng) / 2, my = (a.lat + b.lat) / 2;
    const dx = b.lng - a.lng, dy = b.lat - a.lat, k = 0.22;
    const cx = mx - dy * k, cy = my + dx * k;
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, u = 1 - t;
      return [u * u * a.lng + 2 * u * t * cx + t * t * b.lng, u * u * a.lat + 2 * u * t * cy + t * t * b.lat];
    });
  };
  const circle = (rKm, n = 128) => {
    const dLat = rKm / 110.574, dLng = rKm / (111.32 * Math.cos((HOME.lat * Math.PI) / 180));
    return Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 * Math.PI; return [HOME.lng + dLng * Math.cos(t), HOME.lat + dLat * Math.sin(t)]; });
  };

  const setRoutes = (progress) => {
    map.getSource("routes")?.setData(fc(lines.map((c, i) => lineF(c.slice(0, Math.max(2, Math.ceil(c.length * progress))), { i }))));
  };

  /* ---------- card ---------- */
  const showCard = (p) => {
    card.hidden = false;
    card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
    if (p.home) {
      card.innerHTML = `<small>The address</small><strong>${p.name}</strong><p>${p.note}</p><div class="map__card-actions"><a href="https://maps.app.goo.gl/vZHztfCYB1mAu66L8" target="_blank" rel="noopener">Open in Google Maps ↗</a></div>`;
      return;
    }
    const n = current.places.length;
    card.innerHTML = `<small>${current.label} · ${active + 1} of ${n}</small><strong>${p.name}</strong>
      <div class="map__card-stats"><span><b>${p.time}</b> ${p.unit}</span><span><b>${km(HOME, p).toFixed(1)}</b> km</span>${p.note ? `<span>${p.note}</span>` : ""}</div>
      <div class="map__card-actions"><a href="${dirUrl(p)}" target="_blank" rel="noopener">Directions ↗</a>${n > 1 ? `<span class="map__card-nav"><button type="button" data-step="-1" aria-label="Previous place">‹</button><button type="button" data-step="1" aria-label="Next place">›</button></span>` : ""}</div>`;
  };
  card.addEventListener("click", (e) => {
    const b = e.target.closest("[data-step]"); if (!b) return;
    stopAll();
    const n = current.places.length;
    selectPlace((Math.max(active, 0) + +b.dataset.step + n) % n);
  });

  /* ---------- active route: flowing dashes + midpoint chip ---------- */
  const DASH = [[0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0], [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5]];
  const setActiveRoute = (i) => {
    cancelAnimationFrame(flowRaf);
    chip?.remove(); chip = null;
    if (!map.getLayer("route-active")) return;
    map.setPaintProperty("routes", "line-opacity", i < 0 ? 1 : 0.28);
    map.setPaintProperty("routes-glow", "line-opacity", i < 0 ? 0.45 : 0.12);
    if (i < 0) { map.getSource("route-active").setData(fc([])); return; }
    const c = lines[i];
    map.getSource("route-active").setData(fc([lineF(c)]));
    const p = current.places[i], mid = c[Math.floor(c.length / 2)];
    const el = document.createElement("div");
    el.className = "route-chip";
    el.innerHTML = `<b>${p.time}</b> ${p.unit} · ${km(HOME, p).toFixed(1)} km`;
    chip = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(mid).addTo(map);
    if (reduce) return;
    let step = -1;
    const flow = (t) => {
      const s = Math.floor(t / 60) % DASH.length;
      if (s !== step) { step = s; map.setPaintProperty("route-active", "line-dasharray", DASH[s]); }
      flowRaf = requestAnimationFrame(flow);
    };
    flowRaf = requestAnimationFrame(flow);
  };

  /* ---------- camera ---------- */
  const pads = (place) => small()
    ? { top: 84, bottom: place ? 170 : 96, left: 92, right: 72 }
    : { top: 110, bottom: place ? 170 : 130, left: 120, right: 120 };
  const fitCategory = (cat) => {
    const b = new maplibregl.LngLatBounds([HOME.lng, HOME.lat], [HOME.lng, HOME.lat]);
    cat.places.forEach((p) => b.extend([p.lng, p.lat]));
    map.fitBounds(b, { padding: pads(false), pitch: tilted ? 58 : 0, bearing: tilted ? -18 : 0, maxZoom: 15.2, duration: reduce ? 0 : 2400, essential: true, curve: 1.5 });
  };

  const syncList = (i, scroll) => {
    listEl.querySelectorAll(".loc-item").forEach((el) => el.classList.toggle("is-active", +el.dataset.i === i));
    if (scroll && i >= 0 && listEl.scrollWidth > listEl.clientWidth + 4) {
      const li = listEl.children[i];
      if (li) { swipeLock = performance.now() + 900; listEl.scrollTo({ left: li.offsetLeft - parseFloat(getComputedStyle(listEl).paddingLeft || 0), behavior: reduce ? "auto" : "smooth" }); }
    }
  };

  const selectPlace = (i, { fly = true, scrollList = true } = {}) => {
    active = i;
    markers.forEach((m, n) => m.getElement().classList.toggle("is-active", n === i));
    syncList(i, scrollList);
    showCard(current.places[i]);
    setActiveRoute(i);
    if (fly) {
      const p = current.places[i];
      const b = new maplibregl.LngLatBounds([HOME.lng, HOME.lat], [HOME.lng, HOME.lat]).extend([p.lng, p.lat]);
      map.fitBounds(b, { padding: pads(true), pitch: tilted ? 62 : 0, bearing: tilted ? -24 + (i % 2 ? 14 : 0) : 0, maxZoom: 16, duration: reduce ? 0 : 2200, essential: true });
    }
  };

  const clearSelection = () => {
    active = -1; card.hidden = true;
    markers.forEach((m) => m.getElement().classList.remove("is-active"));
    syncList(-1);
    setActiveRoute(-1);
  };

  /* ---------- categories ---------- */
  const showCategory = (cat) => {
    stopTour();
    current = cat; clearSelection();
    markers.forEach((m) => { const el = m.getElement(); el.classList.add("is-leaving"); setTimeout(() => m.remove(), 280); });
    renderList(cat);
    markers = cat.places.map((p, i) => {
      const el = document.createElement("div");
      el.className = "pin";
      el.style.setProperty("--d", `${450 + i * 150}ms`);
      el.innerHTML = `<span class="pin__pulse"></span><span class="pin__body">${pinSVG}<span class="pin__n">${i + 1}</span></span><span class="pin__label">${p.name} · ${p.time} ${p.unit}</span>`;
      el.setAttribute("role", "button"); el.tabIndex = 0;
      el.setAttribute("aria-label", `${i + 1}. ${p.name}, ${p.time} ${p.unit} from AMARA ONE`);
      el.addEventListener("click", (e) => { e.stopPropagation(); stopAll(); selectPlace(i); });
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stopAll(); selectPlace(i); } });
      el.addEventListener("mouseenter", () => listEl.querySelector(`.loc-item[data-i="${i}"]`)?.classList.add("is-hover"));
      el.addEventListener("mouseleave", () => listEl.querySelector(`.loc-item[data-i="${i}"]`)?.classList.remove("is-hover"));
      return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(map);
    });
    cancelAnimationFrame(drawRaf);
    lines = cat.places.map((p) => arc(HOME, p));
    const t0 = performance.now(), dur = reduce ? 1 : 1800;
    const tick = (t) => {
      const k = Math.min(1, (t - t0 - 400) / dur);
      setRoutes(Math.max(0, 1 - Math.pow(1 - k, 3)));
      if (k < 1) drawRaf = requestAnimationFrame(tick);
    };
    drawRaf = requestAnimationFrame(tick);
    fitCategory(cat);
  };

  /* ---------- tabs + list ---------- */
  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest(".loc-tab"); if (!b) return;
    tabsEl.querySelectorAll(".loc-tab").forEach((x) => { x.setAttribute("aria-selected", x === b); x.tabIndex = x === b ? 0 : -1; });
    tabsEl.scrollTo({ left: b.offsetLeft - 22, behavior: reduce ? "auto" : "smooth" });
    stopAll();
    showCategory(CATS.find((c) => c.id === b.dataset.cat));
  });
  tabsEl.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    const tabs = [...tabsEl.children], i = tabs.indexOf(document.activeElement);
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    n.focus(); n.click();
  });
  listEl.addEventListener("click", (e) => {
    const b = e.target.closest(".loc-item"); if (!b) return;
    stopAll();
    selectPlace(+b.dataset.i, { scrollList: false });
    const mapBox = root.querySelector(".loc__map").getBoundingClientRect();
    if (small() && (mapBox.bottom < 80 || mapBox.top > innerHeight - 80)) root.querySelector(".loc__map").scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  });
  listEl.addEventListener("mouseover", (e) => {
    const b = e.target.closest(".loc-item"); if (!b) return;
    markers.forEach((m, n) => m.getElement().classList.toggle("is-active", n === +b.dataset.i || n === active));
  });
  listEl.addEventListener("mouseleave", () => markers.forEach((m, n) => m.getElement().classList.toggle("is-active", n === active)));

  // Phone: swiping the place cards moves the map to that place
  let swipeLock = 0, userSwipe = false, swipeT;
  ["touchstart", "pointerdown", "wheel"].forEach((ev) => listEl.addEventListener(ev, () => (userSwipe = true), { passive: true }));
  listEl.addEventListener("swipe:change", (e) => {
    if (!userSwipe || performance.now() < swipeLock) return;
    clearTimeout(swipeT);
    swipeT = setTimeout(() => { stopAll(); if (e.detail !== active) selectPlace(e.detail, { scrollList: false }); }, 260);
  });

  /* ---------- controls ---------- */
  const ctl = (k) => root.querySelector(`[data-map="${k}"]`);
  ctl("tilt").addEventListener("click", (e) => {
    tilted = !tilted;
    e.currentTarget.setAttribute("aria-pressed", tilted);
    e.currentTarget.textContent = tilted ? "3D" : "2D";
    map.easeTo({ pitch: tilted ? 60 : 0, bearing: tilted ? map.getBearing() || -18 : 0, duration: 1200 });
  });
  const stopOrbit = () => { orbiting = false; cancelAnimationFrame(orbitRaf); ctl("orbit").setAttribute("aria-pressed", "false"); };
  const stopTour = () => { touring = false; clearTimeout(tourTimer); ctl("tour")?.setAttribute("aria-pressed", "false"); };
  const stopAll = () => { stopOrbit(); stopTour(); };
  ctl("orbit").addEventListener("click", () => {
    if (orbiting) return stopOrbit();
    stopTour(); clearSelection();
    orbiting = true; ctl("orbit").setAttribute("aria-pressed", "true");
    map.flyTo({ center: [HOME.lng, HOME.lat], zoom: 15.6, pitch: 64, duration: reduce ? 0 : 1800 });
    map.once("moveend", () => {
      const spin = () => { if (!orbiting) return; map.setBearing(map.getBearing() + 0.12); orbitRaf = requestAnimationFrame(spin); };
      spin();
    });
  });
  ctl("tour").addEventListener("click", () => {
    if (touring) return stopTour();
    stopOrbit();
    touring = true; ctl("tour").setAttribute("aria-pressed", "true");
    let i = active < 0 ? 0 : active;
    const next = () => {
      if (!touring) return;
      selectPlace(i);
      i = (i + 1) % current.places.length;
      tourTimer = setTimeout(next, reduce ? 3500 : 4800);
    };
    next();
  });
  ctl("home").addEventListener("click", () => {
    stopAll(); clearSelection();
    map.flyTo({ center: [HOME.lng, HOME.lat], zoom: 15.4, pitch: tilted ? 60 : 0, bearing: tilted ? -20 : 0, duration: reduce ? 0 : 2000 });
    showCard(HOME_INFO);
  });
  const mapBox = root.querySelector(".loc__map");
  ctl("full").addEventListener("click", () => {
    const on = !mapBox.classList.contains("is-full");
    mapBox.classList.toggle("is-full", on);
    document.body.classList.toggle("no-scroll", on);
    ctl("full").setAttribute("aria-pressed", on);
    ctl("full").setAttribute("aria-label", on ? "Exit full screen" : "Full screen map");
    setTimeout(() => map.resize(), 60);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && mapBox.classList.contains("is-full")) ctl("full").click(); });
  map.on("dragstart", stopAll);
  map.on("click", () => { stopTour(); clearSelection(); });

  /* ---------- layers ---------- */
  map.on("load", () => {
    root.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");

    // Distance rings around AMARA ONE
    const RINGS = [2, 5, 10, 25];
    map.addSource("rings", { type: "geojson", data: fc(RINGS.map((r) => lineF(circle(r), { r }))) });
    map.addLayer({ id: "rings", type: "line", source: "rings", paint: { "line-color": "#f4ead9", "line-width": 1.2, "line-opacity": 0.5, "line-dasharray": [2, 3] } });
    RINGS.forEach((r) => {
      const el = document.createElement("div");
      el.className = "ring-label"; el.textContent = `${r} km`;
      new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(circle(r, 4)[1]).addTo(map);
    });

    // Route arcs (all), plus the selected route drawn on top with flowing dashes
    map.addSource("routes", { type: "geojson", data: fc([]), lineMetrics: true });
    map.addLayer({ id: "routes-glow", type: "line", source: "routes", layout: { "line-cap": "round" }, paint: { "line-color": "#f2c46d", "line-width": 12, "line-opacity": 0.45, "line-blur": 6, "line-opacity-transition": { duration: 400 } } });
    map.addLayer({ id: "routes", type: "line", source: "routes", layout: { "line-cap": "round" }, paint: { "line-width": 3.5, "line-opacity-transition": { duration: 400 }, "line-gradient": ["interpolate", ["linear"], ["line-progress"], 0, "#ffffff", 0.5, "#ffe2a8", 1, "#f2b84b"] } });
    map.addSource("route-active", { type: "geojson", data: fc([]) });
    map.addLayer({ id: "route-active-base", type: "line", source: "route-active", layout: { "line-cap": "round" }, paint: { "line-color": "#14110d", "line-width": 7, "line-opacity": 0.55 } });
    map.addLayer({ id: "route-active", type: "line", source: "route-active", paint: { "line-color": "#ffd98a", "line-width": 4.5, "line-dasharray": [0, 4, 3] } });
    // (No fill-extrusion here: with raster-dem terrain on, it stops the line layers from drawing.)

    ready = true;
    const start = () => showCategory(current);
    if (reduce) return start();
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) { io.disconnect(); setTimeout(start, 300); } }, { threshold: 0.35 });
    io.observe(root);
  });

  map.on("error", (e) => console.warn("map:", e?.error?.message || e));
})();
