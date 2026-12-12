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

Push to `main`. In **Settings → Pages**, set *Build and deployment* source to
**GitHub Actions** (one-time setup).

## License

MIT. See [`LICENSE.md`](LICENSE.md).
