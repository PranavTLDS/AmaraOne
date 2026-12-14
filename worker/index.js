import { ensureSchema, normPath, now } from "./db.js";
import { isAuthed } from "./auth.js";
import { handleApi } from "./api.js";
import { transformPage, getPagesList } from "./seo.js";
import { getRedirects, matchRedirect, finalTarget } from "./redirects.js";
import { renderIndex, renderPost, rss } from "./blog.js";
import { sitemapXml, robotsResponse } from "./feeds.js";

const method0 = (r) => r.method === "GET" || r.method === "HEAD";
const PUBLIC_ADMIN = new Set(["/admin/login/", "/admin/admin.css"]);

function b64ToBytes(b64) { const bin = atob(b64); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }

async function notFound(env, request) {
  const r = await env.ASSETS.fetch(new URL("/__not_found__", request.url));
  return new Response(r.body, { status: 404, headers: r.headers });
}

async function log404(env, url, request) {
  const p = normPath(url.pathname);
  if (p.length > 200 || /\.(map|ico|png|jpe?g|webp|svg|css|js|woff2?)$/i.test(p)) return;
  const ref = (request.headers.get("referer") || "").slice(0, 300);
  await env.DB.prepare("INSERT INTO notfound (path, hits, last_seen, referrer) VALUES (?, 1, ?, ?) ON CONFLICT(path) DO UPDATE SET hits = hits + 1, last_seen = excluded.last_seen, referrer = CASE WHEN excluded.referrer != '' THEN excluded.referrer ELSE referrer END").bind(p, now(), ref).run();
}

async function route(request, env, ctx) {
  const url = new URL(request.url);
  let path = url.pathname;
  const method = request.method;

  // plain http always moves to https (production host only, so local dev keeps working)
  if (url.protocol === "http:" && url.hostname === "sandhatrigroup.com" && method0(request)) return Response.redirect("https://" + url.hostname + url.pathname + url.search, 301);

  if (url.hostname.startsWith("www.") && method0(request)) return Response.redirect("https://" + url.hostname.slice(4) + url.pathname + url.search, 301);

  if (path.startsWith("/admin-api/")) return handleApi(request, env, ctx);

  if (path === "/admin") return Response.redirect(url.origin + "/admin/", 302);
  if (path.startsWith("/admin/")) {
    const authed = await isAuthed(request, env);
    if (!PUBLIC_ADMIN.has(path) && !authed) return path === "/admin/" ? Response.redirect(url.origin + "/admin/login/", 302) : new Response("Forbidden", { status: 403 });
    if (path === "/admin/login/" && authed) return Response.redirect(url.origin + "/admin/", 302);
    const r = await env.ASSETS.fetch(request);
    const h = new Headers(r.headers); h.set("cache-control", "no-store"); h.set("x-robots-tag", "noindex, nofollow");
    return new Response(r.body, { status: r.status, headers: h });
  }

  if (method !== "GET" && method !== "HEAD") return env.ASSETS.fetch(request);

  if (path.startsWith("/media/")) {
    const id = +path.split("/")[2];
    const m = id ? await env.DB.prepare("SELECT mime, data FROM media WHERE id = ?").bind(id).first() : null;
    if (!m) return notFound(env, request);
    return new Response(b64ToBytes(m.data), { headers: { "content-type": m.mime, "cache-control": "public, max-age=31536000, immutable" } });
  }
  if (path === "/robots.txt") return robotsResponse(env, request);
  if (path === "/sitemap.xml") return sitemapXml(env, request);
  if (path === "/rss.xml") return rss(env, request);

  const table = await getRedirects(env);
  const hit = matchRedirect(table, decodeURI(path));
  if (hit) {
    ctx.waitUntil(env.DB.prepare("UPDATE redirects SET hits = hits + 1 WHERE id = ?").bind(hit.id).run());
    if (hit.code === 410) return new Response("Gone", { status: 410, headers: { "x-robots-tag": "noindex" } });
    return Response.redirect(finalTarget(hit.to, url), hit.code);
  }

  // Permanent (301) redirects to the one canonical address of every page, so Google consolidates them
  if (!path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path) || /\.html$/i.test(path)) {
    const clean = normPath(path.replace(/\.html$/i, "").replace(/\/index$/i, "") || "/");
    const known = new Set((await getPagesList(env, request)).map((pg) => normPath(pg.path)));
    if (clean === "/gallery/gallery") return Response.redirect(url.origin + "/gallery/" + url.search, 301);
    if (clean !== "/" && known.has(clean)) return Response.redirect(url.origin + clean + "/" + url.search, 301);
  }
  // Old relative links on the location pages pointed at /mangalagiri/blog/... and friends
  if (/^\/(mangalagiri|vijayawada|guntur)\/blog\//.test(path)) return Response.redirect(url.origin + path.replace(/^\/[a-z]+/, "") + url.search, 301);
  if (path === "/index.html") return Response.redirect(url.origin + "/" + url.search, 301);
  if (normPath(path) === "/gallery/gallery") return Response.redirect(url.origin + "/gallery/" + url.search, 301);

  const authed = await isAuthed(request, env);
  const edit = authed && url.searchParams.get("__edit") === "1";
  const src = authed && url.searchParams.get("__src") === "1";

  // Blog
  const np = normPath(path);
  if (np.startsWith("/blog/_template")) return notFound(env, request);
  if (np === "/blog" || np.startsWith("/blog/")) {
    if (!path.endsWith("/") && !/\.[a-z0-9]+$/i.test(path)) return Response.redirect(url.origin + path + "/" + url.search, 301);
    if (np === "/blog") {
      const r = await renderIndex(env, request, url);
      if (r) return transformPage(r.html, env, request, { path: r.path, meta: r.meta, edit, src });
    } else if (np.split("/").length === 3) {
      request.__admin = authed;
      const r = await renderPost(env, request, np.split("/")[2]);
      if (r) return transformPage(r.html, env, request, { path: r.path, meta: r.meta, edit: false, src: false });
      ctx.waitUntil(log404(env, url, request));
      return notFound(env, request);
    }
  }

  const res = await env.ASSETS.fetch(request);
  if (res.status === 404) { ctx.waitUntil(log404(env, url, request)); return res; }
  const ct = res.headers.get("content-type") || "";
  if (res.status === 200 && ct.includes("text/html")) return transformPage(res, env, request, { path: np, edit, src });
  return res;
}

export default {
  async fetch(request, env, ctx) {
    try { return await route(request, env, ctx); }
    catch (e) {
      console.error("worker error", e && e.stack || e);
      // never take the public site down because of an admin/database problem
      const p = new URL(request.url).pathname;
      if (p.startsWith("/admin-api/")) return new Response(JSON.stringify({ error: "Server error: " + (e && e.message || e) }), { status: 500, headers: { "content-type": "application/json" } });
      return env.ASSETS.fetch(request);
    }
  },
};
