// Sandhatri Group — Full-Screen Hand-Drawn Gold Foil Vector -> Full-Color Render Preloader
(() => {
  const html = document.documentElement;
  const root = document.getElementById("amara-loader");
  if (!root || !html.classList.contains("is-loading")) return;

  const box = document.getElementById("loader-box");
  const sketchImg = document.getElementById("loader-sketch-src");
  const canvas = document.getElementById("loader-canvas");
  const ctx = canvas?.getContext("2d");
  const lvlEl = document.getElementById("loader-lvl");
  const skipBtn = document.getElementById("loader-skip");

  const RAW_PATHS = window.__AMARA_PATHS || [];
  const SRC_W = 1024;
  const SRC_H = 575;
  const Y_L1 = 420;
  const Y_L10 = 164;

  const MIN_MS = 2000;
  const MAX_MS = 3200;
  const start = performance.now();
  let pageLoaded = document.readyState === "complete";
  let exiting = false;
  let rafId = 0;
  let progress = 0;
  let targetProgress = 0.02;

  if (!pageLoaded) {
    window.addEventListener("load", () => { pageLoaded = true; }, { once: true });
  }

  /* ---------- Precompute segment lengths & staggered hand-drawing schedule ---------- */
  const paths = RAW_PATHS.map((arr, idx) => {
    const segs = [];
    let totalLen = 0;
    let sumY = 0;
    const nPts = arr.length / 2;
    for (let i = 0; i < nPts; i++) sumY += arr[i * 2 + 1];
    for (let i = 0; i < nPts - 1; i++) {
      const x1 = arr[i * 2], y1 = arr[i * 2 + 1];
      const x2 = arr[(i + 1) * 2], y2 = arr[(i + 1) * 2 + 1];
      const d = Math.hypot(x2 - x1, y2 - y1);
      totalLen += d;
      segs.push({ x1, y1, x2, y2, cumLen: totalLen });
    }
    const frac = idx / Math.max(1, RAW_PATHS.length - 1);
    const dur = totalLen > 40 ? 0.11 : 0.065;
    const t0 = frac * (0.58 - dur);
    return { arr, segs, totalLen, avgY: sumY / nPts, t0, t1: t0 + dur, committed: false };
  });

  /* ---------- Offscreen canvases: committed vector strokes + gold-tinted high-res outlines ---------- */
  const drawnCan = document.createElement("canvas");
  const drawnCtx = drawnCan.getContext("2d");
  const foilCan = document.createElement("canvas");
  const foilCtx = foilCan.getContext("2d");
  let foilReady = false;

  let w = 0, h = 0, dpr = 1;
  let ox = 0, oy = 0, drawW = 0, drawH = 0;

  const buildFoil = () => {
    if (!foilCtx || !w || !h || !sketchImg?.complete || !sketchImg.naturalWidth) return;
    foilCtx.globalCompositeOperation = "source-over";
    foilCtx.clearRect(0, 0, w, h);
    foilCtx.drawImage(sketchImg, ox, oy, drawW, drawH);
    foilCtx.globalCompositeOperation = "source-in";
    const grad = foilCtx.createLinearGradient(ox, oy, ox + drawW, oy + drawH);
    grad.addColorStop(0.00, "#b07d2b");
    grad.addColorStop(0.24, "#ecc064");
    grad.addColorStop(0.42, "#fff2c6");
    grad.addColorStop(0.60, "#c8943a");
    grad.addColorStop(0.80, "#fae5a0");
    grad.addColorStop(1.00, "#b88430");
    foilCtx.fillStyle = grad;
    foilCtx.fillRect(0, 0, w, h);
    foilReady = true;
  };

  const resetCommitted = () => {
    if (!drawnCtx) return;
    drawnCtx.clearRect(0, 0, w, h);
    for (const p of paths) p.committed = false;
  };

  const resize = () => {
    if (!canvas || !box) return;
    w = box.clientWidth || window.innerWidth;
    h = box.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, w < 700 ? 1 : 1.5); // fewer pixels to repaint every frame

    // Match CSS object-fit: cover on landscape; on portrait fit the WHOLE building to the width (never crop it)
    const scale = w > h ? Math.max(w / SRC_W, h / SRC_H) : Math.min(w / SRC_W, h / SRC_H);
    drawW = SRC_W * scale;
    drawH = SRC_H * scale;
    ox = (w - drawW) / 2;
    oy = (h - drawH) / 2;

    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    canvas.width = pw;
    canvas.height = ph;
    drawnCan.width = pw;
    drawnCan.height = ph;
    foilCan.width = pw;
    foilCan.height = ph;
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawnCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    foilCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    resetCommitted();
    foilReady = false;
    buildFoil();
  };
  resize();
  window.addEventListener("resize", resize, { passive: true });
  sketchImg?.addEventListener("load", buildFoil, { once: true });

  const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 2.2);

  const strokePath = (c, path, frac) => {
    const sx = drawW / SRC_W;
    const sy = drawH / SRC_H;
    const target = path.totalLen * frac;
    const { arr, segs } = path;

    c.beginPath();
    let tipX = ox + arr[0] * sx;
    let tipY = oy + arr[1] * sy;
    c.moveTo(tipX, tipY);

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (frac >= 1 || seg.cumLen <= target) {
        tipX = ox + seg.x2 * sx;
        tipY = oy + seg.y2 * sy;
        c.lineTo(tipX, tipY);
      } else {
        const prevLen = i === 0 ? 0 : segs[i - 1].cumLen;
        const segLen = seg.cumLen - prevLen;
        const local = segLen > 0 ? (target - prevLen) / segLen : 0;
        tipX = ox + (seg.x1 + (seg.x2 - seg.x1) * local) * sx;
        tipY = oy + (seg.y1 + (seg.y2 - seg.y1) * local) * sy;
        c.lineTo(tipX, tipY);
        break;
      }
    }
    c.stroke();
    return [tipX, tipY];
  };

  let currentFloor = 0, lastDraw = 0;

  const draw = (p, t) => {
    if (!ctx || !drawnCtx || !w || !h) return;
    ctx.clearRect(0, 0, w, h);

    const outlineAlpha = p < 0.64 ? 1 : Math.max(0, 1 - (p - 0.64) / 0.26);
    if (outlineAlpha <= 0.005) return;

    if (!foilReady) buildFoil();

    const lineW = Math.max(1.0, Math.min(1.85, (drawW / SRC_W) * 1.4));
    drawnCtx.lineCap = "round";
    drawnCtx.lineJoin = "round";
    drawnCtx.lineWidth = lineW;
    drawnCtx.strokeStyle = "#e6bc66";

    ctx.save();
    ctx.globalAlpha = outlineAlpha;

    const tips = [];
    let minAvgY = SRC_H;

    const foilFill = Math.min(1, Math.max(0, (p - 0.44) / 0.22));
    const vecAlpha = 1 - foilFill * 0.65;

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = lineW;

    for (let i = 0; i < paths.length; i++) {
      const pt = paths[i];
      if (p <= pt.t0) continue;

      if (pt.avgY < minAvgY) minAvgY = pt.avgY;

      if (p >= pt.t1) {
        if (!pt.committed) {
          strokePath(drawnCtx, pt, 1);
          pt.committed = true;
        }
      } else {
        const k = easeOut((p - pt.t0) / (pt.t1 - pt.t0));
        ctx.strokeStyle = "rgba(252, 232, 174, 0.96)";
        const tip = strokePath(ctx, pt, k);
        if (pt.totalLen > 24 && tips.length < 18) tips.push(tip);
      }
    }

    if (minAvgY <= Y_L10 + 10) currentFloor = 10;
    else if (minAvgY < Y_L1) {
      currentFloor = Math.min(10, Math.max(1, Math.round(1 + ((Y_L1 - minAvgY) / (Y_L1 - Y_L10)) * 9)));
    } else {
      currentFloor = 0;
    }

    if (vecAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = outlineAlpha * vecAlpha;
      ctx.drawImage(drawnCan, 0, 0, w, h);
      ctx.restore();
    }

    if (foilReady && foilFill > 0.01) {
      ctx.save();
      ctx.globalAlpha = outlineAlpha * foilFill;
      ctx.drawImage(foilCan, 0, 0, w, h);

      if (p < 0.72) {
        ctx.globalCompositeOperation = "source-atop";
        const glintPos = ((t * 0.0005) % 1.8) - 0.4;
        const gx0 = w * glintPos;
        const glint = ctx.createLinearGradient(gx0 - w * 0.1, 0, gx0 + w * 0.1, h * 0.6);
        glint.addColorStop(0, "rgba(255, 252, 236, 0)");
        glint.addColorStop(0.5, "rgba(255, 253, 240, 0.55)");
        glint.addColorStop(1, "rgba(255, 252, 236, 0)");
        ctx.fillStyle = glint;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }

    if (tips.length && p < 0.62) {
      ctx.globalCompositeOperation = "screen";
      for (const [tx0, ty0] of tips) {
        const g = ctx.createRadialGradient(tx0, ty0, 0, tx0, ty0, 7);
        g.addColorStop(0, "rgba(255, 252, 232, 0.92)");
        g.addColorStop(0.4, "rgba(244, 212, 138, 0.45)");
        g.addColorStop(1, "rgba(227, 190, 112, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(tx0, ty0, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  };

  /* ---------- Exit ---------- */
  const finish = () => {
    if (exiting) return;
    exiting = true;
    try { sessionStorage.setItem("amara_entered", "1"); } catch {}
    document.querySelectorAll('link[rel="stylesheet"][media="print"]').forEach((l) => (l.media = "all")); // safety net for the non blocking stylesheet

    progress = 1;
    root.style.setProperty("--p", "1");
    if (lvlEl) lvlEl.textContent = "L10";
    draw(1, performance.now());

    setTimeout(() => {
      root.classList.add("is-exiting");
      html.classList.remove("is-loading");
    }, 360);

    setTimeout(() => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      root.remove();
    }, 1250);
  };

  skipBtn?.addEventListener("click", finish);

  const tick = (now) => {
    const elapsed = now - start;
    const minFrac = Math.min(1, elapsed / MIN_MS);
    const timedOut = elapsed >= MAX_MS;

    if (pageLoaded || timedOut) {
      targetProgress = Math.max(targetProgress, 0.04 + 0.96 * (1 - Math.pow(1 - minFrac, 1.85)));
      if (minFrac >= 1 || timedOut) targetProgress = 1;
    } else {
      targetProgress = Math.min(0.84, 0.04 + 0.80 * (1 - Math.exp(-elapsed / 1500)));
    }

    progress += (targetProgress - progress) * 0.11;
    if (targetProgress === 1 && progress > 0.992) progress = 1;

    root.style.setProperty("--p", progress.toFixed(4));
    if (now - lastDraw >= (w < 700 ? 42 : 0)) { lastDraw = now; draw(progress, now); } // ~24fps on phones

    if (lvlEl) {
      lvlEl.textContent = `L${String(currentFloor).padStart(2, "0")}`;
    }

    if (progress >= 1 && (pageLoaded || timedOut) && (elapsed >= MIN_MS || timedOut)) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(tick);
  };

  rafId = requestAnimationFrame(tick);
})();
