import { cached, normPath } from "./db.js";

export const getRedirects = (env) => cached("redirects", 10000, async () => {
  const { results } = await env.DB.prepare("SELECT id, source, target, code FROM redirects WHERE enabled = 1").all();
  const exact = new Map(); const wild = [];
  for (const r of results) {
    if (r.source.endsWith("*")) wild.push({ ...r, prefix: r.source.slice(0, -1).toLowerCase() });
    else exact.set(normPath(r.source).toLowerCase(), r);
  }
  wild.sort((a, b) => b.prefix.length - a.prefix.length);
  return { exact, wild };
});

/** Returns {to, code, id} or null for a request path. */
export function matchRedirect(table, rawPath) {
  const path = normPath(rawPath).toLowerCase();
  let r = table.exact.get(path);
  if (r) return { to: r.target, code: r.code, id: r.id };
  const full = rawPath.toLowerCase();
  for (const w of table.wild) {
    if (full.startsWith(w.prefix) || path === w.prefix.replace(/\/$/, "")) {
      const rest = full.startsWith(w.prefix) ? rawPath.slice(w.prefix.length) : "";
      return { to: w.target.replace(/\$1|\*/g, rest), code: w.code, id: w.id };
    }
  }
  return null;
}

export function finalTarget(to, url) {
  const t = /^https?:\/\//.test(to) ? new URL(to) : new URL(to, url.origin);
  if (!t.search && url.search) t.search = url.search;
  return t.toString();
}
