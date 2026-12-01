/* AMARA ONE admin — vanilla JS single page app */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const view = $("#view"), titleEl = $("#title"), actionsEl = $("#actions");
const ICON = {
  dash: '<path d="M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-4H4z"/>', pages: '<path d="M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>',
  blog: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>', redir: '<path d="M4 8h12l-3-3M20 16H8l3 3"/>', nf: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  map: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>', set: '<circle cx="12" cy="12" r="3"/><path d="M19 12l2-1-2-4-2 1-2-1V5h-4v2l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z"/>',
  img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>', aud: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', log: '<path d="M4 6h16M4 12h16M4 18h10"/>',
};
const ROUTES = [
  ["dashboard", "Dashboard", "dash"], ["pages", "Pages & SEO", "pages"], ["content", "Edit Website", "edit"], ["blog", "Blog", "blog"],
  ["redirects", "Redirects", "redir"], ["404", "404 Monitor", "nf"], ["sitemap", "Sitemap & Robots", "map"], ["audit", "SEO Audit", "aud"],
  ["media", "Media Library", "img"], ["settings", "Settings", "set"], ["activity", "Activity Log", "log"],
];
$("#nav").innerHTML = ROUTES.map(([k, t, i]) => `<a class="nav" href="#/${k}" data-k="${k}"><svg viewBox="0 0 24 24">${ICON[i]}</svg>${t}</a>`).join("");

/* ---------- helpers ---------- */
let toastT;
function toast(msg, err) { const t = $("#toast"); t.textContent = msg; t.className = "toast on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast"), err ? 4800 : 2400); }
async function api(path, method = "GET", body) {
  const r = await fetch("/admin-api/" + path, { method, headers: { "content-type": "application/json", "x-requested-with": "fetch" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (r.status === 401) { location.href = "/admin/login/"; throw new Error("Signed out"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Request failed");
  return j;
}
const act = async (fn, ok) => { try { const r = await fn(); if (ok) toast(ok); return r === undefined ? true : r; } catch (e) { toast(e.message, true); return null; } };
const ago = (ts) => { const d = Math.floor(Date.now() / 1000 - ts); if (d < 60) return "just now"; if (d < 3600) return Math.floor(d / 60) + " min ago"; if (d < 86400) return Math.floor(d / 3600) + " h ago"; return new Date(ts * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); };
const loading = () => (view.innerHTML = '<div class="empty"><span class="spin"></span></div>');
function modal({ title, body, actions = [], wide, onMount }) {
  return new Promise((res) => {
    const m = document.createElement("div"); m.className = "modal" + (wide ? " wide" : "");
    m.innerHTML = `<div role="dialog" aria-modal="true"><h2>${esc(title)}</h2><div class="mb">${body}</div><div class="acts"></div></div>`;
    const close = (v) => { m.remove(); document.removeEventListener("keydown", k); res(v); };
    const k = (e) => { if (e.key === "Escape") close(null); };
    document.addEventListener("keydown", k);
    actions.forEach((a) => { const b = document.createElement("button"); b.className = "btn " + (a.cls || ""); b.textContent = a.label; b.onclick = async () => { const v = a.fn ? await a.fn(m) : a.value; if (v !== false) close(v); }; $(".acts", m).append(b); });
    m.addEventListener("mousedown", (e) => { if (e.target === m) close(null); });
    $("#modals").append(m); onMount?.(m, close); $("input[type=text],textarea", m)?.focus();
  });
}
const confirmBox = (title, msg, label = "Delete") => modal({ title, body: `<p>${msg}</p>`, actions: [{ label: "Cancel", cls: "ghost", value: false }, { label, cls: "danger", value: true }] });
const promptBox = (title, fields, label = "Save") => modal({
  title, body: fields.map((f, i) => `<label class="f"><span>${esc(f.label)}</span><input type="text" data-i="${i}" value="${esc(f.value || "")}" placeholder="${esc(f.ph || "")}"></label>`).join(""),
  actions: [{ label: "Cancel", cls: "ghost", value: null }, { label, cls: "gold", fn: (m) => $$("input", m).map((i) => i.value.trim()) }],
});
function setHead(t, btns = "") { titleEl.textContent = t; actionsEl.innerHTML = btns; document.title = t + " — AMARA ONE Admin"; }
const slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const field = (id, label, val = "", { min = 0, max = 0, ta = false, ph = "", type = "text", hint = "" } = {}) =>
  `<label class="f"><span>${esc(label)}${max ? `<em data-cnt="${id}">0 / ${max}</em>` : ""}</span>${ta ? `<textarea id="${id}" rows="3" placeholder="${esc(ph)}">${esc(val)}</textarea>` : `<input type="${type}" id="${id}" value="${esc(val)}" placeholder="${esc(ph)}">`}${max ? `<div class="meter"><i data-bar="${id}"></i></div>` : ""}${hint ? `<small class="hint">${hint}</small>` : ""}</label>`;
function wireMeters(root, defs) {
  for (const [id, min, max] of defs) {
    const el = $("#" + id, root); if (!el) continue;
    const upd = () => { const n = el.value.length; $(`[data-cnt="${id}"]`, root).textContent = `${n} / ${max}`; const b = $(`[data-bar="${id}"]`, root); b.style.width = Math.min(100, (n / max) * 100) + "%"; b.className = n === 0 ? "" : n < min ? "warn" : n > max ? "err" : ""; };
    el.addEventListener("input", upd); upd();
  }
}
const val = (id, root = document) => ($("#" + id, root)?.value ?? "").trim();

/* ---------- media: compress + upload + picker ---------- */
async function compress(file) {
  if (file.type === "image/gif" || file.type === "image/avif") { if (file.size > 1.2e6) throw new Error("GIF/AVIF must be under 1.2 MB"); return { blob: file, mime: file.type }; }
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  const bmp = await createImageBitmap(file);
  let w = Math.min(bmp.width, 1800), q = 0.86, blob;
  for (let i = 0; i < 8; i++) {
    const c = document.createElement("canvas"); c.width = w; c.height = Math.round((bmp.height * w) / bmp.width);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, "image/webp", q));
    if (blob.size <= 1.15e6) break;
    q -= 0.08; w = Math.round(w * 0.88);
  }
  if (blob.size > 1.2e6) throw new Error("Image is still too large after compression");
  return { blob, mime: "image/webp" };
}
async function uploadFile(file, alt = "") {
  const { blob, mime } = await compress(file);
  const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
  return api("media", "POST", { name: file.name, mime, data, alt });
}
async function pickMedia() {
  const items = await api("media");
  const body = `<div class="drop" id="pdrop">Drop an image here or click to upload<input type="file" accept="image/*" hidden id="pfile"></div><div class="media-grid" style="margin-top:16px">${items.map((m) => `<div class="mi" data-u="/media/${m.id}/${esc(m.name)}" data-a="${esc(m.alt || "")}"><img loading="lazy" src="/media/${m.id}/${esc(m.name)}" alt=""><small>${esc(m.name)}</small></div>`).join("") || '<p class="hint">No images yet — upload your first one above.</p>'}</div>`;
  return modal({ title: "Choose an image", body, wide: true, actions: [{ label: "Cancel", cls: "ghost", value: null }],
    onMount: (m, close) => {
      const up = async (f) => { if (!f) return; const r = await act(() => uploadFile(f), "Uploaded"); if (r && r.url) close({ url: r.url, alt: "" }); };
      $("#pdrop", m).onclick = () => $("#pfile", m).click(); $("#pfile", m).onchange = (e) => up(e.target.files[0]);
      $("#pdrop", m).ondragover = (e) => { e.preventDefault(); $("#pdrop", m).classList.add("over"); };
      $("#pdrop", m).ondrop = (e) => { e.preventDefault(); up(e.dataTransfer.files[0]); };
      $$(".mi", m).forEach((el) => (el.onclick = () => close({ url: el.dataset.u, alt: el.dataset.a })));
    } });
}
window.pickMedia = pickMedia;

/* ---------- router ---------- */
const views = {};
let guard = null;
const setGuard = (fn) => (guard = fn);
async function route() {
  const hash = location.hash.replace(/^#\/?/, "") || "dashboard";
  const [k, ...rest] = hash.split("/");
  $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.k === k));
  $("#side").classList.remove("open");
  loading();
  try { await (views[k] || views.dashboard)(rest); } catch (e) { view.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="hint">${esc(e.message)}</p></div>`; }
  window.scrollTo(0, 0);
}
let lastHash = location.hash;
addEventListener("hashchange", (e) => {
  if (guard && !confirm("You have unsaved changes. Leave this page?")) { history.replaceState(null, "", e.oldURL); return; }
  guard = null; lastHash = location.hash; route();
});
addEventListener("beforeunload", (e) => { if (guard) { e.preventDefault(); e.returnValue = ""; } });
$("#menu").onclick = () => $("#side").classList.toggle("open");
$("#logout").onclick = async (e) => { e.preventDefault(); await api("logout", "POST", {}); location.href = "/admin/login/"; };
const scoreCls = (s) => (s >= 85 ? "" : s >= 60 ? "warn" : "err");

/* ================= DASHBOARD ================= */
views.dashboard = async () => {
  setHead("Dashboard", '<a class="btn ghost sm" href="/" target="_blank" rel="noopener">View site ↗</a>');
  const s = await api("stats");
  const stat = (n, l, href, sub = "") => `<a class="stat" href="${href}"><b>${n}</b><span>${l}</span>${sub ? `<small>${sub}</small>` : ""}</a>`;
  view.innerHTML = `<div class="grid g4">
    ${stat(s.pages, "Pages", "#/pages", "SEO controlled")}${stat(s.posts, "Published posts", "#/blog", s.drafts + " draft" + (s.drafts === 1 ? "" : "s"))}
    ${stat(s.redirects, "Active redirects", "#/redirects", s.redirectHits + " total hits")}${stat(s.notfound, "Broken URLs seen", "#/404", s.notfoundHits + " visits hit a 404")}
  </div>
  <div class="split" style="margin-top:18px"><div>
    <div class="card"><h2>Quick actions</h2><p class="sub">Everything you need most often.</p><div class="row">
      <a class="btn gold" href="#/blog/new">Write a blog post</a><a class="btn" href="#/content">Edit website text</a><a class="btn" href="#/redirects">Add a redirect</a><a class="btn ghost" href="#/audit">Run SEO audit</a><a class="btn ghost" href="#/settings">Site settings</a></div></div>
    <div class="card"><h2>SEO health</h2><p class="sub">Scored from titles, descriptions, headings and images.</p><div id="health"><span class="spin"></span></div></div>
    <div class="card"><h2>Most visited broken URLs</h2><p class="sub">Create a redirect so visitors (and Google) land on a real page.</p>
      ${s.topNf.length ? `<table>${s.topNf.map((n) => `<tr><td class="mono trunc">${esc(n.path)}</td><td>${n.hits}×</td><td style="text-align:right"><a class="btn sm ghost" href="#/404">Fix</a></td></tr>`).join("")}</table>` : '<p class="hint">No broken links recorded yet. 🎉</p>'}</div>
  </div><div>
    <div class="card"><h2>Recent activity</h2><p class="sub">Latest changes made in this panel.</p>${s.recent.length ? s.recent.map((a) => `<div class="issue"><i></i><div><b>${esc(a.action)}</b> <span class="hint">${esc(a.detail)} · ${ago(a.ts)}</span></div></div>`).join("") : '<p class="hint">Nothing yet.</p>'}<p style="margin:14px 0 0"><a href="#/activity" class="hint">View full log →</a></p></div>
    <div class="card"><h2>Your setup</h2><p class="sub">${s.edits} text/image edit${s.edits === 1 ? "" : "s"} live · ${s.media} media file${s.media === 1 ? "" : "s"}</p><div class="row"><a class="chip gold" href="#/settings">Add Search Console verification</a><a class="chip gold" href="#/sitemap">Submit sitemap</a></div></div>
  </div></div>`;
  api("audit").then((rows) => {
    const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length) : 0;
    const errs = rows.reduce((a, r) => a + r.issues.filter((i) => i.level !== "info").length, 0);
    const el = $("#health"); if (!el) return;
    el.innerHTML = `<div class="row"><div class="score ${scoreCls(avg)}">${avg}</div><div class="grow"><b>${avg >= 85 ? "Looking healthy" : avg >= 60 ? "Room to improve" : "Needs attention"}</b><div class="hint">${errs} open issue${errs === 1 ? "" : "s"} across ${rows.length} pages &amp; posts</div></div><a class="btn sm ghost" href="#/audit">Details</a></div>`;
  }).catch(() => {});
};

/* ================= PAGES & SEO ================= */
views.pages = async ([sel]) => {
  setHead("Pages & SEO");
  const [pages, settings] = await Promise.all([api("pages"), api("settings")]);
  const base = settings.site_url || location.origin;
  const cur = pages.find((p) => p.path === decodeURIComponent(sel || "")) || null;
  view.innerHTML = `<div class="split"><div class="card"><h2>Pages</h2><p class="sub">Pick a page to control how it appears in Google and when shared.</p>
    <div class="tw"><table>${pages.map((p) => { const s = p.seo || {}; return `<tr class="hov" style="cursor:pointer" data-p="${esc(p.path)}"><td><b>${esc(s.title || p.title)}</b><div class="hint mono">${esc(p.path)}</div></td><td>${s.title || s.description ? '<span class="chip gold">Custom SEO</span>' : '<span class="chip">Default</span>'}${(s.robots || "").includes("noindex") ? ' <span class="chip err">noindex</span>' : ""}</td></tr>`; }).join("")}</table></div>
    <p class="hint" style="margin-top:14px">Blog posts have their own SEO fields in the post editor.</p></div>
    <div id="pe">${cur ? "" : '<div class="card empty">Select a page to edit its SEO.</div>'}</div></div>`;
  $$("[data-p]").forEach((tr) => (tr.onclick = () => (location.hash = "#/pages/" + encodeURIComponent(tr.dataset.p))));
  if (!cur) return;
  const s = cur.seo || {};
  const pe = $("#pe");
  pe.innerHTML = `<div class="card"><div class="row sb"><h2>${esc(cur.path === "/" ? "Home" : cur.path)}</h2><a class="btn ghost sm" href="${esc(cur.path)}" target="_blank" rel="noopener">Open ↗</a></div><p class="sub">Leave a field empty to keep the built-in default shown as placeholder.</p>
    ${field("t", "SEO title", s.title, { min: 30, max: 60, ph: cur.title })}${field("d", "Meta description", s.description, { min: 110, max: 160, ta: true, ph: cur.description })}
    <div class="grid g2"><label class="f"><span>Indexing</span><select id="r"><option value="">Index, follow (default)</option><option value="noindex,follow">noindex, follow</option><option value="noindex,nofollow">noindex, nofollow</option></select></label>${field("c", "Canonical URL", s.canonical, { ph: base + (cur.path === "/" ? "/" : cur.path) })}</div>
    ${field("k", "Focus keywords (comma separated)", s.keywords, { ph: "luxury apartments Mangalagiri, Amaravati high-rise" })}
    <h2 style="margin-top:10px">Social sharing</h2><p class="sub">Used by WhatsApp, Facebook, LinkedIn and X.</p>
    ${field("ot", "Social title", s.og_title, { ph: "Defaults to SEO title" })}${field("od", "Social description", s.og_description, { ta: true, ph: "Defaults to meta description" })}
    <label class="f"><span>Social image</span><div class="row"><input type="text" id="oi" class="grow" value="${esc(s.og_image || "")}" placeholder="/assets/img/… or choose from library"><button class="btn ghost sm" id="pick" type="button">Choose</button></div></label>
    <h2>Structured data (JSON-LD)</h2><p class="sub">Optional extra schema for this page, e.g. FAQPage or Product. Must be valid JSON.</p>
    <textarea id="sj" class="mono" rows="5" placeholder='{"@context":"https://schema.org","@type":"FAQPage", …}'>${esc(s.schema_json || "")}</textarea>
    <div class="row" style="margin-top:18px"><button class="btn gold" id="save">Save SEO</button><button class="btn danger" id="reset">Reset to defaults</button></div></div>
    <div class="card"><h2>Search preview</h2><p class="sub">How this page may appear in Google.</p><div id="serp" class="serp"></div><div id="serpm" class="serp m" style="margin-top:12px"></div>
    <h2 style="margin-top:22px">Share preview</h2><p class="sub"></p><div id="soc" class="social"></div></div>`;
  $("#r").value = s.robots || "";
  wireMeters(pe, [["t", 30, 60], ["d", 110, 160]]);
  const preview = () => {
    const t = val("t") || cur.title, d = val("d") || cur.description, url = (val("c") || base + cur.path);
    const crumb = esc(url.replace(/^https?:\/\//, "").replace(/\/$/, "").replace(/\//g, " › "));
    const html = `<div class="u"><i>A1</i><div>${esc(base.replace(/^https?:\/\//, ""))}<div style="color:#5f6368;font-size:12px">${crumb}</div></div></div><div class="t">${esc(t.slice(0, 70))}</div><div class="d">${esc(d.slice(0, 165))}</div>`;
    $("#serp").innerHTML = html; $("#serpm").innerHTML = html;
    const img = val("oi") || settings.default_og_image;
    $("#soc").innerHTML = `<div class="im" style="${img ? `background-image:url('${esc(img)}')` : ""}">${img ? "" : "No image"}</div><div class="tx"><small>${esc(base.replace(/^https?:\/\//, ""))}</small><b>${esc(val("ot") || t)}</b><span>${esc((val("od") || d).slice(0, 110))}</span></div>`;
  };
  $$("input,textarea,select", pe).forEach((i) => i.addEventListener("input", preview)); preview();
  $("#pick").onclick = async () => { const m = await pickMedia(); if (m) { $("#oi").value = m.url; preview(); } };
  $("#save").onclick = () => act(() => api("seo", "PUT", { path: cur.path, title: val("t"), description: val("d"), robots: $("#r").value, canonical: val("c"), keywords: val("k"), og_title: val("ot"), og_description: val("od"), og_image: val("oi"), schema_json: $("#sj").value.trim() }), "SEO saved — live now");
  $("#reset").onclick = async () => { if (await confirmBox("Reset SEO?", "This page will go back to its built-in title and description.", "Reset")) { await act(() => api("seo?path=" + encodeURIComponent(cur.path), "DELETE"), "Reset"); route(); } };
};

/* ================= EDIT WEBSITE (visual) ================= */
views.content = async ([sel]) => {
  setHead("Edit Website");
  const pages = await api("pages");
  const cur = decodeURIComponent(sel || "") || "/";
  view.innerHTML = `<div class="card"><div class="row"><label class="f grow" style="margin:0"><span>Page</span><select id="pg">${pages.map((p) => `<option value="${esc(p.path)}" ${p.path === cur ? "selected" : ""}>${esc(p.path === "/" ? "Home" : p.path)} — ${esc(p.title.split(" — ")[0])}</option>`).join("")}</select></label>
    <a class="btn ghost" id="newtab" target="_blank" rel="noopener" href="${esc(cur)}?__edit=1">Open full screen ↗</a></div>
    <p class="hint" style="margin:12px 0">Click any text or image on the page below to change it. <b>Ctrl/⌘ + click</b> a link to follow it. Changes go live instantly.</p></div>
  <div class="split s320"><iframe class="frame" id="fr" src="${esc(cur)}?__edit=1" title="Page editor"></iframe>
  <div class="card" style="margin:0"><h2>Edits on this page</h2><p class="sub">Revert any change to restore the original.</p><div id="list"><span class="spin"></span></div><div style="margin-top:14px"><button class="btn danger sm" id="revall">Revert everything on this page</button></div></div></div>`;
  $("#pg").onchange = (e) => (location.hash = "#/content/" + encodeURIComponent(e.target.value));
  const load = async () => {
    const rows = await api("content?path=" + encodeURIComponent(cur));
    $("#list").innerHTML = rows.length ? rows.map((r) => `<div class="issue"><i></i><div class="grow"><b>${esc(r.kind === "attr" ? r.attr : r.kind)}</b> <span class="hint">${esc(r.label || "")} · ${ago(r.updated_at)}</span><div class="hint trunc" style="max-width:230px">${esc(String(r.value || "").replace(/<[^>]+>/g, " ").slice(0, 80))}</div></div><button class="btn danger sm" data-del="${r.id}">Revert</button></div>`).join("") : '<p class="hint">No edits yet — click something on the page.</p>';
    $$("[data-del]").forEach((b) => (b.onclick = async () => { await act(() => api("content/" + b.dataset.del, "DELETE"), "Reverted"); $("#fr").src = $("#fr").src; load(); }));
  };
  load();
  const onMsg = (e) => { if (e.origin === location.origin && e.data?.type === "cep-saved") load(); };
  addEventListener("message", onMsg);
  const off = () => { removeEventListener("message", onMsg); removeEventListener("hashchange", off); }; addEventListener("hashchange", off);
  $("#revall").onclick = async () => { if (await confirmBox("Revert all edits?", "Every text and image change on this page will be undone.", "Revert all")) { await act(() => api("content?path=" + encodeURIComponent(cur), "DELETE"), "Page restored"); $("#fr").src = $("#fr").src; load(); } };
};
