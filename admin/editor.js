/* In-page visual editor — injected by the Worker only for signed-in admins (?__edit=1). */
(() => {
  if (window.__cep) return; window.__cep = true;
  const path = location.pathname;
  const css = document.createElement("style");
  css.textContent = `
  [data-cep]{cursor:pointer!important}
  .cep-hover{outline:2px dashed #c2a06b!important;outline-offset:3px!important}
  .cep-sel{outline:2px solid #c2a06b!important;outline-offset:3px!important;background-image:linear-gradient(rgba(194,160,107,.12),rgba(194,160,107,.12))!important}
  #cep-bar{position:fixed;z-index:2147483646;top:12px;left:50%;transform:translateX(-50%);background:#14110d;color:#e3c896;font:500 13px/1 Poppins,system-ui,sans-serif;padding:10px 18px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,.4);pointer-events:none;white-space:nowrap}
  #cep-pop{position:fixed;z-index:2147483647;right:14px;bottom:14px;width:min(360px,calc(100vw - 28px));max-height:80vh;overflow:auto;background:#f7f2ea;color:#2b241b;border-radius:16px;box-shadow:0 30px 60px -20px rgba(0,0,0,.55);padding:18px;font:400 13.5px/1.5 Poppins,system-ui,sans-serif}
  #cep-pop h4{margin:0 0 10px;font:400 20px "DM Serif Display",Georgia,serif}
  #cep-pop label{display:block;margin:10px 0 4px;font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:rgba(43,36,27,.6)}
  #cep-pop textarea,#cep-pop input[type=text]{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid rgba(43,36,27,.2);border-radius:9px;font:inherit;background:#fff}
  #cep-pop textarea{min-height:110px;resize:vertical}
  #cep-pop .r{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
  #cep-pop button{border:0;border-radius:999px;padding:8px 16px;font:500 12.5px Poppins,sans-serif;cursor:pointer;background:#14110d;color:#e3c896}
  #cep-pop button.g{background:#c2a06b;color:#14110d}#cep-pop button.o{background:transparent;color:#2b241b;box-shadow:inset 0 0 0 1px rgba(43,36,27,.25)}#cep-pop button.d{background:transparent;color:#b3382c;box-shadow:inset 0 0 0 1px rgba(179,56,44,.4)}
  #cep-pop .m{font-size:12px;color:rgba(43,36,27,.6)}`;
  document.head.append(css);
  const bar = document.createElement("div"); bar.id = "cep-bar"; bar.textContent = "Editing mode — click any text or image · Ctrl/⌘+click follows links"; document.body.append(bar);
  let pop = null, sel = null, srcDoc = null;
  const api = async (p, method, body) => {
    const r = await fetch("/admin-api/" + p, { method, headers: { "content-type": "application/json", "x-requested-with": "fetch" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Failed"); return j;
  };
  const getSrc = async () => srcDoc || (srcDoc = new DOMParser().parseFromString(await (await fetch(path + "?__src=1", { credentials: "same-origin" })).text(), "text/html"));
  const inUi = (t) => t.closest && t.closest("#cep-pop,#cep-bar");
  const pick = (t) => (t.closest ? t.closest("[data-cep]") : null);
  let hov = null;
  addEventListener("mouseover", (e) => { if (inUi(e.target)) return; const el = pick(e.target); if (hov) hov.classList.remove("cep-hover"); hov = el; if (el && el !== sel) el.classList.add("cep-hover"); }, true);
  const kill = (e) => { if (inUi(e.target) || e.ctrlKey || e.metaKey) return; e.preventDefault(); e.stopImmediatePropagation(); };
  ["mousedown", "mouseup", "pointerdown", "pointerup", "touchstart", "touchend", "submit", "dblclick"].forEach((t) => addEventListener(t, kill, true));
  addEventListener("click", async (e) => {
    if (inUi(e.target) || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const el = pick(e.target); if (el) open(el);
  }, true);
  const close = () => { pop?.remove(); pop = null; sel?.classList.remove("cep-sel"); sel = null; };
  const saved = () => parent !== window && parent.postMessage({ type: "cep-saved" }, location.origin);
  const compress = async (file) => {
    if (file.type === "image/gif") return { blob: file, mime: file.type };
    const bmp = await createImageBitmap(file); let w = Math.min(bmp.width, 1800), q = 0.86, blob;
    for (let i = 0; i < 8; i++) { const c = document.createElement("canvas"); c.width = w; c.height = Math.round(bmp.height * w / bmp.width); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); blob = await new Promise((r) => c.toBlob(r, "image/webp", q)); if (blob.size <= 1.15e6) break; q -= .08; w = Math.round(w * .88); }
    return { blob, mime: "image/webp" };
  };
  async function open(el) {
    close(); sel = el; el.classList.remove("cep-hover"); el.classList.add("cep-sel");
    const id = el.dataset.cep, tag = el.tagName.toLowerCase();
    const sdoc = await getSrc(); const s = sdoc.querySelector('[data-cep="' + id.replace(/"/g, '\\"') + '"]') || el;
    const isImg = tag === "img", isLink = tag === "a", hasKids = !isImg && s.children.length > 0;
    pop = document.createElement("div"); pop.id = "cep-pop";
    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    pop.innerHTML = `<h4>Edit &lt;${tag}&gt;</h4>` + (isImg
      ? `<label>Image URL</label><input type="text" id="c-src" value="${esc(s.getAttribute("data-lazy-src") || s.getAttribute("src"))}"><div class="r"><button class="o" id="c-up" type="button">Upload new image</button><input type="file" accept="image/*" hidden id="c-file"></div><label>Alt text</label><input type="text" id="c-alt" value="${esc(s.getAttribute("alt"))}">`
      : `<label>${hasKids ? "Content (HTML)" : "Text"}</label><textarea id="c-val">${esc(hasKids ? s.innerHTML.replace(/ data-cep="[^"]*"/g, "").trim() : s.textContent)}</textarea>`)
      + (isLink ? `<label>Link (href)</label><input type="text" id="c-href" value="${esc(s.getAttribute("href"))}">` : "")
      + `<div class="r"><button class="g" id="c-save">Save</button><button class="o" id="c-cancel">Close</button><button class="d" id="c-hide" title="Hide this element">Hide</button><button class="d" id="c-rev" title="Restore the original">Revert</button></div><p class="m" id="c-msg" style="margin:10px 0 0">Changes go live immediately. Applies to this page only.</p>`;
    document.body.append(pop);
    const msg = (t, bad) => { const m = pop.querySelector("#c-msg"); m.textContent = t; m.style.color = bad ? "#b3382c" : ""; };
    const post = (body) => api("content", "POST", { path, selector: id, label: (el.textContent || tag).trim().slice(0, 60), ...body });
    pop.querySelector("#c-cancel").onclick = close;
    pop.querySelector("#c-save").onclick = async () => {
      try {
        if (isImg) {
          const src = pop.querySelector("#c-src").value.trim(), alt = pop.querySelector("#c-alt").value.trim();
          await post({ kind: "attr", attr: "src", value: src }); await post({ kind: "attr", attr: "srcset", value: "" }); await post({ kind: "attr", attr: "alt", value: alt });
          el.removeAttribute("data-lazy-src"); el.removeAttribute("data-lazy-srcset"); el.src = src; el.removeAttribute("srcset"); el.alt = alt;
        } else {
          const v = pop.querySelector("#c-val").value;
          await post({ kind: hasKids ? "html" : "text", value: v });
          if (hasKids) el.innerHTML = v; else el.textContent = v;
        }
        if (isLink) { const h = pop.querySelector("#c-href").value.trim(); await post({ kind: "attr", attr: "href", value: h }); el.setAttribute("href", h); }
        msg("Saved ✓ — live on the website"); saved();
      } catch (err) { msg(err.message, true); }
    };
    pop.querySelector("#c-hide").onclick = async () => { try { await post({ kind: "remove", value: "" }); el.hidden = true; el.style.display = "none"; msg("Hidden ✓"); saved(); setTimeout(close, 500); } catch (err) { msg(err.message, true); } };
    pop.querySelector("#c-rev").onclick = async () => { try { const rows = await api("content?path=" + encodeURIComponent(path)); for (const r of rows.filter((x) => x.selector === id)) await api("content/" + r.id, "DELETE"); msg("Reverted — reloading…"); saved(); setTimeout(() => location.reload(), 500); } catch (err) { msg(err.message, true); } };
    if (isImg) {
      const f = pop.querySelector("#c-file"); pop.querySelector("#c-up").onclick = () => f.click();
      f.onchange = async () => {
        const file = f.files[0]; if (!file) return; msg("Uploading…");
        try { const { blob, mime } = await compress(file); const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
          const r = await api("media", "POST", { name: file.name, mime, data, alt: pop.querySelector("#c-alt").value }); pop.querySelector("#c-src").value = r.url; msg("Uploaded — press Save to apply"); } catch (err) { msg(err.message, true); }
      };
    }
  }
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
})();
