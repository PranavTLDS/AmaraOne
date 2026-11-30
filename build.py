#!/usr/bin/env python3
"""Assemble src/pages/*.html into the site root, expanding <!-- @include name --> from src/partials/.

Usage: python3 build.py [--force]

The live Home/About/Amenities/Model Flat/Contact pages are Framer exports, not
build output, so they are skipped unless --force is given.
"""
import re
import sys
from pathlib import Path

root = Path(__file__).parent
partials = {p.stem: p.read_text() for p in (root / "src/partials").glob("*.html")}

for page in sorted((root / "src/pages").glob("*.html")):
    html = page.read_text()
    meta = dict(re.findall(r"<!-- @(\w+): (.*?) -->\n", html))
    html = re.sub(r"<!-- @\w+: .*? -->\n", "", html)
    while "<!-- @include" in html:  # partials may include other partials
        html = re.sub(r"<!-- @include (\w+) -->", lambda m: partials[m.group(1)], html)
    for k, v in meta.items():
        html = html.replace("{{" + k + "}}", v)
    out = root / page.name
    if out.exists() and "Made in Framer" in out.read_text(errors="ignore") and "--force" not in sys.argv:
        print("skipped", page.name, "(live Framer export; pass --force to overwrite)")
        continue
    out.write_text(html)
    print("built", page.name)
