#!/usr/bin/env python3
"""Local preview with the same URL handling as production (Cloudflare "auto-trailing-slash"):
/about -> about.html, /gallery/gallery -> gallery/gallery.html, /gallery/ -> gallery/index.html,
unknown paths -> 404.html.

Usage: python3 serve.py [port]   (default 8090)
"""
import http.server, os, sys
from functools import partial

ROOT = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        path, sep, query = self.path.partition("?")
        local = os.path.join(ROOT, path.lstrip("/"))
        if os.path.isdir(local) and not path.endswith("/") and os.path.exists(local + ".html"):
            self.path = path + ".html" + sep + query          # /gallery -> gallery.html
        elif not os.path.exists(local) and os.path.exists(local.rstrip("/") + ".html"):
            self.path = path.rstrip("/") + ".html" + sep + query  # /about -> about.html
        elif not os.path.exists(local):
            body = open(os.path.join(ROOT, "404.html"), "rb").read()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            from io import BytesIO
            return BytesIO(body)
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
    http.server.ThreadingHTTPServer(("", port), partial(Handler, directory=ROOT)).serve_forever()
