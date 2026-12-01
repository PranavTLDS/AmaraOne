// D1 schema, tiny cache and helpers. The schema is created on first request (idempotent), so deploys need no migration step.
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS seo_pages (path TEXT PRIMARY KEY, title TEXT, description TEXT, canonical TEXT, robots TEXT, og_title TEXT, og_description TEXT, og_image TEXT, keywords TEXT, schema_json TEXT, updated_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS redirects (id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT UNIQUE NOT NULL, target TEXT NOT NULL, code INTEGER DEFAULT 301, enabled INTEGER DEFAULT 1, hits INTEGER DEFAULT 0, note TEXT, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS content (id INTEGER PRIMARY KEY AUTOINCREMENT, path TEXT NOT NULL, selector TEXT NOT NULL, kind TEXT NOT NULL, attr TEXT DEFAULT '', value TEXT, label TEXT, updated_at INTEGER, UNIQUE(path, selector, kind, attr))`,
  `CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, title TEXT, excerpt TEXT, body TEXT, cover TEXT, cover_alt TEXT, author TEXT, tags TEXT, status TEXT DEFAULT 'draft', published_at INTEGER, updated_at INTEGER, seo_title TEXT, seo_description TEXT, canonical TEXT, noindex INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS media (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, mime TEXT, data TEXT, size INTEGER, alt TEXT, created_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS notfound (path TEXT PRIMARY KEY, hits INTEGER DEFAULT 1, last_seen INTEGER, referrer TEXT)`,
  `CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, action TEXT, detail TEXT)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (ip TEXT, ts INTEGER)`,
];
let ready = null;
export const ensureSchema = (env) => (ready ||= env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))).catch((e) => { ready = null; throw e; }));

export const now = () => Math.floor(Date.now() / 1000);

const cache = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.val;
  const val = await fn();
  cache.set(key, { val, exp: Date.now() + ttlMs });
  return val;
}
export const invalidate = async () => { cache.clear(); try { await caches.default.delete(CACHE_KEY); } catch {} };

export const SETTING_KEYS = ["site_name", "site_url", "default_og_image", "twitter_handle", "title_suffix", "org_name", "org_type", "org_phone", "org_email", "org_street", "org_locality", "org_region", "org_postal", "org_country", "org_lat", "org_lng", "org_logo", "org_same_as", "ga4_id", "gtm_id", "gsc_verification", "bing_verification", "head_html", "body_html", "robots_txt", "sitemap_exclude", "sitemap_extra", "blog_title", "blog_description", "blog_author"];
// Everything a public page needs, fetched in ONE database round trip and shared for ~1.5 s per isolate.
const readSiteData = (env) => env.DB.batch([
    env.DB.prepare("SELECT key, value FROM settings"),
    env.DB.prepare("SELECT * FROM seo_pages"),
    env.DB.prepare("SELECT id, source, target, code FROM redirects WHERE enabled = 1"),
    env.DB.prepare("SELECT path, selector, kind, attr, value, updated_at FROM content"),
  ]);
// A second, colo wide cache (Cache API) sits behind the per isolate one, so a cold isolate rarely has to wait for D1.
const CACHE_KEY = new Request("https://cache.amara.internal/site-data-v1");
const build = ([s, seo, red, con]) => {
  const content = new Map();
  for (const r of con) {
    const byPath = content.get(r.path) || content.set(r.path, new Map()).get(r.path);
    (byPath.get(r.selector) || byPath.set(r.selector, []).get(r.selector)).push(r);
  }
  return { settings: Object.fromEntries(s.map((r) => [r.key, r.value])), seo: new Map(seo.map((r) => [r.path, r])), redirects: red, content };
};
export const siteData = (env) => cached("site", 1500, async () => {
  try {
    const hit = await caches.default.match(CACHE_KEY);
    if (hit) return build(await hit.json());
  } catch {}
  let rows;
  try { rows = await readSiteData(env); }
  catch (e) { await ensureSchema(env); rows = await readSiteData(env); } // first ever request: create the tables, then retry
  const raw = rows.map((r) => r.results);
  try { await caches.default.put(CACHE_KEY, new Response(JSON.stringify(raw), { headers: { "cache-control": "max-age=3" } })); } catch {}
  return build(raw);
});
export const getSettings = async (env) => (await siteData(env)).settings;
export async function logAudit(env, action, detail = "") {
  try { await env.DB.prepare("INSERT INTO audit (ts, action, detail) VALUES (?, ?, ?)").bind(now(), action, String(detail).slice(0, 300)).run(); } catch {}
}
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const normPath = (p) => { let x = (p || "/").split("?")[0].split("#")[0]; if (!x.startsWith("/")) x = "/" + x; x = x.replace(/\/{2,}/g, "/"); return x.length > 1 ? x.replace(/\/$/, "") : x; };
