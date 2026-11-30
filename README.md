# AMARA ONE — Sandhatri Group

Website for AMARA ONE (https://sandhatrigroup.com), served as static files by a Cloudflare Worker.
Every push to `main` deploys automatically (`.github/workflows/deploy.yml`).

## How the site is put together

| URL | File | What it is |
| --- | --- | --- |
| `/`, `/about`, `/amenities`, `/contact` | `index.html`, `about.html`, … | **Hand-built** from `src/` by `python3 build.py` (styles `assets/css/style.css`, scripts `assets/js/main.js`). About and Amenities share `assets/js/motion.js` (scroll animations, pinned/horizontal sections). Home also uses `assets/js/map.js` (satellite location map) and `assets/js/process.js` ("Our Process" timeline with the car). |
| `/interior` (Model Flat) | `interior.html` | **Framer export** (see below). `build.py` never overwrites it. It also loads `assets/js/interior-3d.js` + `assets/css/interior-3d.css`: a depth layer that tilts each photo in 3D (scroll + pointer) without changing any Framer component. |
| `/gallery/gallery` | `gallery/gallery.html` (`gallery/index.html` is an identical copy for `/gallery/`) | Hand-built page with inline styles; uses `assets/js/gallery.js` (the original reveal script). |
| `/gallery` | `gallery.html` | Redirects to `/gallery/gallery`. |
| any unknown URL | `404.html` | Not-found page. |

Fonts: Poppins (body) and DM Serif Display (headings) only.

**One header and footer everywhere.** Home, About, Amenities and Contact get them from `src/partials/header.html` / `footer.html`. Model Flat and Gallery load `assets/js/shell.js`, which mounts the same header and footer (in a shadow root, so page styles can't alter them) and hides the page's own. `assets/css/shell.css` and `assets/js/shell-markup.js` are **generated** by `python3 build.py` from those partials and `style.css` — edit the partials / `style.css`, then rebuild; never edit the generated files. If Model Flat is re-exported from Framer, re-add its two `<script src="/assets/js/shell…">` tags in `<head>`.

### Editing the Framer pages
Framer re-renders these pages in the browser from its hosted bundle, so **text edited directly in the HTML is overwritten** as soon as the page loads. Attributes (links, `alt`, `<title>`/meta tags) do stick.

- Proper fix for copy changes: edit the Framer project, re-export, and replace the HTML files (then re-apply the `framer-fixes.js` script tag and the `gallery/gallery.html` links — see below).
- Quick fixes: `assets/js/framer-fixes.js` patches page titles, phone/email links and a few typos after Framer has rendered. Add entries there.

Each Framer page has three custom additions in `<head>` that must be kept if the pages are re-exported:
1. `<script data-gallery-nav>` stops Framer's router from intercepting links to `gallery/gallery.html`.
2. `<script src="/assets/js/framer-fixes.js">`.
3. `<link rel="stylesheet" href="/assets/css/mobile.css">` (just before `</head>`): phone-layout fixes and navbar centring. Its selectors use the Framer class names of the current export, so re-check them after a re-export.

The Framer site (`15Ou9E49sTIfepKAj8CJf6`) must stay published: if it is deleted, these pages lose their scripts, images and form handling.

### `src/` and `build.py`
`src/pages/` + `src/partials/` are the source for Home, About, Amenities and Contact. Edit there, then run `python3 build.py`. It skips any page whose current output is a Framer export (Model Flat); `--force` would replace it with `src/pages/interior.html`.

## Preview locally

The pages link to extension-less URLs (`./about`, `/gallery/gallery`), which plain `python3 -m http.server` can't resolve (you get "File not found"). Use the bundled server, which mimics production routing:

```bash
python3 serve.py 8090
```

or Wrangler for the exact production setup:

```bash
npx wrangler@4 dev
```

## To do
- Social links (Instagram, LinkedIn, Facebook, X) in the footers are placeholders.
- Home page copy: the "Our Process" and "Gallery" sections reuse the amenities paragraph — fix in Framer.
