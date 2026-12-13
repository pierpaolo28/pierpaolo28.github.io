# pierpaolo28.github.io

Source for **[ppiconsulting.dev](https://ppiconsulting.dev)**: Pier Paolo Ippolito's
personal site, blog and project archive.

Built with **Jekyll 4** and deployed to **GitHub Pages** by GitHub Actions (needed
because the site uses a custom plugin).

## Stack

| Layer        | Choice |
| ------------ | ------ |
| Generator    | Jekyll 4.3, kramdown (GFM), rouge |
| Plugins      | `jekyll-seo-tag`, `jekyll-sitemap`, `jekyll-feed`, `jekyll-redirect-from`, `jemoji`, plus `_plugins/editorial.rb` (Nokogiri) |
| Styles       | Dart Sass partials in `_sass/`, CSS custom-property tokens, light/dark themes |
| Scripts      | Vanilla ES modules: `assets/js/main.js`, `assets/js/chart.js` (home-page story chart, loaded on demand) |
| Fonts        | Self-hosted Newsreader (variable, roman + italic) and IBM Plex Mono in `assets/fonts/` |
| Deploy       | `.github/workflows/jekyll.yml` → GitHub Pages |

## Project layout

```
_config.yml            site settings, navigation, collections, defaults
_plugins/editorial.rb  build-time editorial pass (see below)
_layouts/              default · home · page · post · post_body · post_book
_includes/             head · header · footer · subscribe · share · comments · toc · …
_sass/                 fonts · tokens · base · layout · components · prose · code ·
                       article · story · pages · print
assets/css/main.scss   stylesheet entry
assets/js/             main.js (site behaviour), chart.js (home scrollytelling chart)
_posts/ _tips/         essays and short tips  → /blog/blogN/, /blog/tips/<slug>/
_work/                 projects               → /Projects/<name>.html
_publications/ _books/ publications & talks, book notes
blog/                  listing pages (writing, tips, publications, books, categories, tags)
about.md services.md products.md contact.md certifications.md
sw.js                  kill switch that unregisters the old site's service worker
```

### What `_plugins/editorial.rb` does

- **Generator:** computes each post's cover, dek, description and reading time,
  and builds `site.data.archive` (per-year/topic counts) for the home-page chart.
- **Post clean-up** (posts and tips): pulls the leading image out as the cover (with
  its caption), removes the title duplicated in the body, promotes a subtitle heading
  to the dek, and shifts headings so the body starts at `h2`.
- **Every page:** lazy-loads images and iframes, caps Medium CDN images at 1400px,
  wraps tables so they scroll, makes code blocks keyboard-focusable, adds
  `rel="noopener"` to links that open a new tab, and turns legacy "📝 Please Note"
  tables into `<aside class="note">`.
- **`isolate: true | slides`** (front matter): for raw Jupyter/reveal.js exports that
  carry global CSS. The export is written to `<page>-notebook.html` and embedded in a
  same-origin iframe that `main.js` resizes to fit its content (`slides` uses a fixed
  16:10 frame instead).

## Local development

### Docker (recommended, any CPU architecture)

```bash
docker compose up        # http://localhost:4000 with livereload
```

### Native

```bash
bundle install
bundle exec jekyll serve --livereload
```

Needs Ruby 3.1+ and Bundler. Run `JEKYLL_ENV=production bundle exec jekyll build`
to get a production build (analytics are only emitted in production).

## Writing

### Essay (`_posts/YYYY-MM-DD-slug.md`)

```yaml
---
title: "Article title"
date: 2026-12-01
categories: [Generative AI]   # first category picks the topic colour and related essays
permalink: blog/blog103/
math: true                    # optional: loads KaTeX
---
```

The cover, dek and description come from the body automatically: start the post
with an image (caption optional) and, if you want one, an italic subtitle line.
You can also set `dek:` and `description:` explicitly, or override the cover with
`cover: { src: /assets/img/posts/x.jpg, alt: "…", caption: "…" }`.

### Images in posts

Image-only paragraphs become figures. Large landscape images (≥ 1200px wide and
at least 1.2:1) automatically break out of the text column to a **wide** 72rem
frame; smaller ones stay at text width. Override per image with a kramdown class:

```markdown
![Alt text](/assets/img/posts/chart.png){: .wide}    <!-- or .full (edge to edge) / .narrow -->
```

Set `images: text` in front matter to switch the automatic rule off for a page.

The build reads true image sizes from `_data/image_dims.json` (also used for
`width`/`height` attributes, which prevents layout shift). **After adding a post
with new images, run:**

```bash
node script/image-dims.mjs          # measures only images not yet recorded
```

Legacy `cdn-images-1.medium.com` images are served from Medium's current CDN
(`miro.medium.com`) with a responsive `srcset`.

### Share previews (LinkedIn, X, Slack, WhatsApp…)

Every page has a 1200×630 share card in `assets/img/og/` showing its section,
title and cover (photos fill the panel; diagrams and slides are shown whole).
**After adding or retitling content, build once and render the new cards:**

```bash
bundle exec jekyll build && node script/og-cards.mjs   # needs Playwright
```

Only new or changed cards are rendered. Pages without a card fall back to their
cover, then to `assets/img/og-default.png`. Opt a page out with `og_card: false`.
The preview text comes from `description:`, else the dek or summary, else the
post's first paragraph.

### Pinned publications

Add `pinned: 1`, `pinned: 2`, … to a publication's front matter to keep it at the
top of Publications & Talks (and the home section) in that order.

### GitHub figures on the home page

The home story's last step and the "GitHub stars" fact read `_data/github.json`.
CI refreshes it before every build (and on a weekly schedule) using the workflow's
`GITHUB_TOKEN`; to refresh locally:

```bash
node script/github-stats.mjs   # uses $GITHUB_TOKEN if set, else public data
```

If the fetch fails, the committed file is kept; without it, the GitHub step is hidden.

### Search engines and AI agents

- **Metadata:** jekyll-seo-tag plus `_plugins/editorial.rb`, which caps descriptions at
  160 characters, drops the " | Pier Paolo Ippolito" title suffix when a title would be
  truncated, and disambiguates titles shared by two pages. Pages without `description:`
  use their `dek:`. `_includes/schema.html` adds Person (home, about) and breadcrumb
  structured data.
- **Moved pages:** keep old URLs alive with `redirect_from:` on the new page (or
  `redirect_to:` for entries that only point elsewhere). Never delete a published URL.
- **AI agents:** `/robots.txt` allows all crawlers; `/llms.txt` lists every article with a
  link to its Markdown copy (`/blog/x/index.md`, `/Projects/p.md`), generated at build
  time and linked from each page with `<link rel="alternate" type="text/markdown">`.

### Cookie consent

Nothing optional loads before the visitor chooses (EU ePrivacy/GDPR). Categories:
`analytics` (Google Analytics 4, consent mode with ads signals always denied) and
`embeds` (Disqus, Crisp, Buy Me a Coffee, YouTube/Spotify/X/LinkedIn). State lives in
`window.ppiConsent` (`_includes/consent-head.html`); the banner and settings dialog are
`_includes/consent.html` + `assets/js/consent.js`; the policy is `cookies.md`.

- To gate a new third-party script: `<script type="text/plain" data-consent="embeds" data-src="…">`.
- Spotify and LinkedIn iframes in posts are gated and YouTube iframes become click-to-play
  facades automatically.
- **Adding a service?** List it in `cookies.md` and the dialog, and bump `V` in
  `consent-head.html` so everyone is asked again.

### Favicons

The icon set in `assets/img/icons/` is generated by `script/favicons.mjs` from the
hand-drawn "P.P.I." logo in `assets/img/logo.svg` (paper on ink, strokes slightly
thickened; the 16px tab icon uses the logo's first "P." because the full mark is too
wide to read at that size). See the script header for rebuilding `favicon.ico` and
cache-busting.

### Tip (`_tips/Topic-Slug.md`)

Same front matter as an essay. Listed at `/blog/tips.html`, with its own feed at
`/feed/tips.xml`.

### Project (`_work/name.md`)

```yaml
---
title: "Project name"
date: 2024-01-01
tags: [AI, Streamlit]
featured-img: project-cover   # uses the _xs/_sm/_md/_lg variants in assets/img/posts/
img-type: png
summary: Short blurb shown under the title and on the Projects index.
github: https://github.com/pierpaolo28/repo   # optional
---
```

## Configuration

- **Analytics:** set `analytics.ga4` in `_config.yml` to a GA4 measurement ID
  (`G-XXXXXXX`). The old Universal Analytics property no longer collects data.
- **Newsletter:** `newsletter.action` and `newsletter.honeypot` (Mailchimp).
- **Comments:** Disqus (`disqus.shortname`). Loads only when a reader clicks.
- **Share image:** `assets/img/og-default.png` (1200×630) is the fallback;
  posts use their cover.

## Deploy

Push to `master`. In **Settings → Pages**, set *Build and deployment* source to
**GitHub Actions** (one-time setup).

## License

MIT. See [`LICENSE.md`](LICENSE.md).
