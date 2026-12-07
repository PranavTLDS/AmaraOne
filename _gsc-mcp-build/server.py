"""Custom Google Search Console MCP server (no third party quota).

Talks directly to Google's official APIs with YOUR credentials:
  - Search Console API (searchanalytics, sitemaps, sites)
  - URL Inspection API (2,000 inspections/day/property, 600/min, Google's limit)
  - PageSpeed Insights API (optional own API key)

Auth (pick one):
  GSC_SERVICE_ACCOUNT_FILE=/path/key.json   (add the service account email as a user on the property)
  or OAuth desktop client: GSC_OAUTH_CLIENT_FILE=/path/client_secret.json
     (first run opens a browser; token is cached in GSC_TOKEN_FILE, default ~/.gsc-mcp-token.json)
Optional: PSI_API_KEY=...
"""
import json
import os
import time
from datetime import date, timedelta
from urllib.parse import urlparse

import requests
from google.auth.transport.requests import AuthorizedSession, Request
from mcp.server.fastmcp import FastMCP

SCOPES = ["https://www.googleapis.com/auth/webmasters"]
API = "https://www.googleapis.com/webmasters/v3"
INSPECT = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect"

mcp = FastMCP("gsc-unlimited")
_session = None


def session() -> AuthorizedSession:
    global _session
    if _session:
        return _session
    sa = os.environ.get("GSC_SERVICE_ACCOUNT_FILE")
    if sa:
        from google.oauth2 import service_account
        creds = service_account.Credentials.from_service_account_file(sa, scopes=SCOPES)
    else:
        from google.oauth2.credentials import Credentials
        tok = os.path.expanduser(os.environ.get("GSC_TOKEN_FILE", "~/.gsc-mcp-token.json"))
        creds = None
        if os.path.exists(tok):
            creds = Credentials.from_authorized_user_file(tok, SCOPES)
        if not creds or not creds.valid:
            if creds and creds.refresh_token:
                creds.refresh(Request())
            else:
                from google_auth_oauthlib.flow import InstalledAppFlow
                cf = os.environ.get("GSC_OAUTH_CLIENT_FILE")
                if not cf:
                    raise RuntimeError("Set GSC_SERVICE_ACCOUNT_FILE or GSC_OAUTH_CLIENT_FILE")
                creds = InstalledAppFlow.from_client_secrets_file(cf, SCOPES).run_local_server(port=0)
            with open(tok, "w") as f:
                f.write(creds.to_json())
    _session = AuthorizedSession(creds)
    return _session


def _enc(site: str) -> str:
    from urllib.parse import quote
    return quote(site, safe="")


def _call(method: str, url: str, **kw):
    """Request with retry/backoff on 429 and 5xx."""
    for attempt in range(6):
        r = session().request(method, url, timeout=60, **kw)
        if r.status_code in (429, 500, 502, 503, 504):
            time.sleep(min(2 ** attempt, 30))
            continue
        if r.status_code >= 400:
            return {"error": r.status_code, "message": r.text[:800]}
        return r.json() if r.content else {"ok": True}
    return {"error": "retries_exhausted"}


@mcp.tool()
def list_sites() -> dict:
    """List all Search Console properties the credentials can access."""
    return _call("GET", f"{API}/sites")


@mcp.tool()
def search_analytics(site: str, start_date: str = "", end_date: str = "",
                     dimensions: list[str] = ["query"], row_limit: int = 1000,
                     search_type: str = "web", dimension_filters: list[dict] = [],
                     data_state: str = "final") -> dict:
    """Search Analytics. site like 'sc-domain:elevex.co.in' or 'https://elevex.co.in/'.
    Dates YYYY-MM-DD (default last 28 days ending 3 days ago). dimensions: query,page,country,device,date,searchAppearance.
    row_limit can exceed 25000; the tool pages automatically. dimension_filters: [{dimension,operator,expression}]."""
    end = end_date or (date.today() - timedelta(days=3)).isoformat()
    start = start_date or (date.fromisoformat(end) - timedelta(days=27)).isoformat()
    rows, start_row = [], 0
    while len(rows) < row_limit:
        body = {"startDate": start, "endDate": end, "dimensions": dimensions,
                "rowLimit": min(25000, row_limit - len(rows)), "startRow": start_row,
                "type": search_type, "dataState": data_state}
        if dimension_filters:
            body["dimensionFilterGroups"] = [{"groupType": "and", "filters": dimension_filters}]
        res = _call("POST", f"{API}/sites/{_enc(site)}/searchAnalytics/query", json=body)
        if "error" in res:
            return res
        batch = res.get("rows", [])
        rows += batch
        if len(batch) < body["rowLimit"]:
            break
        start_row += len(batch)
    return {"rows": rows, "count": len(rows), "start": start, "end": end}


@mcp.tool()
def inspect_url(site: str, url: str, language: str = "en-US") -> dict:
    """URL Inspection (index status, canonical, last crawl, robots, mobile, rich results)."""
    return _call("POST", INSPECT, json={"inspectionUrl": url, "siteUrl": site, "languageCode": language})


@mcp.tool()
def list_sitemaps(site: str) -> dict:
    """List sitemaps submitted for the property, with error/warning counts."""
    return _call("GET", f"{API}/sites/{_enc(site)}/sitemaps")


@mcp.tool()
def submit_sitemap(site: str, sitemap_url: str) -> dict:
    """Submit or resubmit a sitemap."""
    return _call("PUT", f"{API}/sites/{_enc(site)}/sitemaps/{_enc(sitemap_url)}")


@mcp.tool()
def delete_sitemap(site: str, sitemap_url: str) -> dict:
    """Remove a sitemap from Search Console."""
    return _call("DELETE", f"{API}/sites/{_enc(site)}/sitemaps/{_enc(sitemap_url)}")


@mcp.tool()
def index_report(site: str, sitemap_url: str = "", max_urls: int = 200, only_problems: bool = True) -> dict:
    """Index Watch replacement: inspect every URL in a sitemap (follows sitemap indexes) and
    report coverage state per URL. Respects Google's 2,000/day/property cap; run in chunks via max_urls."""
    import re
    def urls_from(sm, depth=0):
        t = requests.get(sm, timeout=30).text
        locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", t)
        if "<sitemapindex" in t and depth < 3:
            out = []
            for l in locs:
                out += urls_from(l, depth + 1)
            return out
        return locs
    sm = sitemap_url or (site.replace("sc-domain:", "https://") .rstrip("/") + "/sitemap_index.xml")
    urls = urls_from(sm)[:max_urls]
    results, summary = [], {}
    for u in urls:
        r = inspect_url(site, u)
        if "error" in r:
            results.append({"url": u, **r})
            if r["error"] == 429:
                break
            continue
        ix = r.get("inspectionResult", {}).get("indexStatusResult", {})
        state = ix.get("coverageState", "unknown")
        summary[state] = summary.get(state, 0) + 1
        row = {"url": u, "state": state, "verdict": ix.get("verdict"), "lastCrawl": ix.get("lastCrawlTime"),
               "googleCanonical": ix.get("googleCanonical"), "userCanonical": ix.get("userCanonical"),
               "robots": ix.get("robotsTxtState"), "indexing": ix.get("indexingState")}
        if not only_problems or ix.get("verdict") != "PASS":
            results.append(row)
        time.sleep(0.15)
    return {"inspected": len(urls), "summary": summary, "results": results}


@mcp.tool()
def page_speed(url: str, strategy: str = "mobile") -> dict:
    """PageSpeed Insights (Lighthouse + CrUX field data). Set PSI_API_KEY for a high quota."""
    p = {"url": url, "strategy": strategy, "category": ["performance", "seo", "accessibility", "best-practices"]}
    if os.environ.get("PSI_API_KEY"):
        p["key"] = os.environ["PSI_API_KEY"]
    r = requests.get("https://www.googleapis.com/pagespeedonline/v5/runPagespeed", params=p, timeout=120)
    if r.status_code >= 400:
        return {"error": r.status_code, "message": r.text[:500]}
    j = r.json()
    lh = j.get("lighthouseResult", {})
    au = lh.get("audits", {})
    return {"scores": {k: v.get("score") for k, v in lh.get("categories", {}).items()},
            "lab": {k: au.get(k, {}).get("displayValue") for k in
                    ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time",
                     "cumulative-layout-shift", "speed-index"]},
            "field": j.get("loadingExperience", {}).get("metrics")}


@mcp.tool()
def check_robots(url: str) -> dict:
    """Fetch robots.txt for a site and list declared sitemaps."""
    u = urlparse(url)
    t = requests.get(f"{u.scheme}://{u.netloc}/robots.txt", timeout=20)
    return {"status": t.status_code, "sitemaps": [l.split(":", 1)[1].strip() for l in t.text.splitlines()
                                                  if l.lower().startswith("sitemap:")], "body": t.text[:3000]}


if __name__ == "__main__":
    mcp.run()
