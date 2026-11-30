/* "Our Process" timeline (home page): the progress line is drawn as a road, with a car driving along it.

   Framer's own timeline component fills each step in a short burst of scrolling and then pauses, so the
   line moved unevenly. This script hides Framer's gold fills and draws its own: one continuous SVG path
   that follows the beige track (straight on phone, zig-zag with rounded corners on tablet/desktop).
   Progress is a single value mapped linearly to scroll position, so every part of the line advances at
   the same speed, and it is eased slightly for a gliding feel. The car rides the tip of the line and turns
   smoothly through the corners.
   Look: the whole route is a light sand-coloured road with faint centre dashes ("road ahead"); the part
   already travelled is dark asphalt with gold edge lines and cream centre dashes. Framer's thin beige
   track is hidden; its geometry is still used to place the road. */
(function () {
  "use strict";
  var GOLD = "rgb(184, 149, 106)";
  var TRACK = "rgb(232, 224, 212)";
  var ROAD = 34;            // road width (narrower on small phones, see build())
  var DASH = "12 12";       // centre-line markings
  var COLORS = {
    aheadRoad: "#ebe4d8", aheadDash: "#ffffff",
    edge: GOLD, asphalt: "#2f2924", dash: "#f3e2bd"
  };
  var CORNER = 45;          // centre-line radius of Framer's rounded corners (100px circle, 10px border)
  var ANCHOR = 0.6;         // the tip follows this point of the viewport height
  var EASE = 0.14;          // per-frame easing towards the target progress (1 = no easing)
  var CAR_W = 30, CAR_H = 63;
  var SVGNS = "http://www.w3.org/2000/svg";
  var uid = 0;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // top-down car photo (assets/img/process-car.png, 150x314, bonnet pointing down = direction of travel)
  var CAR_HTML = '<img src="/assets/img/process-car.png?v=4" width="' + CAR_W + '" height="' + CAR_H +
    '" alt="" decoding="async" draggable="false" style="display:block;width:100%;height:100%">';

  var style = document.createElement("style");
  style.textContent =
    "[data-amara-hide]{opacity:0!important;transition:none!important}" +
    ".amara-process-line,.amara-process-car{position:absolute;top:0;left:0;pointer-events:none}" +
    ".amara-process-line{overflow:visible;z-index:3}" +
    ".amara-process-car{width:" + CAR_W + "px;height:" + CAR_H + "px;z-index:5;will-change:transform,opacity;" +
    "filter:drop-shadow(0 4px 6px rgba(20,15,10,.35));transition:opacity .35s ease}";
  (document.head || document.documentElement).appendChild(style);

  var tracks = [];          // one per visible timeline
  var raf = 0;

  /* ---------- finding the timelines ---------- */

  // A Framer page contains every breakpoint's copy of the timeline; only use the ones a visitor can see.
  function isShown(root) {
    if (root.offsetParent === null && getComputedStyle(root).position !== "fixed") return false;
    var r = root.getBoundingClientRect();
    if (r.width < 1 || r.right < -40 || r.left > window.innerWidth + 40) return false;
    for (var p = root.parentElement; p && p !== document.body; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display !== "contents" && cs.overflow !== "visible" && p.getBoundingClientRect().height < 20) return false;
    }
    return true;
  }

  function timelineRoots() {
    var roots = [], els = document.querySelectorAll("div[style]");
    for (var i = 0; i < els.length; i++) {
      var st = els[i].style;
      if (st.backgroundColor !== GOLD || st.borderRadius === "50%") continue;
      if (st.height !== "10px" && !/%$/.test(st.height)) continue;
      var root = els[i].closest('[class*="-container"]');
      if (root && roots.indexOf(root) < 0) roots.push(root);
    }
    return roots.filter(isShown);
  }

  /* ---------- geometry ---------- */

  // Centre-line polyline of the beige track, in root coordinates and path order.
  function trackPoints(root) {
    var rr = root.getBoundingClientRect(), bars = [], els = root.querySelectorAll("div[style]");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.style.backgroundColor !== TRACK) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      var vert = r.width <= 14 && r.height > r.width, horiz = r.height <= 14 && r.width > r.height;
      if (!vert && !horiz) continue;
      bars.push({
        vert: vert,
        x0: r.left - rr.left, x1: r.right - rr.left, y0: r.top - rr.top, y1: r.bottom - rr.top,
        cx: (r.left + r.right) / 2 - rr.left, cy: (r.top + r.bottom) / 2 - rr.top
      });
    }
    var V = bars.filter(function (b) { return b.vert; });
    var H = bars.filter(function (b) { return !b.vert; });
    if (!V.length) return null;
    // the end dot sits at the bottom of the last vertical; the start dot at the top of the first
    var pts = [[V[0].cx, V[0].y0]];
    for (var k = 0; k < H.length && k + 1 < V.length; k++) {
      pts.push([V[k].cx, H[k].cy]);
      pts.push([V[k + 1].cx, H[k].cy]);
    }
    var last = V[Math.min(V.length - 1, H.length)];
    if (V.length === 1) last = V[0];
    pts.push([last.cx, last.y1]);
    return pts;
  }

  function pathData(pts) {
    var d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var i = 1; i < pts.length - 1; i++) {
      var a = pts[i - 1], b = pts[i], c = pts[i + 1];
      var l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (l1 < 0.5 || l2 < 0.5) continue;
      var r = Math.min(CORNER, l1 / 2, l2 / 2);
      var ux = (b[0] - a[0]) / l1, uy = (b[1] - a[1]) / l1, vx = (c[0] - b[0]) / l2, vy = (c[1] - b[1]) / l2;
      var sweep = ux * vy - uy * vx > 0 ? 1 : 0;
      d += " L" + (b[0] - ux * r).toFixed(1) + " " + (b[1] - uy * r).toFixed(1) +
        " A" + r + " " + r + " 0 0 " + sweep + " " + (b[0] + vx * r).toFixed(1) + " " + (b[1] + vy * r).toFixed(1);
    }
    var z = pts[pts.length - 1];
    return d + " L" + z[0].toFixed(1) + " " + z[1].toFixed(1);
  }

  // Hide Framer's own track: the uneven gold fills, the thin beige line and their corner pieces.
  // Framer's round start/end dots are replaced by markers sized to the road (see build()).
  function hideFramerLine(root) {
    var els = root.querySelectorAll("div");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.hasAttribute("data-amara-hide") || e.closest(".amara-process-car")) continue;
      var st = e.style;
      var cs = getComputedStyle(e);
      var bc = cs.borderTopStyle !== "none" ? [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor] : [];
      if (cs.backgroundColor === GOLD || cs.backgroundColor === TRACK ||
          bc.indexOf(GOLD) >= 0 || bc.indexOf(TRACK) >= 0)
        e.setAttribute("data-amara-hide", "");
    }
  }

  function build(t) {
    var pts = trackPoints(t.root);
    if (!pts || pts.length < 2) return false;
    hideFramerLine(t.root);
    var d = pathData(pts), rr = t.root.getBoundingClientRect();
    // on narrow phones the line sits close to the screen edge: narrow the road and shrink the car to fit
    var lineX = rr.left + Math.min.apply(null, pts.map(function (q) { return q[0]; }));
    var road = Math.max(14, Math.min(ROAD, (lineX - 2) * 2));
    t.scale = Math.max(0.6, Math.min(1, (road - 4) / CAR_W));
    t.paths.forEach(function (el) { el.setAttribute("d", d); });
    t.aheadRoad.setAttribute("stroke-width", road);
    t.edge.setAttribute("stroke-width", road);
    t.asphalt.setAttribute("stroke-width", road - 2 * Math.max(2, Math.round(road * 0.08)));
    t.aheadDash.setAttribute("stroke-width", Math.max(1.5, road * 0.06));
    t.dash.setAttribute("stroke-width", Math.max(1.5, road * 0.07));
    t.reveal.setAttribute("stroke-width", road + 4);
    t.len = t.reveal.getTotalLength();
    t.path = t.reveal;
    [0, t.len].forEach(function (at, i) {
      var pt = t.reveal.getPointAtLength(at);
      t.caps[i].forEach(function (c, j) {
        c.setAttribute("cx", pt.x.toFixed(1));
        c.setAttribute("cy", pt.y.toFixed(1));
        c.setAttribute("r", j ? Math.max(3, road * 0.16) : road / 2 + 5);
      });
    });
    var W = Math.ceil(rr.width), H = Math.ceil(rr.height);
    t.svg.setAttribute("width", W);
    t.svg.setAttribute("height", H);
    ["x", "y"].forEach(function (k) { t.mask.setAttribute(k, -100); });
    t.mask.setAttribute("width", W + 200);
    t.mask.setAttribute("height", H + 200);
    t.top = pts[0][1];
    t.bottom = pts[pts.length - 1][1];
    return true;
  }

  function create(root) {
    if (getComputedStyle(root).position === "static") root.style.position = "relative";
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "amara-process-line");
    svg.setAttribute("aria-hidden", "true");
    var id = "amara-road-" + (++uid);
    function mk(tag, attrs, parent) {
      var el = document.createElementNS(SVGNS, tag);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      (parent || svg).appendChild(el);
      return el;
    }
    var line = { fill: "none", "stroke-linecap": "butt", "stroke-linejoin": "round" };
    function road(stroke, extra, parent) {
      var a = {}; for (var k in line) a[k] = line[k];
      a.stroke = stroke; for (var j in extra) a[j] = extra[j];
      return mk("path", a, parent);
    }
    var defs = mk("defs", {});
    var mask = mk("mask", { id: id, maskUnits: "userSpaceOnUse" }, defs);
    // the travelled part of the road is revealed by this stroke, whose dash length grows with scroll
    var reveal = road("#fff", {}, mask);
    // road ahead
    var aheadRoad = road(COLORS.aheadRoad, {});
    var aheadDash = road(COLORS.aheadDash, { "stroke-dasharray": DASH, opacity: ".9" });
    // travelled road: gold edge lines, asphalt, centre dashes
    var g = mk("g", { mask: "url(#" + id + ")" });
    var edge = road(COLORS.edge, {}, g);
    var asphalt = road(COLORS.asphalt, {}, g);
    var dash = road(COLORS.dash, { "stroke-dasharray": DASH }, g);
    // start / finish markers: gold disc with a light centre, wider than the road so its ends are covered
    var caps = [0, 1].map(function () {
      return [mk("circle", { fill: GOLD }), mk("circle", { fill: "#fff8ea" })];
    });
    var car = document.createElement("div");
    car.className = "amara-process-car";
    car.innerHTML = CAR_HTML;
    car.style.opacity = "0";
    // before the dots so the round start/end dots stay on top of the line
    root.insertBefore(svg, root.firstChild);
    root.appendChild(car);
    var t = {
      root: root, svg: svg, car: car, len: 0, shown: -1, ro: null, scale: 1,
      mask: mask, reveal: reveal, path: reveal, aheadRoad: aheadRoad, aheadDash: aheadDash,
      edge: edge, asphalt: asphalt, dash: dash, caps: caps,
      paths: [reveal, aheadRoad, aheadDash, edge, asphalt, dash]
    };
    if (window.ResizeObserver) {
      t.ro = new ResizeObserver(function () { t.dirty = true; schedule(); });
      t.ro.observe(root);
    }
    t.dirty = true;
    return t;
  }

  function destroy(t) {
    if (t.ro) t.ro.disconnect();
    [t.svg, t.car].forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
    var hidden = t.root.querySelectorAll("[data-amara-hide]");
    for (var i = 0; i < hidden.length; i++) hidden[i].removeAttribute("data-amara-hide");
  }

  /* ---------- per-frame ---------- */

  function target(t) {
    var rr = t.root.getBoundingClientRect();
    var a = window.innerHeight * ANCHOR;
    var p = (a - (rr.top + t.top)) / Math.max(1, t.bottom - t.top);
    return Math.max(0, Math.min(1, p));
  }

  function render(t) {
    var L = t.len * t.shown;
    t.reveal.style.strokeDasharray = L.toFixed(2) + " " + (t.len + 1);
    t.car.style.opacity = t.shown > 0.002 ? "1" : "0";
    var back = Math.max(0, L - (CAR_H / 2 - 6));           // car centre, a little behind the tip
    var p = t.path.getPointAtLength(back);
    var q = t.path.getPointAtLength(Math.min(t.len, back + 2));
    var o = t.path.getPointAtLength(Math.max(0, back - 2));
    var ang = Math.atan2(q.y - o.y, q.x - o.x) * 180 / Math.PI - 90;  // car art faces down (+y)
    if (t.reverse) ang += 180;
    t.car.style.transform =
      "translate(" + (p.x - CAR_W / 2).toFixed(2) + "px," + (p.y - CAR_H / 2).toFixed(2) + "px) rotate(" + ang.toFixed(2) + "deg)" +
      (t.scale < 1 ? " scale(" + t.scale.toFixed(3) + ")" : "");
  }

  // Find (or drop) timelines and rebuild their geometry. Runs on load/resize, not every frame.
  function refresh() {
    var roots = timelineRoots(), next = [];
    for (var i = 0; i < roots.length; i++) {
      var t = null;
      for (var j = 0; j < tracks.length; j++) if (tracks[j].root === roots[i] && tracks[j].svg.isConnected) t = tracks[j];
      next.push(t || create(roots[i]));
    }
    for (var k = 0; k < tracks.length; k++) if (next.indexOf(tracks[k]) < 0) destroy(tracks[k]);
    tracks = next;
    tracks.forEach(function (t) { t.dirty = true; });
    schedule();
  }

  function frame() {
    raf = 0;
    var moving = false;
    for (var i = 0; i < tracks.length; i++) {
      var t = tracks[i];
      if (t.dirty) { if (!build(t)) continue; t.dirty = false; }
      var goal = target(t);
      if (t.shown < 0 || reduceMotion) t.shown = goal;
      var delta = goal - t.shown;
      if (Math.abs(delta) * t.len > 0.3) {
        if (Math.abs(delta) * t.len > 1) t.reverse = delta < 0;
        t.shown += delta * EASE;
        moving = true;
      } else t.shown = goal;
      render(t);
    }
    if (moving) raf = requestAnimationFrame(frame);
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }

  function boot() {
    window.addEventListener("scroll", schedule, { passive: true });
    var rt = 0;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(refresh, 150); }, { passive: true });
    // Framer hydrates, loads images and re-lays out after load: re-check while that settles
    var n = 0, timer = setInterval(function () { refresh(); if (++n > 20) clearInterval(timer); }, 500);
    refresh();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
