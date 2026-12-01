// Password login with a signed, HttpOnly session cookie. The password lives in the ADMIN_PASSWORD secret (never in the repo).
const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const secretOf = (env) => env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

export const configured = (env) => !!(env.ADMIN_PASSWORD && env.ADMIN_PASSWORD.length >= 8);
export async function checkPassword(env, pw) {
  if (!configured(env)) return false;
  // compare MACs so length differences don't leak
  return same(await hmac("pw", String(pw)), await hmac("pw", env.ADMIN_PASSWORD));
}
export async function makeSession(env) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 86400;
  return `${exp}.${await hmac(secretOf(env), "s:" + exp)}`;
}
export async function isAuthed(request, env) {
  if (!configured(env)) return false;
  const m = /(?:^|;\s*)amara_admin=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return false;
  const [exp, sig] = m[1].split(".");
  if (!exp || !sig || +exp < Date.now() / 1000) return false;
  return same(sig, await hmac(secretOf(env), "s:" + exp));
}
export const cookie = (token, secure, maxAge = 7 * 86400) => `amara_admin=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
