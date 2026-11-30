# AMARA ONE — Sandhatri Group

Website for AMARA ONE (https://sandhatrigroup.com), served as static files by a Cloudflare Worker.
Every push to `main` deploys automatically (`.github/workflows/deploy.yml`).

## How the site is put together

| URL | File | What it is |
| --- | --- | --- |
| `/`, `/about`, `/amenities`, `/interior`, `/contact` | `index.html`, `about.html`, … | **Framer exports.** They load their scripts, images and videos from `framerusercontent.com`, and the enquiry form submits through Framer. |
| `/gallery/gallery` | `gallery/gallery.html` (`gallery/index.html` is an identical copy for `/gallery/`) | Hand-built page. Uses `assets/img/` and `assets/js/main.js`. |
| `/gallery` | `gallery.html` | Redirects to `/gallery/gallery`. |
| any unknown URL | `404.html` | Not-found page. |

### Editing the Framer pages
Framer re-renders these pages in the browser from its hosted bundle, so **text edited directly in the HTML is overwritten** as soon as the page loads. Attributes (links, `alt`, `<title>`/meta tags) do stick.

- Proper fix for copy changes: edit the Framer project, re-export, and replace the HTML files (then re-apply the `framer-fixes.js` script tag and the `gallery/gallery.html` links — see below).
- Quick fixes: `assets/js/framer-fixes.js` patches page titles, phone/email links and a few typos after Framer has rendered. Add entries there.

Each Framer page has three custom additions in `<head>` that must be kept if the pages are re-exported:
1. `<script data-gallery-nav>` stops Framer's router from intercepting links to `gallery/gallery.html`.
2. `<script src="/assets/js/framer-fixes.js">`.
3. `<link rel="stylesheet" href="/assets/css/mobile.css">` (just before `</head>`): phone-layout fixes and navbar centring. Its selectors use the Framer class names of the current export, so re-check them after a re-export.
4. Home page only: `<script src="/assets/js/process-car.js" defer>`, "Our Process" timeline drawn as a road that fills smoothly on scroll (replaces Framer's line) with a car driving along it, on phone, tablet and desktop.

The Framer site (`15Ou9E49sTIfepKAj8CJf6`) must stay published: if it is deleted, these pages lose their scripts, images and form handling.

### `src/` and `build.py`
`src/` is an earlier hand-coded rebuild of the whole site (with `assets/css/style.css`). It is **not** what is live. `python3 build.py` only rebuilds `gallery.html` and skips the Framer pages; `--force` would replace the live pages with the `src/` versions.

## Preview locally

The Framer pages link to extension-less URLs (`./about`), so use Wrangler to get the same routing as production:

```bash
npx wrangler@4 dev
```

## To do
- Social links (Instagram, LinkedIn, Facebook, X) in the footers are placeholders.
- Home page copy: the "Our Process" and "Gallery" sections reuse the amenities paragraph — fix in Framer.
