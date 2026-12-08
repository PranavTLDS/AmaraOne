// SEO + content injection for every HTML page, done at the edge with HTMLRewriter.
import { getSettings, siteData, cached, esc, normPath } from "./db.js";

export const getSeoMap = async (env) => (await siteData(env)).seo;
export const getContent = async (env, path) => (await siteData(env)).content.get(path) || new Map();
export const getPagesList = (env, request) => cached("pages", 60000, async () => {
  try {
    const r = await env.ASSETS.fetch(new URL("/admin/pages.json", request.url));
    return r.ok ? await r.json() : [];
  } catch { return []; }
});

const abs = (base, u) => !u ? "" : /^(https?:)?\/\//.test(u) ? u : u.startsWith("/") ? base + u : base + "/" + u;
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const jsonScript = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const attr = (s) => esc(s);

function orgSchema(s, base) {
  const o = { "@context": "https://schema.org", "@type": s.org_type || "Organization", name: s.org_name || s.site_name || "Sandhatri Amara One", url: base + "/" };
  if (s.org_logo) o.logo = abs(base, s.org_logo);
  if (s.default_og_image) o.image = abs(base, s.default_og_image);
  if (s.org_phone) o.telephone = s.org_phone;
  if (s.org_email) o.email = s.org_email;
  if (s.org_street || s.org_locality) o.address = { "@type": "PostalAddress", streetAddress: s.org_street || undefined, addressLocality: s.org_locality || undefined, addressRegion: s.org_region || undefined, postalCode: s.org_postal || undefined, addressCountry: s.org_country || "IN" };
  if (s.org_lat && s.org_lng) o.geo = { "@type": "GeoCoordinates", latitude: +s.org_lat, longitude: +s.org_lng };
  const same = (s.org_same_as || "").split(/[\s,]+/).filter((x) => /^https?:\/\//.test(x));
  if (same.length) o.sameAs = same;
  return o;
}

export function buildHead(c) {
  const { s, base } = c;
  const L = [];
  if (c.desc) L.push(`<meta name="description" content="${attr(c.desc)}">`);
  if (c.robots) L.push(`<meta name="robots" content="${attr(c.robots)}">`);
  if (c.keywords) L.push(`<meta name="keywords" content="${attr(c.keywords)}">`);
  if (c.canonical) L.push(`<link rel="canonical" href="${attr(c.canonical)}">`);
  L.push(`<meta property="og:site_name" content="${attr(s.site_name || "Sandhatri Amara One")}">`);
  L.push(`<meta property="og:type" content="${attr(c.ogType || "website")}">`);
  L.push(`<meta property="og:title" content="${attr(c.ogTitle)}">`);
  if (c.ogDesc) L.push(`<meta property="og:description" content="${attr(c.ogDesc)}">`);
  if (c.canonical) L.push(`<meta property="og:url" content="${attr(c.canonical)}">`);
  if (c.ogImage) L.push(`<meta property="og:image" content="${attr(c.ogImage)}">`);
  for (const [k, v] of Object.entries(c.ogExtra || {})) L.push(`<meta property="${k}" content="${attr(v)}">`);
  L.push(`<meta name="twitter:card" content="${c.ogImage ? "summary_large_image" : "summary"}">`);
  L.push(`<meta name="twitter:title" content="${attr(c.ogTitle)}">`);
  if (c.ogDesc) L.push(`<meta name="twitter:description" content="${attr(c.ogDesc)}">`);
  if (c.ogImage) L.push(`<meta name="twitter:image" content="${attr(c.ogImage)}">`);
  if (s.twitter_handle) L.push(`<meta name="twitter:site" content="${attr(s.twitter_handle.startsWith("@") ? s.twitter_handle : "@" + s.twitter_handle)}">`);
  if (s.gsc_verification) L.push(`<meta name="google-site-verification" content="${attr(s.gsc_verification)}">`);
  if (s.bing_verification) L.push(`<meta name="msvalidate.01" content="${attr(s.bing_verification)}">`);
  L.push(`<link rel="alternate" type="application/rss+xml" title="${attr(s.blog_title || "Journal")}" href="/rss.xml">`);
  const ld = [...(c.jsonld || [])];
  const AREA = { "/mangalagiri": "Mangalagiri", "/vijayawada": "Vijayawada", "/guntur": "Guntur" }[c.path.replace(/\/$/, "")];
  if (AREA) ld.push({ ...orgSchema(s, base), areaServed: { "@type": "City", name: AREA }, description: "Real estate developer of AMARA ONE luxury flats on Haailand Road, Mangalagiri, for buyers in " + AREA + "." });
  if (c.path === "/") { ld.push(orgSchema(s, base)); ld.push({ "@context": "https://schema.org", "@type": "WebSite", name: s.site_name || "Sandhatri Amara One", url: base + "/" }); }
  else if (!c.noCrumbs) ld.push({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: base + "/" }, { "@type": "ListItem", position: 2, name: (c.title || "").split(/\s[—|-]\s/)[0], item: c.canonical || base + c.path }] });
  if (c.customSchema) { try { const j = JSON.parse(c.customSchema); (Array.isArray(j) ? j : [j]).forEach((x) => ld.push(x)); } catch {} }
  ld.forEach((o) => L.push(jsonScript(o)));
  if (/^GTM-[A-Z0-9]+$/.test(s.gtm_id || "")) L.push(`<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${s.gtm_id}');</script>`);
  if (/^G-[A-Z0-9]+$/.test(s.ga4_id || "")) L.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${s.ga4_id}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${s.ga4_id}');</script>`);
  if (s.head_html) L.push(s.head_html);
  return L.join("\n  ");
}

/**
 * Rewrites an HTML response.
 * opts: { path, meta (overrides, used by blog), edit (annotate + editor), src (annotate only, returned as text) }
 */
export async function transformPage(res, env, request, opts) {
  const url = new URL(request.url);
  const path = normPath(opts.path);
  const [s, seoMap, content] = await Promise.all([getSettings(env), getSeoMap(env), getContent(env, path)]);
  const seo = seoMap.get(path) || {};
  const m = opts.meta || {};
  const base = (s.site_url || url.origin).replace(/\/+$/, "");
  const cap = { title: "", desc: "", ogImage: "" };
  const forceTitle = m.title || seo.title || "";
  const annotate = opts.edit || opts.src;
  const useContent = content.size > 0;

  const rw = new HTMLRewriter()
    .on("title", {
      element(el) { if (forceTitle) el.setInnerContent(forceTitle); },
      text(t) { if (!forceTitle) cap.title += t.text; },
    })
    .on('meta[name="description"]', { element(el) { cap.desc = el.getAttribute("content") || ""; el.remove(); } })
    .on('meta[property="og:image"]', { element(el) { cap.ogImage = el.getAttribute("content") || ""; el.remove(); } })
    .on('meta[property^="og:"], meta[name^="twitter:"], meta[name="robots"], meta[name="keywords"], link[rel="canonical"]', { element(el) { el.remove(); } })
    .on("head", {
      element(el) {
        if (annotate) el.prepend('<script>try{sessionStorage.setItem("amara_entered","1")}catch(e){}</script>', { html: true });
        el.onEndTag((end) => {
          const title = forceTitle || cap.title.trim();
          const desc = m.description || seo.description || cap.desc;
          const img = abs(base, m.ogImage || seo.og_image || s.default_og_image || cap.ogImage);
          const robots = m.robots ?? seo.robots ?? "";
          end.before(buildHead({
            s, base, path, title, desc, robots,
            keywords: seo.keywords || "",
            canonical: m.canonical || seo.canonical || base + (path === "/" ? "/" : path + "/"),
            ogTitle: m.ogTitle || seo.og_title || title,
            ogDesc: m.ogDesc || seo.og_description || desc,
            ogImage: img, ogType: m.ogType, ogExtra: m.ogExtra, jsonld: m.jsonld, noCrumbs: m.noCrumbs,
            customSchema: seo.schema_json,
          }), { html: true });
        });
      },
    });

  if (useContent || annotate || opts.needBody) {
    let stack = [];
    rw.on("body", {
      element(el) {
        stack = [{ path: "body", counts: {} }];
        el.onEndTag((end) => {
          let extra = "";
          if (!annotate) {
            if (/^GTM-[A-Z0-9]+$/.test(s.gtm_id || "")) extra += `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${s.gtm_id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`;
            if (s.body_html) extra += s.body_html;
          } else if (opts.edit) extra += '<script src="/admin/editor.js" defer></script>';
          if (extra) end.before(extra, { html: true });
        });
      },
    }).on("body *", {
      element(el) {
        const tag = el.tagName;
        const parent = stack[stack.length - 1];
        if (!parent) return;
        const n = (parent.counts[tag] = (parent.counts[tag] || 0) + 1);
        const p = parent.path + ">" + tag + ":" + n;
        const node = { path: p, counts: {} };
        let pushed = false;
        if (!VOID.has(tag)) { try { el.onEndTag(() => { stack.pop(); }); stack.push(node); pushed = true; } catch {} }
        if (annotate) el.setAttribute("data-cep", p);
        const ov = content.get(p);
        if (ov) for (const o of ov) {
          if (o.kind === "text") el.setInnerContent(o.value ?? "");
          else if (o.kind === "html") el.setInnerContent(o.value ?? "", { html: true });
          else if (o.kind === "attr" && o.attr) {
            let a = o.attr; // images are lazy loaded from data-lazy-src / data-lazy-srcset
            if ((a === "src" || a === "srcset") && el.hasAttribute("data-lazy-" + a)) a = "data-lazy-" + a;
            if (o.value === null || o.value === "") el.removeAttribute(a); else el.setAttribute(a, o.value);
          }
          else if (o.kind === "remove") el.setAttribute("hidden", "").setAttribute("data-removed", "1");
        }
      },
    });
  } else {
    // Still inject GTM noscript / body scripts
    if (/^GTM-[A-Z0-9]+$/.test(s.gtm_id || "") || s.body_html) {
      rw.on("body", { element(el) { el.onEndTag((end) => {
        let extra = "";
        if (/^GTM-[A-Z0-9]+$/.test(s.gtm_id || "")) extra += `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${s.gtm_id}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>`;
        if (s.body_html) extra += s.body_html;
        end.before(extra, { html: true });
      }); } });
    }
  }
  const out = rw.transform(res);
  const h = new Headers(out.headers);
  h.delete("etag"); h.delete("content-length");
  h.set("cache-control", "public, max-age=0, must-revalidate");
  if (opts.src) h.set("content-type", "text/plain; charset=utf-8");
  if (annotate || m.robots?.includes("noindex")) h.set("x-robots-tag", "noindex");
  return new Response(out.body, { status: out.status, headers: h });
}
