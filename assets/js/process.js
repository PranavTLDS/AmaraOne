// "Our Process" timeline: the route is drawn as a road. The road ahead is light sand with faint centre dashes;
// the part already travelled turns to dark asphalt with gold edge lines and cream dashes, revealed evenly with
// scroll, and the car (assets/img/process-car.png, bonnet pointing down) drives along the tip.
// Zig-zag with rounded corners on tablet/desktop, straight on phone.
(() => {
  const track = document.querySelector("[data-process]");
  if (!track) return;
  const svg = track.querySelector(".pc-svg");
  const car = track.querySelector(".pc-car");
  track.querySelector(".pc-dot")?.remove();
  const steps = [...track.querySelectorAll(".pc-step")];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  const GOLD = "#b8956a";
  const C = { ahead: "#ebe4d8", aheadDash: "#ffffff", asphalt: "#2f2924", dash: "#f3e2bd" };
  const DASH = "12 12", CORNER = 45, ANCHOR = 0.62, EASE = reduce ? 1 : 0.12, CAR_RATIO = 314 / 150;

  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(el);
    return el;
  };
  const stroke = (color, parent, extra = {}) => mk("path", { fill: "none", stroke: color, "stroke-linecap": "butt", "stroke-linejoin": "round", ...extra }, parent);

  // build the SVG once
  svg.innerHTML = "";
  svg.removeAttribute("viewBox");
  const defs = mk("defs", {});
  const mask = mk("mask", { id: "pc-reveal", maskUnits: "userSpaceOnUse" }, defs);
  const reveal = stroke("#fff", mask);
  const aheadRoad = stroke(C.ahead);
  const aheadDash = stroke(C.aheadDash, svg, { "stroke-dasharray": DASH, opacity: ".9" });
  const g = mk("g", { mask: "url(#pc-reveal)" });
  const edge = stroke(GOLD, g);
  const asphalt = stroke(C.asphalt, g);
  const dash = stroke(C.dash, g, { "stroke-dasharray": DASH });
  const caps = [0, 1].map(() => [mk("circle", { fill: GOLD }), mk("circle", { fill: "#fff8ea" })]);
  const all = [reveal, aheadRoad, aheadDash, edge, asphalt, dash];

  let len = 0, y0 = 0, y1 = 1, cur = 0, target = 0, angle = 90, raf = 0, stepTops = [], carW = 30;

  const roundedPath = (pts, R) => {
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1];
      const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y);
      const r = Math.min(R, l1 / 2, l2 / 2);
      d += ` L${x - ((x - px) / l1) * r},${y - ((y - py) / l1) * r} Q${x},${y} ${x + ((nx - x) / l2) * r},${y + ((ny - y) / l2) * r}`;
    }
    const [lx, ly] = pts[pts.length - 1];
    return d + ` L${lx},${ly}`;
  };

  const layout = () => {
    const tr = track.getBoundingClientRect();
    const W = tr.width, H = tr.height;
    const phone = matchMedia("(max-width: 680px)").matches;
    const road = phone ? 22 : 34, L = road / 2 + 2, edgeW = Math.max(2, Math.round(road * 0.08));
    const rects = steps.map((s) => { const r = s.getBoundingClientRect(); return { top: r.top - tr.top, bottom: r.bottom - tr.top }; });
    stepTops = rects.map((r) => r.top);
    let pts;
    if (phone) {
      pts = [[L, rects[0].top + 8], [L, rects[rects.length - 1].bottom - 24]];
    } else {
      const X = W / 2 - 2;
      pts = [[L, rects[0].top]];
      rects.forEach((r, i) => {
        const x = i % 2 ? X : L, last = i === rects.length - 1;
        pts.push([x, last ? r.bottom - 40 : r.bottom]);
        if (!last) pts.push([(i + 1) % 2 ? X : L, r.bottom]);
      });
    }
    const d = roundedPath(pts, phone ? 0 : CORNER);
    all.forEach((p) => p.setAttribute("d", d));
    svg.setAttribute("width", W); svg.setAttribute("height", H);
    mask.setAttribute("x", -100); mask.setAttribute("y", -100); mask.setAttribute("width", W + 200); mask.setAttribute("height", H + 200);
    reveal.setAttribute("stroke-width", road + 4);
    aheadRoad.setAttribute("stroke-width", road);
    edge.setAttribute("stroke-width", road);
    asphalt.setAttribute("stroke-width", road - 2 * edgeW);
    aheadDash.setAttribute("stroke-width", Math.max(1.5, road * 0.06));
    dash.setAttribute("stroke-width", Math.max(1.5, road * 0.07));
    len = reveal.getTotalLength();
    [0, len].forEach((at, i) => {
      const p = reveal.getPointAtLength(at);
      caps[i].forEach((c, j) => { c.setAttribute("cx", p.x); c.setAttribute("cy", p.y); c.setAttribute("r", j ? Math.max(3, road * 0.16) : road / 2 + 4); });
    });
    carW = Math.min(30, road - 4);
    car.style.width = `${carW}px`; car.style.height = `${carW * CAR_RATIO}px`;
    car.style.margin = `${-(carW * CAR_RATIO) / 2}px 0 0 ${-carW / 2}px`;
    y0 = pts[0][1]; y1 = pts[pts.length - 1][1];
    measure(); cur = target; draw();
    track.classList.add("is-ready");
  };

  const measure = () => {
    const tr = track.getBoundingClientRect();
    target = Math.min(1, Math.max(0, (innerHeight * ANCHOR - tr.top - y0) / (y1 - y0))) * len;
  };

  const draw = () => {
    reveal.style.strokeDasharray = `${cur.toFixed(1)} ${len + 1}`;
    const back = Math.max(0, cur - (carW * CAR_RATIO) / 2 + 6); // car centre sits a little behind the tip
    const a = reveal.getPointAtLength(back);
    const ahead = reveal.getPointAtLength(Math.min(len, back + 3));
    const behind = reveal.getPointAtLength(Math.max(0, back - 3));
    const dx = back + 3 > len ? a.x - behind.x : ahead.x - a.x, dy = back + 3 > len ? a.y - behind.y : ahead.y - a.y;
    if (dx || dy) {
      const want = (Math.atan2(dy, dx) * 180) / Math.PI;
      const diff = ((want - angle + 540) % 360) - 180;
      angle += reduce ? diff : diff * 0.35;
    }
    car.style.transform = `translate(${a.x}px, ${a.y}px) rotate(${angle - 90}deg)`;
    car.style.opacity = cur > 1 ? "1" : "0";
    steps.forEach((s, i) => s.classList.toggle("is-on", a.y >= stepTops[i] + (i ? 30 : -40) || cur >= len - 1));
  };

  const tick = () => {
    const diff = target - cur;
    cur = Math.abs(diff) < 0.5 ? target : cur + diff * EASE;
    draw();
    raf = cur === target ? 0 : requestAnimationFrame(tick);
  };
  const onScroll = () => { measure(); if (!raf) raf = requestAnimationFrame(tick); };

  addEventListener("scroll", onScroll, { passive: true });
  new ResizeObserver(() => layout()).observe(track);
  document.fonts?.ready.then(layout);
  layout();
})();
