/* "Our Process" timeline (home page): smooth, even gold progress line with a small car driving along it.

   Framer's own timeline component fills each step in a short burst of scrolling and then pauses, so the
   line moved unevenly. This script hides Framer's gold fills and draws its own: one continuous SVG path
   that follows the beige track (straight on phone, zig-zag with rounded corners on tablet/desktop).
   Progress is a single value mapped linearly to scroll position, so every part of the line advances at
   the same speed, and it is eased slightly for a gliding feel. The car rides the tip of the line and turns
   smoothly through the corners. */
(function () {
  "use strict";
  var GOLD = "rgb(184, 149, 106)";
  var TRACK = "rgb(232, 224, 212)";
  var STROKE = 10;          // line thickness (matches Framer's track)
  var CORNER = 45;          // centre-line radius of Framer's rounded corners (100px circle, 10px border)
  var ANCHOR = 0.6;         // the tip follows this point of the viewport height
  var EASE = 0.14;          // per-frame easing towards the target progress (1 = no easing)
  var CAR_W = 30, CAR_H = 65;
  var SVGNS = "http://www.w3.org/2000/svg";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // top-down car photo (assets/img/process-car.png, 120x260, bonnet pointing down = direction of travel)
  var CAR_HTML = '<img src="/assets/img/process-car.png?v=2" width="' + CAR_W + '" height="' + CAR_H +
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

  // Hide Framer's own (uneven) gold fills and gold corner pieces; keep the round start/end dots.
  function hideFramerGold(root) {
    var els = root.querySelectorAll("div");
    for (var i = 0; i < els.length; i++) {
      var e = els[i];
      if (e.hasAttribute("data-amara-hide") || e.closest(".amara-process-car")) continue;
      var st = e.style;
      if (st.backgroundColor === GOLD && st.borderRadius === "50%" && e.offsetWidth >= 24) continue; // dots
      var cs = getComputedStyle(e);
      if (cs.backgroundColor === GOLD || (cs.borderTopStyle !== "none" && (cs.borderTopColor === GOLD || cs.borderRightColor === GOLD || cs.borderBottomColor === GOLD || cs.borderLeftColor === GOLD)))
        e.setAttribute("data-amara-hide", "");
    }
  }

  function build(t) {
    var pts = trackPoints(t.root);
    if (!pts || pts.length < 2) return false;
    hideFramerGold(t.root);
    t.path.setAttribute("d", pathData(pts));
    t.len = t.path.getTotalLength();
    t.path.style.strokeDasharray = t.len + " " + (t.len + 1);
    var rr = t.root.getBoundingClientRect();
    t.svg.setAttribute("width", Math.ceil(rr.width));
    t.svg.setAttribute("height", Math.ceil(rr.height));
    // on narrow phones the line sits close to the screen edge: shrink the car just enough to stay on screen
    var lineX = rr.left + Math.min.apply(null, pts.map(function (q) { return q[0]; }));
    t.scale = Math.max(0.6, Math.min(1, (lineX - 2) * 2 / CAR_W));
    t.top = pts[0][1];
    t.bottom = pts[pts.length - 1][1];
    return true;
  }

  function create(root) {
    if (getComputedStyle(root).position === "static") root.style.position = "relative";
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "amara-process-line");
    svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(SVGNS, "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", GOLD);
    path.setAttribute("stroke-width", STROKE);
    svg.appendChild(path);
    var car = document.createElement("div");
    car.className = "amara-process-car";
    car.innerHTML = CAR_HTML;
    car.style.opacity = "0";
    // before the dots so the round start/end dots stay on top of the line
    root.insertBefore(svg, root.firstChild);
    root.appendChild(car);
    var t = { root: root, svg: svg, path: path, car: car, len: 0, shown: -1, heading: null, ro: null };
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
    t.path.style.strokeDashoffset = 0;
    t.path.style.strokeDasharray = L.toFixed(2) + " " + (t.len + 1);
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
