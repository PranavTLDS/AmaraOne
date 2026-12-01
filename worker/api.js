import { ensureSchema, now, getSettings, invalidate, logAudit, SETTING_KEYS, normPath } from "./db.js";
import { checkPassword, configured, makeSession, isAuthed, cookie } from "./auth.js";
import { getPagesList, getSeoMap } from "./seo.js";
import { slugify, sanitize, excerptOf } from "./blog.js";
import { sitemapUrls, robotsText } from "./feeds.js";

const J = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const bad = (msg, status = 400) => J({ error: msg }, status);
const str = (v, max = 2000) => (v == null ? "" : String(v).trim().slice(0, max));
const CODES = [301, 302, 307, 308, 410];

function validTarget(t) { return /^https?:\/\/[^\s]+$/.test(t) || /^\/[^\s]*$/.test(t); }
function validSource(s) { return /^\/[^\s?#]*\*?$/.test(s); }

async function chain(env, path, limit = 10) {
  const { matchRedirect, getRedirects } = await import("./redirects.js");
  const t = await getRedirects(env);
  const steps = []; let cur = path; const seen = new Set();
  for (let i = 0; i < limit; i++) {
    const m = matchRedirect(t, cur);
    if (!m) return { steps, final: cur, loop: false };
    steps.push({ from: cur, to: m.to, code: m.code });
    if (m.code === 410 || /^https?:/.test(m.to)) return { steps, final: m.to, loop: false };
    const k = normPath(m.to).toLowerCase();
    if (seen.has(k)) return { steps, final: m.to, loop: true };
    seen.add(k); cur = m.to;
  }
  return { steps, final: cur, loop: true };
}

function parseCsv(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim(); if (!l || l.startsWith("#")) continue;
    const parts = l.split(/\s*[,\t]\s*|\s+->\s+|\s+/).filter(Boolean);
    if (parts.length >= 2) rows.push({ source: parts[0], target: parts[1], code: +parts[2] || 301 });
  }
  return rows;
}

async function audit(env, request) {
  const s = await getSettings(env);
  const seo = await getSeoMap(env);
  const pages = await getPagesList(env, request);
  const results = [];
  for (const p of pages) {
    const np = normPath(p.path);
    let html = "";
    try { const r = await env.ASSETS.fetch(new URL(p.path, request.url)); html = r.ok ? await r.text() : ""; } catch {}
    const row = seo.get(np) || {};
    const title = row.title || (/<title>([^<]*)<\/title>/i.exec(html)?.[1] || "").trim();
    const desc = row.description || (/<meta name="description" content="([^"]*)"/i.exec(html)?.[1] || "").trim();
    const h1 = (html.match(/<h1[\s>]/gi) || []).length;
    const imgs = html.match(/<img\b[^>]*>/gi) || [];
    const noAlt = imgs.filter((i) => !/\balt\s*=/i.test(i)).length; // alt="" is valid for decorative images
    const words = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    const issues = [];
    const add = (level, msg) => issues.push({ level, msg });
    if (!title) add("error", "Missing title"); else if (title.length < 25) add("warn", `Title is short (${title.length} chars, aim for 30–60)`); else if (title.length > 65) add("warn", `Title is long (${title.length} chars) and may be cut off in results`);
    if (!desc) add("error", "Missing meta description"); else if (desc.length < 70) add("warn", `Description is short (${desc.length} chars, aim for 120–160)`); else if (desc.length > 165) add("warn", `Description is long (${desc.length} chars)`);
    if (h1 === 0) add("error", "No H1 heading"); else if (h1 > 1) add("warn", `${h1} H1 headings (use one)`);
    if (noAlt) add("warn", `${noAlt} image${noAlt > 1 ? "s" : ""} without alt text`);
    if (!(row.og_image || s.default_og_image)) add("info", "No social share image set (add a default in Settings)");
    if ((row.robots || "").includes("noindex")) add("info", "Page is set to noindex");
    if (words < 250 && np !== "/") add("info", `Thin content (${words} words)`);
    results.push({ path: np, kind: "page", title, desc, issues, score: Math.max(0, 100 - issues.reduce((a, i) => a + (i.level === "error" ? 25 : i.level === "warn" ? 10 : 3), 0)) });
  }
  const { results: posts } = await env.DB.prepare("SELECT * FROM posts WHERE status='published'").all();
  for (const p of posts) {
    const issues = []; const add = (level, msg) => issues.push({ level, msg });
    const title = p.seo_title || p.title; const desc = p.seo_description || "";
    const words = (p.body || "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
    if (title.length > 65) add("warn", `Title is long (${title.length} chars)`);
    if (!desc) add("warn", "No custom meta description (an excerpt will be used)"); else if (desc.length > 165 || desc.length < 70) add("warn", `Description length ${desc.length} (aim for 120–160)`);
    if (!p.cover) add("warn", "No cover image"); else if (!p.cover_alt) add("warn", "Cover image has no alt text");
    if (words < 300) add("warn", `Short article (${words} words, aim for 600+)`);
    if (!/<h2/i.test(p.body || "")) add("info", "No H2 subheadings");
    if (!/<a\s/i.test(p.body || "")) add("info", "No links in the article body");
    results.push({ path: "/blog/" + p.slug, kind: "post", title, desc: desc || excerptOf(p), issues, score: Math.max(0, 100 - issues.reduce((a, i) => a + (i.level === "error" ? 25 : i.level === "warn" ? 10 : 3), 0)) });
  }
  return results;
}

export async function handleApi(request, env, ctx) {
  await ensureSchema(env);
  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/admin-api\/?/, "").replace(/\/$/, "");
  const [seg, id] = route.split("/");
  const method = request.method;
  const secure = url.protocol === "https:";

  if (seg === "me") return J({ configured: configured(env), authed: await isAuthed(request, env) });
  if (seg === "login" && method === "POST") {
    if (!configured(env)) return bad("Admin password is not configured on the server yet.", 503);
    const ip = request.headers.get("cf-connecting-ip") || "local";
    const since = now() - 900;
    const { n } = (await env.DB.prepare("SELECT COUNT(*) n FROM login_attempts WHERE ip = ? AND ts > ?").bind(ip, since).first()) || { n: 0 };
    if (n >= 8) return bad("Too many attempts. Try again in 15 minutes.", 429);
    const b = await request.json().catch(() => ({}));
    if (!(await checkPassword(env, b.password || ""))) {
      await env.DB.prepare("INSERT INTO login_attempts (ip, ts) VALUES (?, ?)").bind(ip, now()).run();
      return bad("Incorrect password.", 401);
    }
    await env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
    await logAudit(env, "login", ip);
    return J({ ok: true }, 200, { "set-cookie": cookie(await makeSession(env), secure) });
  }
  if (!(await isAuthed(request, env))) return bad("Not signed in", 401);
  if (method !== "GET" && request.headers.get("x-requested-with") !== "fetch") return bad("Bad request", 403);
  if (seg === "logout") return J({ ok: true }, 200, { "set-cookie": cookie("", secure, 0) });

  const body = method === "GET" || method === "DELETE" ? {} : await request.json().catch(() => ({}));
  const done = async (action, detail) => { await invalidate(); await logAudit(env, action, detail); };

  // ---------- dashboard ----------
  if (seg === "stats") {
    const q = (sql) => env.DB.prepare(sql).first();
    const [posts, drafts, red, hits, nf, nfHits, content, media] = await Promise.all([
      q("SELECT COUNT(*) n FROM posts WHERE status='published'"), q("SELECT COUNT(*) n FROM posts WHERE status!='published'"),
      q("SELECT COUNT(*) n FROM redirects WHERE enabled=1"), q("SELECT COALESCE(SUM(hits),0) n FROM redirects"),
      q("SELECT COUNT(*) n FROM notfound"), q("SELECT COALESCE(SUM(hits),0) n FROM notfound"),
      q("SELECT COUNT(*) n FROM content"), q("SELECT COUNT(*) n FROM media"),
    ]);
    const recent = (await env.DB.prepare("SELECT ts, action, detail FROM audit ORDER BY id DESC LIMIT 8").all()).results;
    const topNf = (await env.DB.prepare("SELECT path, hits FROM notfound ORDER BY hits DESC LIMIT 5").all()).results;
    return J({ posts: posts.n, drafts: drafts.n, redirects: red.n, redirectHits: hits.n, notfound: nf.n, notfoundHits: nfHits.n, edits: content.n, media: media.n, recent, topNf, pages: (await getPagesList(env, request)).length });
  }

  // ---------- settings ----------
  if (seg === "settings") {
    if (method === "GET") { const s = await getSettings(env); return J(Object.fromEntries(SETTING_KEYS.map((k) => [k, s[k] ?? ""]))); }
    const stmts = [];
    for (const k of SETTING_KEYS) if (k in body) {
      let v = String(body[k] ?? "").slice(0, 20000);
      if (k === "site_url") { v = v.trim().replace(/\/+$/, ""); if (v && !/^https?:\/\/[^\s/]+$/.test(v)) return bad("Site URL must look like https://www.example.com"); }
      if (k === "ga4_id" && v && !/^G-[A-Z0-9]+$/.test(v.trim())) return bad("GA4 ID looks like G-XXXXXXXXXX");
      if (k === "gtm_id" && v && !/^GTM-[A-Z0-9]+$/.test(v.trim())) return bad("GTM ID looks like GTM-XXXXXXX");
      stmts.push(env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(k, k.endsWith("_id") || k === "site_url" ? v.trim() : v));
    }
    if (stmts.length) await env.DB.batch(stmts);
    await done("settings", Object.keys(body).join(", "));
    return J({ ok: true });
  }

  // ---------- pages & SEO ----------
  if (seg === "pages") {
    const pages = await getPagesList(env, request); const seo = await getSeoMap(env);
    return J(pages.map((p) => ({ ...p, seo: seo.get(normPath(p.path)) || null })));
  }
  if (seg === "seo") {
    const path = normPath(url.searchParams.get("path") || body.path || "/");
    if (method === "GET") return J((await getSeoMap(env)).get(path) || { path });
    if (method === "DELETE") { await env.DB.prepare("DELETE FROM seo_pages WHERE path = ?").bind(path).run(); await done("seo reset", path); return J({ ok: true }); }
    const f = (k, n) => str(body[k], n);
    if (f("canonical", 500) && !/^https?:\/\//.test(f("canonical", 500)) && !f("canonical", 500).startsWith("/")) return bad("Canonical must be a full URL or start with /");
    if (f("schema_json", 20000)) { try { JSON.parse(f("schema_json", 20000)); } catch { return bad("Custom schema is not valid JSON"); } }
    await env.DB.prepare(`INSERT INTO seo_pages (path,title,description,canonical,robots,og_title,og_description,og_image,keywords,schema_json,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(path) DO UPDATE SET title=excluded.title, description=excluded.description, canonical=excluded.canonical, robots=excluded.robots, og_title=excluded.og_title, og_description=excluded.og_description, og_image=excluded.og_image, keywords=excluded.keywords, schema_json=excluded.schema_json, updated_at=excluded.updated_at`)
      .bind(path, f("title", 200), f("description", 400), f("canonical", 500), f("robots", 60), f("og_title", 200), f("og_description", 400), f("og_image", 500), f("keywords", 400), f("schema_json", 20000), now()).run();
    await done("seo", path);
    return J({ ok: true });
  }

  // ---------- redirects ----------
  if (seg === "redirects") {
    if (id === "import") {
      let ok = 0; const errors = [];
      for (const r of parseCsv(str(body.text, 200000))) {
        if (!validSource(r.source) || !validTarget(r.target) || !CODES.includes(r.code)) { errors.push(r.source + " → " + r.target); continue; }
        await env.DB.prepare("INSERT INTO redirects (source,target,code,enabled,created_at) VALUES (?,?,?,1,?) ON CONFLICT(source) DO UPDATE SET target=excluded.target, code=excluded.code, enabled=1").bind(normPath(r.source) + (r.source.endsWith("*") ? "*" : ""), r.target, r.code, now()).run(); ok++;
      }
      await done("redirects import", ok + " rows"); return J({ ok, errors });
    }
    if (id === "test") { return J(await chain(env, normPath(str(body.path || url.searchParams.get("path"), 500)))); }
    if (method === "GET") return J((await env.DB.prepare("SELECT * FROM redirects ORDER BY id DESC").all()).results);
    if (method === "DELETE") { await env.DB.prepare("DELETE FROM redirects WHERE id = ?").bind(+id).run(); await done("redirect deleted", id); return J({ ok: true }); }
    let source = str(body.source, 500); const target = str(body.target, 1000); const code = +body.code || 301;
    if (!source.startsWith("/")) source = "/" + source.replace(/^https?:\/\/[^/]+/, "");
    const wild = source.endsWith("*"); const bare = normPath(source.replace(/\*$/, ""));
    source = wild ? (bare === "/" ? "/" : bare + "/") + "*" : bare;
    if (!validSource(source)) return bad("Source must be a path like /old-page/ (end with * for a wildcard)");
    if (/^\/(admin|admin-api)(\/|$)/.test(source)) return bad("Admin paths can't be redirected");
    if (!CODES.includes(code)) return bad("Status must be 301, 302, 307, 308 or 410");
    if (code !== 410 && !validTarget(target)) return bad("Target must be a full URL or start with /");
    if (code !== 410 && !/^https?:/.test(target) && normPath(target).toLowerCase() === normPath(source.replace(/\*$/, "")).toLowerCase() && !wild) return bad("Source and target are the same");
    try {
      if (method === "POST") await env.DB.prepare("INSERT INTO redirects (source,target,code,enabled,note,created_at) VALUES (?,?,?,?,?,?)").bind(source, code === 410 ? "" : target, code, body.enabled === false ? 0 : 1, str(body.note, 200), now()).run();
      else await env.DB.prepare("UPDATE redirects SET source=?, target=?, code=?, enabled=?, note=? WHERE id=?").bind(source, code === 410 ? "" : target, code, body.enabled === false ? 0 : 1, str(body.note, 200), +id).run();
    } catch (e) { return bad(/UNIQUE/i.test(String(e)) ? "A redirect for that source already exists" : "Could not save redirect"); }
    await invalidate();
    const c = await chain(env, source.replace(/\*$/, ""));
    await done("redirect", `${source} → ${target || "410"}`);
    return J({ ok: true, loop: c.loop });
  }

  // ---------- content overrides ----------
  if (seg === "content") {
    if (method === "GET") return J((await env.DB.prepare("SELECT * FROM content WHERE path = ? ORDER BY id DESC").bind(normPath(url.searchParams.get("path") || "/")).all()).results);
    if (method === "DELETE") {
      if (id) await env.DB.prepare("DELETE FROM content WHERE id = ?").bind(+id).run();
      else await env.DB.prepare("DELETE FROM content WHERE path = ?").bind(normPath(url.searchParams.get("path") || "/")).run();
      await done("content reverted", id || url.searchParams.get("path")); return J({ ok: true });
    }
    const path = normPath(body.path), kind = str(body.kind, 10);
    if (!/^body(>[a-z0-9-]+:\d+)*$/i.test(str(body.selector, 800))) return bad("Invalid element id");
    if (!["text", "html", "attr", "remove"].includes(kind)) return bad("Invalid kind");
    const value = kind === "html" ? sanitize(String(body.value ?? "")) : String(body.value ?? "").slice(0, 20000);
    const a = kind === "attr" ? str(body.attr, 40).toLowerCase() : "";
    if (kind === "attr" && (!/^[a-z-]+$/.test(a) || a.startsWith("on"))) return bad("Invalid attribute");
    if (kind === "attr" && /^(href|src|poster)$/.test(a) && /^\s*javascript:/i.test(value)) return bad("Unsafe URL");
    await env.DB.prepare(`INSERT INTO content (path,selector,kind,attr,value,label,updated_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(path,selector,kind,attr) DO UPDATE SET value=excluded.value, label=excluded.label, updated_at=excluded.updated_at`).bind(path, body.selector, kind, a, value, str(body.label, 120), now()).run();
    await done("content", `${path} ${kind}`); return J({ ok: true });
  }

  // ---------- posts ----------
  if (seg === "posts") {
    if (method === "GET" && !id) return J((await env.DB.prepare("SELECT id,slug,title,excerpt,cover,status,tags,published_at,updated_at,author,noindex FROM posts ORDER BY COALESCE(published_at, updated_at) DESC").all()).results);
    if (method === "GET") { const p = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(+id).first(); return p ? J(p) : bad("Not found", 404); }
    if (method === "DELETE") { await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(+id).run(); await done("post deleted", id); return J({ ok: true }); }
    const title = str(body.title, 200); if (!title) return bad("Add a title first");
    let slug = slugify(body.slug || title);
    const status = body.status === "published" ? "published" : "draft";
    let published_at = body.published_at ? +body.published_at : null;
    if (status === "published" && !published_at) published_at = now();
    const clean = sanitize(body.body);
    const vals = [title, str(body.excerpt, 400), clean, str(body.cover, 600), str(body.cover_alt, 200), str(body.author, 80), str(body.tags, 300), status, published_at, now(), str(body.seo_title, 200), str(body.seo_description, 400), str(body.canonical, 500), body.noindex ? 1 : 0];
    if (method === "POST") {
      let n = 1, candidate = slug;
      while (await env.DB.prepare("SELECT 1 x FROM posts WHERE slug = ?").bind(candidate).first()) candidate = `${slug}-${++n}`;
      const r = await env.DB.prepare("INSERT INTO posts (title,excerpt,body,cover,cover_alt,author,tags,status,published_at,updated_at,seo_title,seo_description,canonical,noindex,slug) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(...vals, candidate).run();
      await done("post created", title); return J({ ok: true, id: r.meta.last_row_id, slug: candidate });
    }
    const old = await env.DB.prepare("SELECT slug, status FROM posts WHERE id = ?").bind(+id).first(); if (!old) return bad("Not found", 404);
    if (slug !== old.slug) {
      let n = 1, candidate = slug;
      while (await env.DB.prepare("SELECT 1 x FROM posts WHERE slug = ? AND id != ?").bind(candidate, +id).first()) candidate = `${slug}-${++n}`;
      slug = candidate;
      if (old.status === "published") await env.DB.prepare("INSERT INTO redirects (source,target,code,enabled,note,created_at) VALUES (?,?,301,1,'Auto: slug changed',?) ON CONFLICT(source) DO UPDATE SET target=excluded.target").bind(`/blog/${old.slug}`, `/blog/${slug}/`, now()).run();
    }
    await env.DB.prepare("UPDATE posts SET title=?,excerpt=?,body=?,cover=?,cover_alt=?,author=?,tags=?,status=?,published_at=?,updated_at=?,seo_title=?,seo_description=?,canonical=?,noindex=?,slug=? WHERE id=?").bind(...vals, slug, +id).run();
    await done("post updated", title); return J({ ok: true, id: +id, slug });
  }

  // ---------- media ----------
  if (seg === "media") {
    if (method === "GET") return J((await env.DB.prepare("SELECT id,name,mime,size,alt,created_at FROM media ORDER BY id DESC").all()).results);
    if (method === "DELETE") { await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(+id).run(); await done("media deleted", id); return J({ ok: true }); }
    if (method === "PUT") { await env.DB.prepare("UPDATE media SET alt = ? WHERE id = ?").bind(str(body.alt, 200), +id).run(); return J({ ok: true }); }
    const mime = str(body.mime, 40); const data = String(body.data || "");
    if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(mime)) return bad("Upload a PNG, JPG, WebP, GIF or AVIF image");
    if (data.length > 1_700_000) return bad("Image is too large (max ~1.2 MB after compression)");
    const name = slugify(str(body.name, 80).replace(/\.[a-z0-9]+$/i, "")) + "." + mime.split("/")[1].replace("jpeg", "jpg");
    const r = await env.DB.prepare("INSERT INTO media (name,mime,data,size,alt,created_at) VALUES (?,?,?,?,?,?)").bind(name, mime, data, Math.round(data.length * 0.75), str(body.alt, 200), now()).run();
    await done("media uploaded", name);
    return J({ ok: true, id: r.meta.last_row_id, url: `/media/${r.meta.last_row_id}/${name}` });
  }

  // ---------- 404 monitor ----------
  if (seg === "notfound") {
    if (method === "GET") return J((await env.DB.prepare("SELECT * FROM notfound ORDER BY hits DESC, last_seen DESC LIMIT 300").all()).results);
    if (method === "DELETE") { if (url.searchParams.get("path")) await env.DB.prepare("DELETE FROM notfound WHERE path = ?").bind(url.searchParams.get("path")).run(); else await env.DB.prepare("DELETE FROM notfound").run(); return J({ ok: true }); }
    return bad("Unsupported");
  }

  // ---------- reports ----------
  if (seg === "activity") return J((await env.DB.prepare("SELECT ts, action, detail FROM audit ORDER BY id DESC LIMIT 200").all()).results);
  if (seg === "audit") return J(await audit(env, request));
  if (seg === "sitemap") return J({ urls: await sitemapUrls(env, request), robots: await robotsText(env, request) });

  return bad("Unknown endpoint", 404);
}
