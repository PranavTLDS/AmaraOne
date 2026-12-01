import { getSettings, siteData, normPath, esc } from "./db.js";
import { getPagesList, getSeoMap } from "./seo.js";
import { livePosts } from "./blog.js";

export async function sitemapUrls(env, request) {
  const s = await getSettings(env);
  const base = (s.site_url || new URL(request.url).origin).replace(/\/+$/, "");
  const excl = new Set((s.sitemap_exclude || "").split(/\s+/).filter(Boolean).map(normPath));
  const seo = await getSeoMap(env);
  const { content } = await siteData(env);
  const contentMax = new Map([...content].map(([pth, m]) => [pth, Math.max(0, ...[...m.values()].flat().map((r) => r.updated_at || 0))]));
  const iso = (ts) => (ts ? new Date(ts * 1000).toISOString().slice(0, 10) : null);
  const newest = (...vals) => vals.map((v) => (typeof v === "number" ? iso(v) : v)).filter(Boolean).sort().pop() || null;
  const out = [];
  for (const p of await getPagesList(env, request)) {
    const np = normPath(p.path);
    const row = seo.get(np);
    if (excl.has(np) || (row?.robots || "").includes("noindex")) continue;
    out.push({ loc: base + (np === "/" ? "/" : np + "/"), lastmod: newest(p.lastmod, row?.updated_at, contentMax.get(np)), path: np });
  }
  const posts = await livePosts(env, 500);
  if (posts.length && !excl.has("/blog")) out.push({ loc: base + "/blog/", lastmod: new Date(posts[0].updated_at * 1000).toISOString().slice(0, 10), path: "/blog" });
  for (const p of posts) if (!p.noindex && !excl.has("/blog/" + p.slug)) out.push({ loc: `${base}/blog/${p.slug}/`, lastmod: new Date((p.updated_at || p.published_at) * 1000).toISOString().slice(0, 10), path: "/blog/" + p.slug });
  for (const line of (s.sitemap_extra || "").split(/\s+/).filter(Boolean)) out.push({ loc: /^https?:/.test(line) ? line : base + line, lastmod: null, path: line });
  return out;
}

export async function sitemapXml(env, request) {
  const urls = await sitemapUrls(env, request);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}

export async function robotsText(env, request) {
  const s = await getSettings(env);
  const base = (s.site_url || new URL(request.url).origin).replace(/\/+$/, "");
  return s.robots_txt?.trim() || `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin-api/\n\nSitemap: ${base}/sitemap.xml\n`;
}
export const robotsResponse = async (env, request) => new Response(await robotsText(env, request), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
