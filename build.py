#!/usr/bin/env python3
"""Assemble src/pages/*.html into the site root, expanding <!-- @include name --> from src/partials/.

Usage: python3 build.py [--force]

Model Flat (interior.html) is a live Framer export, not build output, so any page whose
current output is a Framer export is skipped unless --force is given.
"""
import json
import re
import sys
import time
from pathlib import Path

root = Path(__file__).parent
partials = {p.stem: p.read_text() for p in (root / "src/partials").glob("*.html")}

def absolutize(html):
    # root-absolute, keeping ".html" so links also work on a plain static server (python -m http.server)
    html = re.sub(r'href="index\.html(#[^"]*)?"', lambda m: 'href="/' + (m.group(1) or "") + '"', html)
    html = re.sub(r'href="((?:gallery/)?\w+\.html(?:#[^"]*)?)"', r'href="/\1"', html)
    html = html.replace('src="assets/', 'src="/assets/')
    html = html.replace('href="blog/', 'href="/blog/')  # relative blog links 404 from any subfolder page
    return html

def clean_links(html):
    """Folder-style clean URLs that work on ANY static server:
    href="about.html#x" -> "/about/#x", index.html -> "/", gallery/index.html -> "/gallery/"."""
    def f(m):
        path, frag = m.group(1), m.group(2) or ""
        if path == "index": url = "/"
        elif path.endswith("/index"): url = "/" + path[:-5]
        else: url = "/" + path + "/"
        return 'href="' + url + frag + '"'
    html = re.sub(r'href="/?((?:[\w-]+/)*[\w-]+)\.html(#[^"]*)?"', f, html)
    return re.sub(r'(content="0; url=)/?([\w/-]+)\.html"', r'\1/\2/"', html)


try:
    from PIL import Image as _Image
except ImportError:  # srcset generation needs Pillow; builds still work without it
    _Image = None
_dims = {}
def _img_dims(path):
    if path not in _dims:
        try:
            with _Image.open(root / path.lstrip("/")) as im: _dims[path] = im.size
        except Exception: _dims[path] = None
    return _dims[path]

def optimize_imgs(html):
    """Responsive images: add srcset/sizes (720w mobile variant + full) and width/height so layout never shifts."""
    if _Image is None: return html
    def f(m):
        tag = m.group(0)
        s = re.search(r'\ssrc="(/?assets/img/([\w-]+)\.webp)"', tag)
        if not s or "-m.webp" in s.group(1) or "loader" in tag or "data-no-srcset" in tag: return tag
        src = "/" + s.group(1).lstrip("/")
        d = _img_dims(src)
        if not d: return tag
        extra = ""
        mpath = src.replace(".webp", "-m.webp")
        md = _img_dims(mpath)
        if md and "srcset=" not in tag:
            extra += f' srcset="{mpath} {md[0]}w, {src} {d[0]}w" sizes="(max-width: 760px) 100vw, 50vw"'
        if "width=" not in tag: extra += f' width="{d[0]}" height="{d[1]}"'
        if "decoding=" not in tag: extra += ' decoding="async"'
        return tag[:-1].rstrip("/").rstrip() + extra + ">" if extra else tag
    html = re.sub(r"<img\b[^>]*>", f, html)
    # Off-screen images are fetched by a small IntersectionObserver (main.js) so they never compete with the first paint.
    PH = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
    def lazy(m):
        tag = m.group(0)
        if 'loading="lazy"' not in tag or "data-lazy-src" in tag or "loader" in tag: return tag
        wh = re.search(r'\swidth="(\d+)"\s+height="(\d+)"', tag)
        if wh:  # reserve the exact box while the real picture is still on its way
            ar = f"aspect-ratio:{wh.group(1)}/{wh.group(2)}"
            tag = re.sub(r'\sstyle="([^"]*)"', lambda s: f' style="{s.group(1)};{ar}"', tag) if ' style="' in tag else tag.replace("<img", f'<img style="{ar}"', 1)
        tag = re.sub(r'\ssrcset="', ' data-lazy-srcset="', tag)
        tag = re.sub(r'\ssrc="([^"]+)"', lambda s: f' src="{PH}" data-lazy-src="{s.group(1)}"', tag, count=1)
        return tag
    return re.sub(r"<img\b[^>]*>", lazy, html)


import shutil, subprocess
def minify_assets():
    """Write *.min.css / *.min.js next to the sources (sources stay readable); pages reference the minified files."""
    if not shutil.which("npx"): return
    files = [str(f) for f in sorted((root / "assets/js").glob("*.js")) + [root / "assets/css/style.css", root / "assets/css/shell.css"] if ".min." not in f.name]
    for f in files:
        ext = "css" if f.endswith(".css") else "js"
        out = f[: -len(ext)] + "min." + ext
        r = subprocess.run(["npx", "--yes", "esbuild@0.24.2", f, "--minify", "--log-level=error", "--outfile=" + out], capture_output=True, text=True)
        if r.returncode: print("minify failed", f, r.stderr[:200])

def use_min(html):
    def f(m):
        path = m.group(1).lstrip("/")
        mp = path[:-3] + ".min.js" if path.endswith(".js") else path[:-4] + ".min.css"
        return m.group(0).replace(path, mp) if (root / mp).exists() else m.group(0)
    html = re.sub(r'(/assets/js/[\w-]+)\.js(\?v=\d+)(?=[,"])', lambda m: m.group(1) + (".min.js" if (root / (m.group(1)[1:] + ".min.js")).exists() else ".js") + m.group(2), html)
    return re.sub(r'(?:src|href)="(/?assets/(?:js|css)/[\w-]+\.(?:js|css))(?:\?v=[^"]*)?"', f, html)

def _split_rules(css):
    """Yield (selector, body, media_or_None) for top-level and one-level @media rules."""
    out, i, n = [], 0, len(css)
    def block(start):
        depth, j = 0, start
        while j < n:
            if css[j] == "{": depth += 1
            elif css[j] == "}":
                depth -= 1
                if depth == 0: return j
            j += 1
        return n
    while i < n:
        css_i = css[i:]
        m = re.match(r"\s*(/\*.*?\*/)", css_i, re.S)
        if m: i += m.end(); continue
        m = re.match(r"\s*([^{};]+)\{", css_i)
        if not m: break
        sel, open_at = m.group(1).strip(), i + m.end() - 1
        end = block(open_at)
        inner = css[open_at + 1:end]
        if sel.startswith("@media"):
            for s2, b2, _ in _split_rules(inner): out.append((s2, b2, sel))
        elif sel.startswith("@"):
            out.append((sel, inner, "@raw"))
        else:
            out.append((sel, inner, None))
        i = end + 1
    return out


def critical_css():
    """CSS the intro loader needs, inlined in <head> so the very first paint does not wait for the full stylesheet."""
    css = (root / "assets/css/style.css").read_text()
    rules = _split_rules(css)
    out, cur = [], None
    for sel, body, media in rules:
        if media == "@raw": continue
        keep = sel in (":root",) or sel.startswith("*") or "loader" in sel or "is-loading" in sel
        if not keep: continue
        if media != cur:
            if cur: out.append("}")
            if media: out.append(media + "{")
            cur = media
        out.append(sel + "{" + body + "}")
    if cur: out.append("}")
    out.append("body{margin:0}html.is-loading body>*:not(#amara-loader){visibility:hidden}")  # nothing shifts while the stylesheet is still arriving
    raw = "\n".join(out).replace("../img/", "/assets/img/")  # the stylesheet lives in /assets/css, the inline copy in the page
    if shutil.which("npx"):
        r = subprocess.run(["npx", "--yes", "esbuild@0.24.2", "--minify", "--loader=css"], input=raw, capture_output=True, text=True)
        if r.returncode == 0: raw = r.stdout
    return raw.replace("{{", "{ {")  # keep the template engine away from the CSS

VERSION = time.strftime("%Y%m%d%H%M%S")  # cache-busting for css/js
OUTPUTS = []
PAGES = []
CRITICAL = ""  # feeds admin/pages.json (used by the Worker + admin panel)

CRITICAL = critical_css()
for page in sorted((root / "src/pages").glob("*.html")):
    html = page.read_text()
    meta = {"page": page.stem, "scripts": "", "v": VERSION, "critical_css": CRITICAL}
    meta.update(re.findall(r"<!-- @(\w+): (.*?) -->\n", html))
    html = re.sub(r"<!-- @\w+: .*? -->\n", "", html)
    while "<!-- @include" in html:  # partials may include other partials
        html = re.sub(r"<!-- @include (\w+) -->", lambda m: partials[m.group(1)], html)
    for _ in range(2):  # meta values may themselves contain {{v}}
        for k, v in meta.items():
            html = html.replace("{{" + k + "}}", v)
    default_out = "index.html" if page.stem == "index" else f"{page.stem}/index.html"
    outs = [o.strip() for o in meta.get("out", default_out).split(",")]
    for o in outs:
        out = root / o
        text = html
        if "/" in o:  # page lives in a subfolder: make every link/asset root-absolute
            text = absolutize(text).replace('="assets/', '="/assets/')  # every attribute: src, href, poster, data-desktop, data-mobile …
        text = optimize_imgs(clean_links(text))
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text)
        OUTPUTS.append(out)
        print("built", o)
        if page.stem not in ("blog-template", "gallery") and "http-equiv=\"refresh\"" not in html:
            ttl = re.search(r"<title>(.*?)</title>", text, re.S)
            dsc = re.search(r'<meta name="description" content="(.*?)">', text, re.S)
            url_path = "/" if o == "index.html" else "/" + o[: -len("/index.html")] + "/"
            PAGES.append({"path": url_path, "_text": text, "file": o, "title": ttl.group(1).strip() if ttl else "", "description": dsc.group(1).strip() if dsc else ""})


# ---------------------------------------------------------------------------
# Shared shell: the same header + footer on pages that are NOT built from src/
# (Gallery, Model Flat). Generated from the same partials and the same CSS rules
# as Home, so the navbar/footer can never drift apart.
#   assets/css/shell.css       <- filtered copy of the header/footer/button rules in style.css
#   assets/js/shell-markup.js  <- header + footer markup (root-absolute links)
# ---------------------------------------------------------------------------
KEEP = (".site-header", ".brand", ".nav", ".phone-link", ".menu-toggle", ".mobile-menu", ".btn", ".link-arrow",
        ".footer", ".eyebrow", ".display-2", ".container", ".to-top", ".built-by", ".shell")

def build_shell():
    rules = _split_rules((root / "assets/css/style.css").read_text())
    keyframes = [r for r in rules if r[2] == "@raw"]
    used = {}
    out = []
    for sel, body, media in rules:
        if media == "@raw":
            continue
        if sel in (":root",):
            out.append((":host", body, None)); continue
        if sel.startswith("*"):
            out.append((sel, body, None)); continue
        parts = [p.strip() for p in sel.split(",")]
        if not any(p.startswith(KEEP) or re.search(r"\s(?:%s)" % "|".join(re.escape(k) for k in KEEP), p) for p in parts):
            continue
        if re.search(r"\bbody\b|\.hero|\.location|\.enquiry|\.dark|\.sec-head|\.split|\.cta-card", sel) and not sel.startswith(KEEP):
            continue
        sel = re.sub(r"\.menu-open\b", ".shell.menu-open", sel)
        out.append((sel, body, media))
    css = ["/* GENERATED by build.py from assets/css/style.css — do not edit. */",
           ":host { display: contents; font-family: var(--f-body); color: var(--text); font-size: 16px; line-height: 1.65; -webkit-font-smoothing: antialiased; }",
           "a { color: inherit; text-decoration: none; } img { display: block; max-width: 100%; height: auto; } button { font: inherit; color: inherit; cursor: pointer; } ul, ol { padding: 0; list-style: none; } p, h2, h4 { margin: 0; font-weight: 400; }"]
    cur = None
    for sel, body, media in out:
        if media != cur:
            if cur: css.append("}")
            if media: css.append(media + " {")
            cur = media
        css.append(f"{sel} {{{body}}}")
    if cur: css.append("}")
    for sel, inner, _ in keyframes:
        if sel.startswith("@keyframes"): css.append(f"{sel} {{{inner}}}")
    (root / "assets/css/shell.css").write_text("\n".join(css) + "\n")

def expand(html):
    while "<!-- @include" in html:
        html = re.sub(r"<!-- @include (\w+) -->", lambda m: partials[m.group(1)], html)
    return html

def build_shell_markup():
    header = clean_links(absolutize(expand(partials["header"])))
    footer = clean_links(absolutize(re.search(r"<footer.*?</footer>", expand(partials["footer"]), re.S).group(0)))
    (root / "assets/js/shell-markup.js").write_text(
        "// GENERATED by build.py from src/partials/header.html and footer.html — do not edit.\n"
        "window.__AMARA_SHELL = " + json.dumps({"header": header, "footer": footer}, ensure_ascii=False) + ";\n")

(root / "admin").mkdir(exist_ok=True)
import hashlib
_lm_file = root / "admin/lastmod.json"
_lm = json.loads(_lm_file.read_text()) if _lm_file.exists() else {}
_today = time.strftime("%Y-%m-%d")
for _p in PAGES:  # lastmod only moves when the page's real content changes (cache busting query strings are ignored)
    _h = hashlib.sha1(re.sub(r"\?v=\d+", "", _p.pop("_text")).encode()).hexdigest()
    _e = _lm.get(_p["path"])
    if not _e or _e["hash"] != _h: _e = _lm[_p["path"]] = {"hash": _h, "date": _today}
    _p["lastmod"] = _e["date"]
_lm_file.write_text(json.dumps(_lm, indent=1))
(root / "admin/pages.json").write_text(json.dumps(PAGES, indent=1))
print("wrote admin/pages.json (%d pages)" % len(PAGES))
build_shell()
build_shell_markup()
print("built shell.css + shell-markup.js")

# Minified copies of CSS/JS, then point every built page at them (404.html is hand-written but shares the shell scripts).
minify_assets()
for f in OUTPUTS + [root / "404.html"]:
    t = f.read_text(); n = use_min(t)
    if n != t: f.write_text(n)
print("minified assets and rewired pages")
