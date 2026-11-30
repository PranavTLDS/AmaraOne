// Shared map pieces for Home + Contact: category pins and neat road-style routes that follow real roads.
window.AmaraMapKit = (() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ICONS = {
    connect: '<rect x="4" y="5" width="16" height="11" rx="3"/><path d="M4 11h16M8 19l-1.5 2M16 19l1.5 2M8 16v3M16 16v3"/>',
    health: '<path d="M12 5v14M5 12h14"/>',
    gov: '<path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10 12 4l10 6z"/>',
    cafe: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
    fun: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7"/>',
    shop: '<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
  };
  const COLORS = { connect: "#6fb6e4", health: "#ef7f7a", gov: "#e3c896", cafe: "#f2a45e", fun: "#7ad08a", shop: "#d98fd2" };
  const LABELS = { connect: "Connectivity", health: "Healthcare", gov: "Government", cafe: "Cafés & Dining", fun: "Entertainment", shop: "Shopping" };

  /** Pin markup for a category: coloured teardrop with that category's icon. */
  const pinHTML = (cat, label) => `<span class="pin__pulse"></span><span class="pin__body"><span class="pin__disc"><svg viewBox="0 0 24 24" fill="none" stroke="#14110d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[cat]}</svg></span><span class="pin__stem"></span></span><span class="pin__label">${label}</span>`;
  const pinEl = (cat, label, delayMs = 0) => { const el = document.createElement("div"); el.className = "pin"; el.dataset.cat = cat; el.style.setProperty("--pc", COLORS[cat]); el.style.setProperty("--d", `${delayMs}ms`); el.innerHTML = pinHTML(cat, label); return el; };

  /** Gentle single-bend path (neat, not swirly). */
  const arc = (a, b, n = 96, k = 0.1) => {
    const mx = (a.lng + b.lng) / 2, my = (a.lat + b.lat) / 2, dx = b.lng - a.lng, dy = b.lat - a.lat;
    const cx = mx - dy * k, cy = my + dx * k;
    return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a.lng + 2 * u * t * cx + t * t * b.lng, u * u * a.lat + 2 * u * t * cy + t * t * b.lat]; });
  };

  /** Real driving geometry from the public OSRM router (only fixed landmark coordinates are sent); falls back to a neat arc. */
  const cache = new Map();
  const route = async (a, b) => {
    const key = [a.lng, a.lat, b.lng, b.lat].join(",");
    if (cache.has(key)) return cache.get(key);
    try { const hit = sessionStorage.getItem("amara_rt_" + key); if (hit) { const r = JSON.parse(hit); cache.set(key, r); return r; } } catch {}
    let out = null;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4500);
      const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`, { signal: ctl.signal });
      clearTimeout(t);
      const j = await res.json();
      const c = j.routes && j.routes[0] && j.routes[0].geometry.coordinates;
      if (c && c.length > 1) out = c;
    } catch {}
    if (!out) out = arc(a, b);
    cache.set(key, out);
    try { if (out.length > 2) sessionStorage.setItem("amara_rt_" + key, JSON.stringify(out)); } catch {}
    return out;
  };
  const routes = (a, places) => Promise.all(places.map((p) => route(a, p)));

  const fc = (features) => ({ type: "FeatureCollection", features });
  const lineF = (coords, props = {}) => ({ type: "Feature", properties: props, geometry: { type: "LineString", coordinates: coords } });

  /** Road-style layers: dark casing + light line (+ thin centre dash). `id` prefixes the layer/source names. */
  const addRoad = (map, id, { width = 4 } = {}) => {
    map.addSource(id, { type: "geojson", data: fc([]) });
    const cap = { "line-cap": "round", "line-join": "round" };
    map.addLayer({ id: id + "-casing", type: "line", source: id, layout: cap, paint: { "line-color": "#14110d", "line-width": width + 5, "line-opacity": 0.7, "line-opacity-transition": { duration: 400 } } });
    map.addLayer({ id: id + "-line", type: "line", source: id, layout: cap, paint: { "line-color": "#f0cf8a", "line-width": width, "line-opacity": 0.95, "line-opacity-transition": { duration: 400 } } });
    map.addLayer({ id: id + "-dash", type: "line", source: id, layout: { "line-cap": "butt" }, paint: { "line-color": "#14110d", "line-width": 0.9, "line-dasharray": [2, 2.4], "line-opacity": 0.55 } });
  };
  const setRoad = (map, id, lines, activeIdx = -1) => {
    map.getSource(id)?.setData(fc(lines.map((c, i) => lineF(c, { i }))));
    const dim = activeIdx >= 0 ? 0.35 : 1;
    ["-casing", "-line"].forEach((s) => map.getLayer(id + s) && map.setPaintProperty(id + s, "line-opacity", s === "-casing" ? 0.7 * dim : 0.95 * dim));
  };

  return { ICONS, COLORS, LABELS, pinEl, arc, route, routes, addRoad, setRoad, lineF, fc };
})();
