// Blog engine: server-rendered list + post pages inside the site's own template, plus RSS.
import { esc, getSettings, now } from "./db.js";

export const slugify = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "post";

export function sanitize(html) {
  return String(html || "")
    .replace(/<\s*(script|style|object|embed|link|meta|base|form)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|object|embed|link|meta|base|form)\b[^>]*>/gi, "")
    .replace(/<\s*iframe\b([^>]*)>/gi, (m, a) => /src\s*=\s*["']https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)\//i.test(a) ? `<iframe${a.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "")}>` : "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*(javascript|data:text|vbscript):[^"']*\2/gi, '$1="#"');
}
const textOf = (html) => String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
export const excerptOf = (p) => (p.excerpt && p.excerpt.trim()) || textOf(String(p.body || "").replace(/<h[1-6][\s\S]*?<\/h[1-6]>/gi, " ")).slice(0, 170).replace(/\s\S*$/, "") + "…";
export const readMins = (body) => Math.max(1, Math.round(textOf(body).split(" ").length / 200));
const fmt = (ts) => new Date(ts * 1000).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const iso = (ts) => new Date(ts * 1000).toISOString();
const tagsOf = (p) => String(p.tags || "").split(",").map((t) => t.trim()).filter(Boolean);

export const livePosts = async (env, limit = 100) => {
  const { results } = await env.DB.prepare("SELECT * FROM posts WHERE status = 'published' AND published_at <= ? ORDER BY published_at DESC LIMIT ?").bind(now(), limit).all();
  return results;
};

const card = (p) => `<a class="bpost" href="/blog/${esc(p.slug)}/">
  <div class="bpost__img">${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(p.cover_alt || p.title)}" loading="lazy">` : `<span class="bpost__ph" aria-hidden="true">A1</span>`}</div>
  <div class="bpost__body"><p class="bpost__meta">${esc(tagsOf(p)[0] || "Journal")} · ${fmt(p.published_at)}</p><h3>${esc(p.title)}</h3><p>${esc(excerptOf(p))}</p><span class="bpost__more">Read article →</span></div></a>`;

async function template(env, request) {
  const r = await env.ASSETS.fetch(new URL("/blog/_template/", request.url));
  return r.ok ? await r.text() : null;
}
const fill = (tpl, title, desc, content) => tpl.replace(/%%TITLE%%/g, esc(title)).replace(/%%DESC%%/g, esc(desc)).replace("<!--BLOG_CONTENT-->", content);
const html = (body, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

export async function renderIndex(env, request, url) {
  const s = await getSettings(env);
  const tpl = await template(env, request); if (!tpl) return null;
  const tag = (url.searchParams.get("tag") || "").trim();
  let posts = await livePosts(env, 100);
  const allTags = [...new Set(posts.flatMap(tagsOf))].sort();
  if (tag) posts = posts.filter((p) => tagsOf(p).map((t) => t.toLowerCase()).includes(tag.toLowerCase()));
  const title = "Real Estate Blogs & Property Insights | AMARA ONE";
  const desc = "Read the latest real estate insights, home buying guides, property trends and residential lifestyle updates from AMARA ONE by Sandhatri Group, Mangalagiri.";
  const content = `<section class="hero hero--page blog-hero"><div class="container hero__content">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><span>Journal</span></nav>
  <p class="eyebrow eyebrow--light">Journal</p>
  <h1 class="display-1">${esc(s.blog_title || "The AMARA ONE Journal")}</h1>
  <p class="hero__lead">${esc(desc)}</p></div></section>
<section class="section blog-list"><div class="container">
  ${allTags.length ? `<div class="blog-tags"><a href="/blog/" class="${tag ? "" : "is-on"}">All</a>${allTags.map((t) => `<a href="/blog/?tag=${encodeURIComponent(t)}" class="${t.toLowerCase() === tag.toLowerCase() ? "is-on" : ""}">${esc(t)}</a>`).join("")}</div>` : ""}
  ${posts.length ? `<div class="blog-grid">${posts.map(card).join("")}</div>` : `<p class="blog-empty">No articles yet, check back soon.</p>`}
</div></section>`;
  const meta = { canonical: undefined, noCrumbs: false, robots: tag ? "noindex,follow" : undefined };
  return { html: html(fill(tpl, title, desc, content)), meta, path: "/blog" };
}

export async function renderPost(env, request, slug) {
  const p = await env.DB.prepare("SELECT * FROM posts WHERE slug = ?").bind(slug).first();
  const isAdmin = request.__admin;
  if (!p || (!isAdmin && !(p.status === "published" && p.published_at <= now()))) return null;
  const s = await getSettings(env);
  const tpl = await template(env, request); if (!tpl) return null;
  const base = (s.site_url || new URL(request.url).origin).replace(/\/+$/, "");
  const title = p.seo_title || p.title;
  const desc = p.seo_description || excerptOf(p);
  const rel = (await livePosts(env, 20)).filter((x) => x.id !== p.id).slice(0, 3);
  const tags = tagsOf(p);
  const content = `<section class="hero hero--page blog-hero blog-hero--post"><div class="container hero__content">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/blog/">Journal</a><span>/</span><span>${esc(p.title.slice(0, 40))}</span></nav>
  <p class="eyebrow eyebrow--light">${esc(tags[0] || "Journal")}</p>
  <h1 class="display-1">${esc(p.title)}</h1>
  <p class="hero__lead">${esc(excerptOf(p))}</p>
  <p class="blog-byline"><span>${esc(p.author || s.blog_author || "Sandhatri Group")}</span><i></i><time datetime="${iso(p.published_at || p.updated_at)}">${fmt(p.published_at || p.updated_at)}</time><i></i><span>${readMins(p.body)} min read</span></p></div></section>
<article class="section blog-article"><div class="container blog-article__wrap">
  ${p.cover ? `<figure class="blog-cover"><img src="${esc(p.cover)}" alt="${esc(p.cover_alt || p.title)}"></figure>` : ""}
  <div class="prose">${sanitize(p.body)}</div>
  <footer class="blog-foot">${tags.length ? `<div class="blog-tags">${tags.map((t) => `<a href="/blog/?tag=${encodeURIComponent(t)}">${esc(t)}</a>`).join("")}</div>` : ""}
  <a class="btn btn--gold" href="/contact/#enquiry">Contact us <span class="btn__arrow">↗</span></a></footer>
  <div class="blog-cta"><div><h2>Have a question about AMARA ONE?</h2><p>Speak with our team, or book a private visit to see the model flat.</p></div><a class="btn btn--light" href="/contact/">Contact us <span class="btn__arrow">↗</span></a></div>
</div></article>
${rel.length ? `<section class="section blog-related"><div class="container"><h2 class="display-2">Keep <em>reading.</em></h2><div class="blog-grid">${rel.map(card).join("")}</div></div></section>` : ""}`;
  const url = `${base}/blog/${p.slug}/`;
  const jsonld = [{
    "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: desc, mainEntityOfPage: url,
    image: p.cover ? [p.cover.startsWith("http") ? p.cover : base + p.cover] : undefined,
    datePublished: iso(p.published_at || p.updated_at), dateModified: iso(p.updated_at || p.published_at),
    author: { "@type": "Person", name: p.author || s.blog_author || "Sandhatri Group" },
    publisher: { "@type": "Organization", name: s.org_name || s.site_name || "Sandhatri Amara One" },
  }, { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: base + "/" },
    { "@type": "ListItem", position: 2, name: "Journal", item: base + "/blog/" },
    { "@type": "ListItem", position: 3, name: p.title, item: url }] }];
  // FAQPage structured data from the "Frequently asked questions" section of the article
  const faqPart = (p.body || "").split(/<h2[^>]*>\s*Frequently asked questions\s*<\/h2>/i)[1] || "";
  const faq = [...faqPart.split(/<h2/i)[0].matchAll(/<h3[^>]*>(.*?)<\/h3>\s*<p[^>]*>(.*?)<\/p>/gis)].map((m) => ({ "@type": "Question", name: textOf(m[1]), acceptedAnswer: { "@type": "Answer", text: textOf(m[2]) } }));
  if (faq.length >= 2) jsonld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq });
  const meta = {
    title: undefined, description: desc, canonical: p.canonical || url, ogType: "article", noCrumbs: true, jsonld,
    robots: p.noindex || p.status !== "published" ? "noindex,follow" : undefined,
    ogImage: p.cover || undefined,
    ogExtra: { "article:published_time": iso(p.published_at || p.updated_at), "article:modified_time": iso(p.updated_at || p.published_at) },
  };
  return { html: html(fill(tpl, title, desc, content)), meta, path: "/blog/" + p.slug };
}

export async function rss(env, request) {
  const s = await getSettings(env);
  const base = (s.site_url || new URL(request.url).origin).replace(/\/+$/, "");
  const posts = await livePosts(env, 30);
  const items = posts.map((p) => `<item><title>${esc(p.title)}</title><link>${base}/blog/${esc(p.slug)}/</link><guid isPermaLink="true">${base}/blog/${esc(p.slug)}/</guid><pubDate>${new Date(p.published_at * 1000).toUTCString()}</pubDate><description>${esc(excerptOf(p))}</description></item>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(s.blog_title || "Journal")}</title><link>${base}/blog/</link><description>${esc(s.blog_description || "")}</description>${items}</channel></rss>`, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=600" } });
}
