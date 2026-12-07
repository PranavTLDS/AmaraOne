# gsc-unlimited: your own Search Console MCP

Calls Google's official APIs directly with your credentials. No third party plan or quota.

## One time setup (about 10 minutes, on your computer)
1. console.cloud.google.com: create a project, then enable **Google Search Console API** (and **PageSpeed Insights API** if you want page_speed).
2. Pick ONE way to sign in:
   - **Service account (easiest, no browser):** IAM and Admin > Service Accounts > create > Keys > Add key > JSON. Then in Search Console > Settings > Users and permissions, add the service account email as **Owner or Full user** on elevex.co.in.
   - **OAuth:** APIs and Services > Credentials > Create OAuth client ID > Desktop app > download JSON. First run opens a browser to sign in.
3. Optional: create an API key for PageSpeed and use it as PSI_API_KEY.

## Install
```bash
pip install "mcp<2" google-auth google-auth-oauthlib requests
```

## Connect to Claude Code
```bash
claude mcp add gsc -e GSC_SERVICE_ACCOUNT_FILE=/full/path/key.json -e PSI_API_KEY=yourkey -- python /full/path/server.py
```
(For OAuth use `-e GSC_OAUTH_CLIENT_FILE=/full/path/client_secret.json` instead.)

## Tools
list_sites, search_analytics (auto paging past 25,000 rows), inspect_url, index_report (whole sitemap, flags non indexed pages), list_sitemaps, submit_sitemap, delete_sitemap, page_speed, check_robots.

## Real limits (Google's, not ours)
Search Analytics ~1,200 queries/min. URL Inspection 2,000/day and 600/min per property, so index_report on 150 pages is fine; run big sites in chunks. Search Analytics data is limited to the last 16 months. Google does not offer an API to request indexing for normal pages, so that part stays manual in Search Console.
