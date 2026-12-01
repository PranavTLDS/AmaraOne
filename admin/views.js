/* AMARA ONE admin — views part 2 (blog, redirects, 404, sitemap, audit, media, settings, activity) */

/* ================= BLOG ================= */
const dtLocal = (ts) => { const d = new Date((ts || Date.now() / 1000) * 1000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const statusChip = (p) => (p.status !== "published" ? '<span class="chip">Draft</span>' : p.published_at > Date.now() / 1000 ? '<span class="chip warn">Scheduled</span>' : '<span class="chip ok">Published</span>');

views.blog = async ([id]) => {
  if (id) return blogEditor(id);
  setHead("Blog", '<a class="btn gold" href="#/blog/new">+ New post</a>');
  const posts = await api("posts");
  view.innerHTML = `<div class="card">${posts.length ? `<div class="tw"><table><tr><th>Title</th><th>Status</th><th>Date</th><th></th></tr>${posts.map((p) => `<tr class="hov"><td><a href="#/blog/${p.id}"><b>${esc(p.title)}</b></a><div class="hint mono">/blog/${esc(p.slug)}/</div></td><td>${statusChip(p)}</td><td class="hint">${p.published_at ? ago(p.published_at) : ago(p.updated_at)}</td><td style="text-align:right;white-space:nowrap"><a class="btn ghost sm" href="#/blog/${p.id}">Edit</a> <a class="btn ghost sm" href="/blog/${esc(p.slug)}/" target="_blank" rel="noopener">View</a> <button class="btn danger sm" data-del="${p.id}" data-t="${esc(p.title)}">Delete</button></td></tr>`).join("")}</table></div>` : '<div class="empty"><p>No posts yet.</p><a class="btn gold" href="#/blog/new">Write your first post</a></div>'}</div>
  <p class="hint" style="margin-top:14px">Published posts appear at <a href="/blog/" target="_blank">/blog/</a>, in the sitemap and in the RSS feed (<a href="/rss.xml" target="_blank">/rss.xml</a>) automatically.</p>`;
  $$("[data-del]").forEach((b) => (b.onclick = async () => { if (await confirmBox("Delete post?", `“${esc(b.dataset.t)}” will be removed permanently.`)) { await act(() => api("posts/" + b.dataset.del, "DELETE"), "Deleted"); route(); } }));
};

const CLEAN_TAGS = new Set(["P", "H2", "H3", "H4", "UL", "OL", "LI", "A", "STRONG", "B", "EM", "I", "BLOCKQUOTE", "IMG", "BR", "HR", "FIGURE", "FIGCAPTION", "U", "CODE", "PRE", "IFRAME"]);
function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walk = (n) => [...n.childNodes].forEach((c) => {
    if (c.nodeType === 1) {
      walk(c);
      if (!CLEAN_TAGS.has(c.tagName)) { if (["SCRIPT", "STYLE", "META", "LINK"].includes(c.tagName)) c.remove(); else c.replaceWith(...c.childNodes); }
      else { [...c.attributes].forEach((a) => { if (!["href", "src", "alt", "target", "rel", "title", "allowfullscreen"].includes(a.name)) c.removeAttribute(a.name); }); if (c.tagName === "A") { c.target = "_blank"; c.rel = "noopener"; } }
    } else if (c.nodeType === 8) c.remove();
  });
  walk(doc.body);
  return doc.body.innerHTML;
}

async function blogEditor(id) {
  const isNew = id === "new";
  const p = isNew ? { title: "", slug: "", excerpt: "", body: "", cover: "", cover_alt: "", author: "", tags: "", status: "draft", seo_title: "", seo_description: "", canonical: "", noindex: 0 } : await api("posts/" + id);
  const s = await api("settings");
  setHead(isNew ? "New post" : "Edit post", `${!isNew ? `<a class="btn ghost sm" href="/blog/${esc(p.slug)}/" target="_blank" rel="noopener">View ↗</a>` : ""}`);
  let dirty = false, htmlMode = false, slugTouched = !isNew;
  view.innerHTML = `<div class="split s340">
  <div><div class="card"><label class="f"><span>Title</span><input type="text" id="title" value="${esc(p.title)}" placeholder="Post title" style="font:400 26px 'DM Serif Display',serif"></label>
    <div class="tb" id="tb"><button data-c="formatBlock:h2" title="Heading">H2</button><button data-c="formatBlock:h3" title="Subheading">H3</button><button data-c="formatBlock:p" title="Paragraph">¶</button><span class="sep"></span><button data-c="bold"><b>B</b></button><button data-c="italic"><i>I</i></button><button data-c="underline"><u>U</u></button><span class="sep"></span><button data-c="insertUnorderedList">• List</button><button data-c="insertOrderedList">1. List</button><button data-c="formatBlock:blockquote">❝</button><span class="sep"></span><button data-a="link">🔗 Link</button><button data-c="unlink">Unlink</button><button data-a="image">🖼 Image</button><button data-a="video">▶ Video</button><button data-c="insertHorizontalRule">—</button><span class="sep"></span><button data-c="undo">↶</button><button data-c="redo">↷</button><button data-a="html" style="margin-left:auto">&lt;/&gt; HTML</button></div>
    <div class="ed" id="ed" contenteditable="true" spellcheck="true">${p.body || "<p></p>"}</div><textarea id="src" class="mono" rows="22" hidden style="border-radius:0 0 10px 10px"></textarea>
    <p class="hint" id="wc" style="margin:10px 0 0"></p></div>
  <div class="card"><h2>Search appearance</h2><p class="sub">How this article looks in Google.</p>
    ${field("st", "SEO title", p.seo_title, { min: 30, max: 60, ph: "Defaults to the post title" })}${field("sd", "Meta description", p.seo_description, { min: 110, max: 160, ta: true, ph: "Defaults to the excerpt" })}
    <div id="serp" class="serp"></div></div></div>
  <div><div class="card"><h2>Publish</h2><p class="sub" id="stline"></p>
    <label class="f"><span>Status</span><select id="status"><option value="draft">Draft</option><option value="published">Published</option></select></label>
    <label class="f"><span>Publish date <em>future = scheduled</em></span><input type="datetime-local" id="pdt" value="${p.published_at ? dtLocal(p.published_at) : dtLocal()}"></label>
    <div class="row"><button class="btn gold grow" id="save">${isNew ? "Save" : "Save changes"}</button></div></div>
  <div class="card"><h2>Details</h2>
    ${field("slug", "URL slug", p.slug, { ph: "auto-from-title", hint: "/blog/<b id='sl'></b>/" })}${field("ex", "Excerpt", p.excerpt, { ta: true, ph: "Short summary shown on cards (optional)" })}
    ${field("tags", "Tags (comma separated)", p.tags, { ph: "Market, Amaravati, Guides" })}${field("au", "Author", p.author, { ph: s.blog_author || "Sandhatri Group" })}
    <label class="f"><span>Cover image</span><div id="cv" class="social" style="margin-bottom:8px"></div><div class="row"><button class="btn ghost sm" id="pickc" type="button">Choose</button><button class="btn danger sm" id="clearc" type="button">Remove</button></div></label>
    ${field("cva", "Cover alt text", p.cover_alt, { ph: "Describe the image" })}
    ${field("can", "Canonical URL (optional)", p.canonical)}
    <label class="sw"><input type="checkbox" id="nx" ${p.noindex ? "checked" : ""}> Hide from search engines (noindex)</label></div></div></div>`;
  const ed = $("#ed"), src = $("#src");
  $("#status").value = p.status;
  let cover = p.cover || "";
  const renderCover = () => { $("#cv").innerHTML = `<div class="im" style="${cover ? `background-image:url('${esc(cover)}')` : ""}">${cover ? "" : "No cover"}</div>`; };
  renderCover();
  const stats = () => {
    const t = ed.innerText.trim(); const w = t ? t.split(/\s+/).length : 0;
    $("#wc").textContent = `${w} words · ${Math.max(1, Math.round(w / 200))} min read` + (w < 300 ? " · aim for 600+ words for SEO" : "");
    $("#stline").innerHTML = (isNew ? "Not saved yet" : "Last saved " + ago(p.updated_at));
  };
  const serp = () => {
    const base = (s.site_url || location.origin).replace(/^https?:\/\//, ""); const sl = val("slug") || slug(val("title"));
    $("#sl").textContent = sl;
    $("#serp").innerHTML = `<div class="u"><i>A1</i><div>${esc(base)}<div style="color:#5f6368;font-size:12px">${esc(base)} › blog › ${esc(sl)}</div></div></div><div class="t">${esc((val("st") || val("title") || "Post title").slice(0, 70))}</div><div class="d">${esc((val("sd") || val("ex") || ed.innerText.trim().slice(0, 160) || "Your description will appear here.").slice(0, 165))}</div>`;
  };
  const touch = () => { dirty = true; setGuard(() => dirty); stats(); serp(); };
  wireMeters(view, [["st", 30, 60], ["sd", 110, 160]]);
  $$("input,textarea,select", view).forEach((i) => i.addEventListener("input", touch));
  $("#title").addEventListener("input", () => { if (!slugTouched) $("#slug").value = slug($("#title").value); });
  $("#slug").addEventListener("input", () => (slugTouched = true));
  ed.addEventListener("input", touch);
  ed.addEventListener("paste", (e) => { e.preventDefault(); const h = e.clipboardData.getData("text/html"); const t = e.clipboardData.getData("text/plain"); document.execCommand("insertHTML", false, h ? cleanHtml(h) : esc(t).replace(/\n/g, "<br>")); });
  stats(); serp(); dirty = false; setGuard(null);
  $("#tb").addEventListener("mousedown", (e) => e.preventDefault());
  $("#tb").addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (htmlMode && b.dataset.a !== "html") return;
    ed.focus();
    if (b.dataset.c) { const [c, v] = b.dataset.c.split(":"); document.execCommand(c, false, v ? "<" + v + ">" : null); touch(); }
    else if (b.dataset.a === "link") { const sel = getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null; const [u] = (await promptBox("Insert link", [{ label: "URL", ph: "https://… or /contact/" }], "Add link")) || []; if (u) { if (r) { sel.removeAllRanges(); sel.addRange(r); } document.execCommand("createLink", false, u); $$("a", ed).forEach((a) => { if (a.getAttribute("href") === u && !/^\//.test(u)) { a.target = "_blank"; a.rel = "noopener"; } }); touch(); } }
    else if (b.dataset.a === "image") { const sel = getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null; const m = await pickMedia(); if (m) { ed.focus(); if (r) { sel.removeAllRanges(); sel.addRange(r); } document.execCommand("insertHTML", false, `<figure><img src="${esc(m.url)}" alt="${esc(m.alt)}"></figure><p></p>`); touch(); } }
    else if (b.dataset.a === "video") { const [u] = (await promptBox("Embed YouTube / Vimeo", [{ label: "Video URL", ph: "https://www.youtube.com/watch?v=…" }], "Embed")) || []; const yt = /(?:youtu\.be\/|v=|embed\/)([\w-]{11})/.exec(u || ""), vm = /vimeo\.com\/(\d+)/.exec(u || ""); const e2 = yt ? "https://www.youtube-nocookie.com/embed/" + yt[1] : vm ? "https://player.vimeo.com/video/" + vm[1] : ""; if (e2) { document.execCommand("insertHTML", false, `<p><iframe src="${e2}" allowfullscreen></iframe></p>`); touch(); } else if (u) toast("Paste a YouTube or Vimeo link", true); }
    else if (b.dataset.a === "html") { htmlMode = !htmlMode; if (htmlMode) { src.value = ed.innerHTML; ed.hidden = true; src.hidden = false; } else { ed.innerHTML = src.value; src.hidden = true; ed.hidden = false; } b.style.background = htmlMode ? "#fff" : ""; }
  });
  src.addEventListener("input", touch);
  $("#pickc").onclick = async () => { const m = await pickMedia(); if (m) { cover = m.url; if (m.alt && !val("cva")) $("#cva").value = m.alt; renderCover(); touch(); } };
  $("#clearc").onclick = () => { cover = ""; renderCover(); touch(); };
  $("#save").onclick = async () => {
    if (htmlMode) { ed.innerHTML = src.value; }
    const status = $("#status").value; const pd = $("#pdt").value ? Math.floor(new Date($("#pdt").value).getTime() / 1000) : null;
    const payload = { title: val("title"), slug: val("slug"), excerpt: val("ex"), body: ed.innerHTML, cover, cover_alt: val("cva"), author: val("au"), tags: val("tags"), status, published_at: status === "published" ? pd : null, seo_title: val("st"), seo_description: val("sd"), canonical: val("can"), noindex: $("#nx").checked };
    const r = await act(() => (isNew ? api("posts", "POST", payload) : api("posts/" + id, "PUT", payload)), status === "published" ? "Saved & live" : "Draft saved");
    if (r && r.id) { dirty = false; setGuard(null); if (isNew) location.hash = "#/blog/" + r.id; else { p.updated_at = Date.now() / 1000; $("#slug").value = r.slug; stats(); serp(); } }
  };
}

/* ================= REDIRECTS ================= */
views.redirects = async () => {
  setHead("Redirects", '<button class="btn ghost sm" id="imp">Import</button><a class="btn ghost sm" id="exp" download="redirects.csv">Export</a>');
  const rows = await api("redirects");
  const codeName = { 301: "301 Permanent", 302: "302 Temporary", 307: "307 Temporary", 308: "308 Permanent", 410: "410 Gone" };
  view.innerHTML = `<div class="card"><h2>Add a redirect</h2><p class="sub">Send an old address to a new one. Use <span class="mono">*</span> at the end of the source to match everything beneath it (e.g. <span class="mono">/old-blog/*</span> → <span class="mono">/blog/$1</span>).</p>
    <div class="grid g3 rg"><label class="f" style="margin:0"><span>From (path)</span><input type="text" id="rs" placeholder="/old-page/"></label><label class="f" style="margin:0"><span>To (path or URL)</span><input type="text" id="rt" placeholder="/about/ or https://…"></label><label class="f" style="margin:0"><span>Type</span><select id="rc">${Object.entries(codeName).map(([c, n]) => `<option value="${c}">${n}</option>`).join("")}</select></label></div>
    <div class="row" style="margin-top:14px"><input type="text" id="rn" class="grow" placeholder="Note (optional)"><button class="btn gold" id="radd">Add redirect</button></div></div>
  <div class="card"><div class="row sb"><h2>${rows.length} redirect${rows.length === 1 ? "" : "s"}</h2><input type="search" id="rq" placeholder="Search…" style="max-width:240px"></div>
    <div class="tw"><table id="rtab"><tr><th>From</th><th>To</th><th>Type</th><th>Hits</th><th>On</th><th></th></tr>${rows.map((r) => `<tr class="hov" data-q="${esc((r.source + " " + r.target + " " + (r.note || "")).toLowerCase())}"><td class="mono trunc">${esc(r.source)}</td><td class="mono trunc">${r.code === 410 ? '<span class="hint">— (gone)</span>' : esc(r.target)}</td><td><span class="chip">${r.code}</span></td><td>${r.hits}</td><td><label class="sw"><input type="checkbox" data-en="${r.id}" ${r.enabled ? "checked" : ""}></label></td><td style="text-align:right;white-space:nowrap"><button class="btn ghost sm" data-test="${esc(r.source.replace(/\*$/, ""))}">Test</button> <button class="btn ghost sm" data-ed="${r.id}">Edit</button> <button class="btn danger sm" data-del="${r.id}">✕</button></td></tr>`).join("") || '<tr><td colspan="6" class="empty">No redirects yet.</td></tr>'}</table></div></div>
  <div class="card"><h2>Test a URL</h2><p class="sub">See exactly where a path ends up, including chains and loops.</p><div class="row"><input type="text" id="tp" class="grow" placeholder="/some/old/url"><button class="btn" id="tbtn">Test</button></div><div id="tres" style="margin-top:12px"></div></div>`;
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  $("#exp").href = "data:text/csv;charset=utf-8," + encodeURIComponent(rows.map((r) => `${r.source},${r.target || ""},${r.code}`).join("\n"));
  $("#radd").onclick = async () => { const r = await act(() => api("redirects", "POST", { source: val("rs"), target: val("rt"), code: +$("#rc").value, note: val("rn") }), "Redirect added"); if (r) { if (r.loop) toast("Saved — but this creates a redirect loop!", true); route(); } };
  $("#rq").oninput = (e) => $$("#rtab tr[data-q]").forEach((tr) => (tr.hidden = !tr.dataset.q.includes(e.target.value.toLowerCase())));
  $$("[data-en]").forEach((c) => (c.onchange = () => { const r = byId[c.dataset.en]; act(() => api("redirects/" + r.id, "PUT", { ...r, enabled: c.checked }), c.checked ? "Enabled" : "Disabled"); }));
  $$("[data-del]").forEach((b) => (b.onclick = async () => { await act(() => api("redirects/" + b.dataset.del, "DELETE"), "Deleted"); route(); }));
  $$("[data-ed]").forEach((b) => (b.onclick = async () => { const r = byId[b.dataset.ed]; const v = await promptBox("Edit redirect", [{ label: "From", value: r.source }, { label: "To", value: r.target }, { label: "Type (301, 302, 307, 308, 410)", value: r.code }]); if (v) { await act(() => api("redirects/" + r.id, "PUT", { ...r, source: v[0], target: v[1], code: +v[2] || 301 }), "Updated"); route(); } }));
  const test = async (p) => {
    const r = await act(() => api("redirects/test", "POST", { path: p })); if (!r || r === true) return;
    $("#tres").innerHTML = r.steps.length ? r.steps.map((s) => `<div class="issue"><i></i><div class="mono">${esc(s.from)} → ${s.code === 410 ? "410 Gone" : esc(s.to)} <span class="chip">${s.code}</span></div></div>`).join("") + (r.loop ? '<p class="chip err">Redirect loop detected</p>' : '<p class="chip ok">Ends at ' + esc(r.final) + "</p>") : '<p class="hint">No redirect matches that path — it is served normally.</p>';
  };
  $("#tbtn").onclick = () => test(val("tp")); $$("[data-test]").forEach((b) => (b.onclick = () => { $("#tp").value = b.dataset.test; test(b.dataset.test); }));
  $("#imp").onclick = async () => {
    const t = await modal({ title: "Import redirects", body: `<p class="hint">One per line: <span class="mono">/old, /new, 301</span> (comma, tab or space separated; type optional).</p><textarea id="imt" class="mono" rows="10" placeholder="/old-page, /about/, 301"></textarea>`, actions: [{ label: "Cancel", cls: "ghost", value: null }, { label: "Import", cls: "gold", fn: (m) => $("#imt", m).value }] });
    if (t) { const r = await act(() => api("redirects/import", "POST", { text: t })); if (r && r.ok !== undefined) { toast(`${r.ok} imported` + (r.errors.length ? `, ${r.errors.length} skipped` : ""), !!r.errors.length); route(); } }
  };
};

/* ================= 404 MONITOR ================= */
views["404"] = async () => {
  setHead("404 Monitor", '<button class="btn danger sm" id="clr">Clear list</button>');
  const rows = await api("notfound");
  view.innerHTML = `<div class="card"><h2>Broken URLs visitors hit</h2><p class="sub">Every missing page is logged here. Turn the important ones into redirects with one click.</p>
  ${rows.length ? `<div class="tw"><table><tr><th>Path</th><th>Hits</th><th>Last seen</th><th>Came from</th><th></th></tr>${rows.map((r) => `<tr class="hov"><td class="mono trunc">${esc(r.path)}</td><td><b>${r.hits}</b></td><td class="hint">${ago(r.last_seen)}</td><td class="hint trunc">${esc(r.referrer || "direct")}</td><td style="text-align:right;white-space:nowrap"><button class="btn gold sm" data-fix="${esc(r.path)}">Redirect…</button> <button class="btn ghost sm" data-ign="${esc(r.path)}">Ignore</button></td></tr>`).join("")}</table></div>` : '<div class="empty">Nothing broken so far — nice.</div>'}</div>`;
  $$("[data-fix]").forEach((b) => (b.onclick = async () => { const v = await promptBox("Redirect " + b.dataset.fix, [{ label: "Send visitors to", ph: "/about/", value: "/" }], "Create redirect"); if (v && v[0]) { const r = await act(() => api("redirects", "POST", { source: b.dataset.fix, target: v[0], code: 301 }), "Redirect created"); if (r) { await api("notfound?path=" + encodeURIComponent(b.dataset.fix), "DELETE"); route(); } } }));
  $$("[data-ign]").forEach((b) => (b.onclick = async () => { await api("notfound?path=" + encodeURIComponent(b.dataset.ign), "DELETE"); route(); }));
  $("#clr").onclick = async () => { if (await confirmBox("Clear the list?", "All logged 404s will be removed (new ones keep being recorded).", "Clear")) { await api("notfound", "DELETE"); route(); } };
};

/* ================= SITEMAP & ROBOTS ================= */
views.sitemap = async () => {
  setHead("Sitemap & Robots", '<a class="btn ghost sm" href="/sitemap.xml" target="_blank" rel="noopener">sitemap.xml ↗</a><a class="btn ghost sm" href="/robots.txt" target="_blank" rel="noopener">robots.txt ↗</a>');
  const [info, s] = await Promise.all([api("sitemap"), api("settings")]);
  view.innerHTML = `<div class="split"><div class="card"><h2>${info.urls.length} URLs in your sitemap</h2><p class="sub">Generated automatically from your pages and published posts. Pages set to noindex are left out.</p>
    <div class="tw"><table>${info.urls.map((u) => `<tr><td class="mono trunc">${esc(u.loc)}</td><td class="hint">${u.lastmod || ""}</td></tr>`).join("")}</table></div>
    <div class="row" style="margin-top:18px"><a class="btn gold" href="https://search.google.com/search-console/sitemaps" target="_blank" rel="noopener">Submit in Search Console ↗</a><a class="btn ghost" href="https://www.bing.com/webmasters/sitemaps" target="_blank" rel="noopener">Bing Webmaster ↗</a></div></div>
    <div><div class="card"><h2>Sitemap rules</h2>${field("sx", "Exclude paths (one per line)", s.sitemap_exclude, { ta: true, ph: "/thank-you/" })}${field("se", "Extra URLs to include (one per line)", s.sitemap_extra, { ta: true, ph: "/brochure.pdf" })}<button class="btn gold" id="ssave">Save sitemap rules</button></div>
    <div class="card"><h2>robots.txt</h2><p class="sub">Leave empty to use the safe default (allows everything except the admin panel and links to the sitemap).</p><textarea id="rb" class="mono" rows="9" placeholder="${esc(info.robots)}">${esc(s.robots_txt)}</textarea><div class="row" style="margin-top:14px"><button class="btn gold" id="rsave">Save robots.txt</button><button class="btn ghost" id="rdef">Use default</button></div></div></div></div>`;
  $("#ssave").onclick = () => act(() => api("settings", "PUT", { sitemap_exclude: $("#sx").value, sitemap_extra: $("#se").value }), "Sitemap rules saved");
  $("#rsave").onclick = () => act(() => api("settings", "PUT", { robots_txt: $("#rb").value }), "robots.txt saved");
  $("#rdef").onclick = async () => { $("#rb").value = ""; await act(() => api("settings", "PUT", { robots_txt: "" }), "Default restored"); };
};

/* ================= SEO AUDIT ================= */
views.audit = async () => {
  setHead("SEO Audit", '<button class="btn gold sm" id="again">Re-run</button>');
  const rows = await api("audit");
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length) : 0;
  view.innerHTML = `<div class="card row"><div class="score ${scoreCls(avg)}" style="width:72px;height:72px;font-size:22px">${avg}</div><div><h2>Overall score</h2><p class="sub" style="margin:0">Checked live titles, descriptions, headings, images and content depth on ${rows.length} pages and posts.</p></div></div>
  ${rows.sort((a, b) => a.score - b.score).map((r) => `<div class="card"><div class="row"><div class="score ${scoreCls(r.score)}">${r.score}</div><div class="grow"><b>${esc(r.title || r.path)}</b><div class="hint mono">${esc(r.path)} · ${r.kind}</div></div><a class="btn ghost sm" href="${r.kind === "page" ? "#/pages/" + encodeURIComponent(r.path === "/" ? "/" : r.path + "/") : "#/blog"}">Fix</a></div>
  ${r.issues.length ? `<div style="margin-top:12px">${r.issues.map((i) => `<div class="issue ${i.level}"><i></i><div>${esc(i.msg)}</div></div>`).join("")}</div>` : '<p class="chip ok" style="margin:12px 0 0">No issues found</p>'}</div>`).join("")}`;
  $("#again").onclick = route;
};

/* ================= MEDIA ================= */
views.media = async () => {
  setHead("Media Library");
  const items = await api("media");
  view.innerHTML = `<div class="card"><div class="drop" id="drop">Drop images here or click to upload<br><small class="hint">Automatically resized and converted to WebP (max ~1.2 MB each)</small><input type="file" id="file" accept="image/*" multiple hidden></div></div>
  <div class="card"><h2>${items.length} image${items.length === 1 ? "" : "s"}</h2><div class="media-grid" style="margin-top:14px">${items.map((m) => `<div class="mi" data-id="${m.id}"><img loading="lazy" src="/media/${m.id}/${esc(m.name)}" alt="${esc(m.alt || "")}"><small>${esc(m.name)}</small></div>`).join("") || '<p class="hint">Nothing uploaded yet.</p>'}</div></div>`;
  const up = async (files) => { for (const f of files) { await act(() => uploadFile(f), "Uploaded " + f.name); } route(); };
  $("#drop").onclick = () => $("#file").click(); $("#file").onchange = (e) => up([...e.target.files]);
  $("#drop").ondragover = (e) => { e.preventDefault(); $("#drop").classList.add("over"); }; $("#drop").ondragleave = () => $("#drop").classList.remove("over");
  $("#drop").ondrop = (e) => { e.preventDefault(); up([...e.dataTransfer.files]); };
  const byId = Object.fromEntries(items.map((m) => [m.id, m]));
  $$(".mi").forEach((el) => (el.onclick = async () => {
    const m = byId[el.dataset.id]; const url = `/media/${m.id}/${m.name}`;
    const r = await modal({ title: m.name, body: `<img src="${esc(url)}" alt="" style="width:100%;border-radius:12px;margin-bottom:14px"><label class="f"><span>URL</span><input type="text" id="mu" readonly value="${esc(location.origin + url)}"></label><label class="f"><span>Alt text</span><input type="text" id="ma" value="${esc(m.alt || "")}"></label><p class="hint">${Math.round(m.size / 1024)} KB · ${m.mime}</p>`,
      actions: [{ label: "Delete", cls: "danger", value: "del" }, { label: "Copy URL", cls: "ghost", fn: async () => { await navigator.clipboard?.writeText(location.origin + url); toast("URL copied"); return false; } }, { label: "Save alt text", cls: "gold", fn: (mm) => ({ alt: $("#ma", mm).value }) }] });
    if (r === "del") { if (await confirmBox("Delete image?", "Pages using it will show a broken image.")) { await act(() => api("media/" + m.id, "DELETE"), "Deleted"); route(); } }
    else if (r && r.alt !== undefined) { await act(() => api("media/" + m.id, "PUT", r), "Saved"); route(); }
  }));
};

/* ================= SETTINGS ================= */
views.settings = async () => {
  setHead("Settings", '<button class="btn gold" id="ssv">Save settings</button>');
  const s = await api("settings");
  const f = (k, label, o = {}) => field(k, label, s[k], o);
  const types = ["Organization", "RealEstateAgent", "LocalBusiness", "HomeAndConstructionBusiness", "GeneralContractor"];
  view.innerHTML = `<div class="tabs" id="tabs">${["General", "Business schema", "Verify & analytics", "Custom code", "Blog"].map((t, i) => `<button data-t="${i}" class="${i ? "" : "on"}">${t}</button>`).join("")}</div>
  <div data-p="0" class="card"><h2>General</h2><p class="sub">Defaults used across the whole website.</p><div class="grid g2">${f("site_name", "Site name", { ph: "Sandhatri Amara One" })}${f("site_url", "Live website URL", { ph: "https://www.amaraone.com", hint: "Used for canonicals, sitemap and social links. No trailing slash." })}</div>
    <label class="f"><span>Default social image</span><div class="row"><input type="text" id="default_og_image" class="grow" value="${esc(s.default_og_image)}" placeholder="/assets/img/…"><button class="btn ghost sm" id="pgi" type="button">Choose</button></div></label>${f("twitter_handle", "X / Twitter handle", { ph: "@sandhatri" })}</div>
  <div data-p="1" class="card" hidden><h2>Business schema</h2><p class="sub">Adds Organization / LocalBusiness structured data to the home page so Google can show your business details.</p>
    <div class="grid g2"><label class="f"><span>Type</span><select id="org_type">${types.map((t) => `<option ${s.org_type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>${f("org_name", "Business name", { ph: "Sandhatri Group" })}${f("org_phone", "Phone", { ph: "+91 96768 01658" })}${f("org_email", "Email")}${f("org_street", "Street address", { ph: "Haailand Road, Chinakakani" })}${f("org_locality", "City", { ph: "Mangalagiri" })}${f("org_region", "State", { ph: "Andhra Pradesh" })}${f("org_postal", "PIN code")}${f("org_country", "Country code", { ph: "IN" })}${f("org_logo", "Logo URL", { ph: "/assets/img/…" })}${f("org_lat", "Latitude", { ph: "16.4" })}${f("org_lng", "Longitude", { ph: "80.5" })}</div>${f("org_same_as", "Social profiles (one URL per line)", { ta: true })}</div>
  <div data-p="2" class="card" hidden><h2>Verification &amp; analytics</h2><p class="sub">Tracking and webmaster tools are injected on every page.</p><div class="grid g2">${f("gsc_verification", "Google Search Console verification code", { ph: "content value only", hint: "From the HTML-tag method: the content=\"…\" part." })}${f("bing_verification", "Bing Webmaster verification code")}${f("ga4_id", "Google Analytics 4 ID", { ph: "G-XXXXXXXXXX" })}${f("gtm_id", "Google Tag Manager ID", { ph: "GTM-XXXXXXX" })}</div></div>
  <div data-p="3" class="card" hidden><h2>Custom code</h2><p class="sub">Advanced: pixels, chat widgets, extra meta tags. Only paste code you trust.</p>${f("head_html", "Inside &lt;head&gt;", { ta: true, ph: "<script>…</script>" })}${f("body_html", "End of &lt;body&gt;", { ta: true })}</div>
  <div data-p="4" class="card" hidden><h2>Blog</h2><p class="sub">Heading, description and default author for /blog/.</p>${f("blog_title", "Blog title", { ph: "The AMARA ONE Journal" })}${f("blog_description", "Blog description", { ta: true, ph: "Stories, guides and updates from AMARA ONE." })}${f("blog_author", "Default author", { ph: "Sandhatri Group" })}</div>`;
  $("#tabs").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; $$("#tabs button").forEach((x) => x.classList.toggle("on", x === b)); $$("[data-p]").forEach((p) => (p.hidden = p.dataset.p !== b.dataset.t)); };
  $("#pgi").onclick = async () => { const m = await pickMedia(); if (m) $("#default_og_image").value = m.url; };
  $("#ssv").onclick = () => { const body = {}; $$("[data-p] input[id],[data-p] textarea[id],[data-p] select[id]").forEach((i) => (body[i.id] = i.value)); act(() => api("settings", "PUT", body), "Settings saved"); };
};

/* ================= ACTIVITY ================= */
views.activity = async () => {
  setHead("Activity Log");
  const rows = await api("activity");
  view.innerHTML = `<div class="card"><h2>Recent changes</h2><p class="sub">A record of the last 200 actions in this panel.</p>${rows.map((a) => `<div class="issue"><i></i><div><b>${esc(a.action)}</b> <span class="hint">${esc(a.detail)} · ${new Date(a.ts * 1000).toLocaleString("en-IN")}</span></div></div>`).join("") || '<p class="hint">Nothing yet.</p>'}</div>`;
};

route();
