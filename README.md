<h1 align="center">ppiconsulting.dev</h1>

<p align="center">
  The personal website, blog and project archive of <strong>Pier Paolo Ippolito</strong>.<br>
  <a href="https://ppiconsulting.dev">Visit the site</a> ·
  <a href="https://ppiconsulting.dev/blog/">Writing</a> ·
  <a href="https://ppiconsulting.dev/work.html">Projects</a> ·
  <a href="https://ppiconsulting.dev/about/">About</a>
</p>

<p align="center">
  <a href="https://github.com/pierpaolo28/pierpaolo28.github.io/actions/workflows/jekyll.yml"><img alt="Build and deploy" src="https://github.com/pierpaolo28/pierpaolo28.github.io/actions/workflows/jekyll.yml/badge.svg"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/home-dark.jpg">
  <img alt="The ppiconsulting.dev home page: name, short bio, key figures and the archive chart." src=".github/readme/home-light.jpg">
</picture>

## What's here

More than a hundred essays and tips on data science, machine learning and generative AI,
along with projects, publications, talks and book notes. The home page tells the story of
the archive as you scroll: one dot per essay, regrouped by year and by topic, then the
GitHub contributions behind it, and finally a map of the places lived, studied and worked
in. Selected products, the latest writing and projects follow.

<img alt="The home page chart, with essays grouped by year and coloured by topic." src=".github/readme/home-story.jpg">

The site is built with [Jekyll](https://jekyllrb.com) and published to GitHub Pages
automatically whenever `master` changes.

---

## Run it locally

You need either **Docker**, or **Ruby 3.1+** with Bundler.

```bash
docker compose up                    # with Docker
bundle install && bundle exec jekyll serve --livereload   # without Docker
```

Then open <http://localhost:4000>. Pages reload as you edit.

Analytics only load in production builds, so local visits are never counted.

## Publishing something new

Every kind of content is a Markdown file in its own folder under `content/`. Copy a recent
file from the same folder, change the text, and push.

| To add a…           | Create a file in         | Example name                 | Appears at                    |
| ------------------- | ------------------------ | ---------------------------- | ----------------------------- |
| Essay               | `content/_posts/`        | `2026-12-20-My-New-Essay.md` | `/blog/blog103/` (set below)  |
| Tip                 | `content/_tips/`         | `My-Tip.md`                  | `/blog/tips/My-Tip/`          |
| Project             | `content/_work/`         | `my-project.md`              | `/Projects/my-project.html`   |
| Publication         | `content/_publications/` | `My-Paper.md`                | `/blog/publications/My-Paper/` |
| Book notes          | `content/_books/`        | `My-Book.md`                 | `/blog/books/My-Book/`        |

### An essay, start to finish

```yaml
---
title: "My new essay"
date: 2026-12-20
categories: [Generative AI]    # the first one sets the topic colour on the home chart
permalink: blog/blog103/       # next number in the series
---

![A short description of the image](/assets/img/posts/my-cover.jpg)

*An optional one-line subtitle in italics.*

The essay starts here…
```

That's all the front matter you need. The first image becomes the cover and the italic
line becomes the subtitle. The share preview text is taken from the opening paragraph.
Add `math: true` if the essay uses LaTeX.

### A project

```yaml
---
layout: post_body
title: My Project
date: 2026-12-20
tags: [Artificial Intelligence]   # reuse existing tags so the filters stay tidy
summary: One line shown on the project tile and under the title.
github: https://github.com/pierpaolo28/my-project
featured-img: my_project
img-type: jpg
---
```

The tile and page image come in four sizes, made from any one picture with
`npm run project-image -- path/to/picture.png my_project` (needs ffmpeg). Projects are
listed newest first; add `pinned: true` to keep one at the top (the AR business card is).

### Talks, events and mentions

- **A talk or panel you gave**: add a section at the end of
  `content/_publications/Speaker-Sessions.md` (they run oldest to newest). Embed YouTube
  with a normal iframe or the `yt-facade` snippet used there, and show event photos (saved
  in `assets/testimonials/img/`) in a row:

  ```html
  <div class="photo-row">
    <img src="/assets/testimonials/img/my-event-1.jpg" alt="What the photo shows">
    <img src="/assets/testimonials/img/my-event-2.jpg" alt="What the photo shows">
  </div>
  ```

  Link to the official event page where there is one rather than a social post.
- **Something others published about you** (articles, videos, reels, podcasts): add a
  line to the list in `content/_publications/Honorable-Mentions.md`.
- Save images from social posts in the repo rather than linking to them: LinkedIn and
  X image links expire after a while.

### Home page picks

- **Selected products**: `_data/featured_products.yml` lists the six shown, in order,
  with a tag and one line each; every entry links to its section on `/products/`.
- **Selected projects**: the newest six projects with an image (pinned ones first).
- **Places map**: see *Home page figures* below.

### Then push

That's it. On every push the build also measures new images, renders a share preview
(LinkedIn, X, WhatsApp, Slack…) for any page that lacks one, and checks every internal
link. If a link points to a page or file that doesn't exist, the build stops and lists
it, so nothing broken goes live; fix the link and push again.

Optionally, to keep the build fast and see the share preview before publishing, run
the same steps locally and commit what they update (`_data/` and `assets/img/og/`):

```bash
npm install            # first time only: installs Playwright for the scripts below
npm run images         # records image sizes (wide images and no layout jumps)
bundle exec jekyll build
npm run cards          # renders share previews
npm run links          # checks internal links
```

### Large animated GIFs

GIFs over about 1 MB are slow on phones. Make a video version once and the site shows
it instead (same look, typically 80–95% smaller), playing only while on screen:

```bash
npm run gif-video -- assets/img/posts/my-animation.gif   # needs ffmpeg
```

Commit the `.mp4` and `.poster.jpg` it writes next to the GIF, and keep the GIF itself.

### Handy front-matter options

| Option                                     | What it does                                                          |
| ------------------------------------------ | --------------------------------------------------------------------- |
| `pinned: 1` / `pinned: true`               | Keeps a publication at the top of Publications & Talks (1, 2, 3…) / a project first in every project list |
| `description: "…"`                         | Sets the search and share text yourself instead of the first paragraph |
| `cover: { src: …, alt: "…", caption: "…" }` | Uses a different cover than the first image                           |
| `images: text`                             | Keeps every image at text width on that page                          |
| `redirect_from: [/old-url/]`               | Keeps an old address working after you move a page                    |
| `comments: false`                          | Hides the comments section                                            |

In the body, add `{: .wide}`, `{: .full}` or `{: .narrow}` after an image to choose its
width yourself:

```markdown
![Sales by region](/assets/img/posts/chart.png){: .wide}
```

**Never delete a published page.** Move it and add `redirect_from` with the old address,
so links and search results keep working.

---

## How the site works

<details>
<summary><strong>Writing pages look after themselves</strong></summary>

A small build plugin (`_plugins/editorial.rb`) tidies every article when the site builds,
so posts imported from Medium years ago look as good as new ones:

- picks out the cover image, subtitle, description and reading time;
- lets large landscape images break out wider than the text, using their real sizes
  (`_data/image_dims.json`), and serves old Medium images from Medium's current CDN;
- makes tables scroll on phones, code blocks keyboard-friendly, and external links safe;
- turns YouTube embeds into click-to-play previews and holds back other third-party
  embeds until the visitor allows them (see *Privacy* below);
- embeds old Jupyter or slide exports (`isolate: true` or `isolate: slides` in front
  matter) in a frame so their styles can't leak into the site.

</details>

<details>
<summary><strong>Privacy and cookies</strong></summary>

Visitors in the EU (and everyone else) choose what loads. Until they do, nothing optional
runs: no Google Analytics, no Disqus, no Crisp chat, no Buy Me a Coffee widget, no
Spotify, X or LinkedIn embeds, and no Plotly, Datawrapper, Tableau or Prezi charts. Their choice is remembered for 12 months and can be changed
from **Cookie settings** in the footer. The policy lives in `_pages/cookies.md`.

Embedded iframes from the providers listed in `GATED_EMBEDS` (in `_plugins/editorial.rb`)
are held back automatically behind a "Load…" placeholder; YouTube becomes a click-to-play
preview. To add a new third-party service:

1. Load it only after consent: for an iframe, add its host to `GATED_EMBEDS`; for a
   script, use `<script type="text/plain" data-consent="embeds" data-src="https://…"></script>`
2. List it on the cookie policy page (`_pages/cookies.md`) and in the settings dialog
   (`_includes/consent.html`).
3. Increase `V` in `_includes/consent-head.html` so returning visitors are asked again.

</details>

<details>
<summary><strong>Search engines and AI assistants</strong></summary>

- Every page has a title, description, canonical address, share image and structured data;
  the sitemap is at `/sitemap.xml`.
- AI assistants are welcome: `/llms.txt` lists every article, and each article is also
  published as plain Markdown next to the page (for example `/blog/blog1/index.md`).
- Old addresses from earlier versions of the site redirect to their new pages.

</details>

<details>
<summary><strong>Home page figures and GitHub stats</strong></summary>

The essay and tip counts update by themselves. The GitHub figures come from
`_data/github.json`, which the deploy workflow refreshes before every build and once a
week. To refresh it by hand: `npm run github-stats`.

The last two steps of the scroller map the places lived, studied and worked in. Cities,
roles and the route between them are in `_data/places.yml` (the comments at the top
explain each field); the counts in the text follow from it. The dotted land is
`assets/data/land.json`, built once from Natural Earth's public-domain land shapes by
`script/land-dots.mjs` (its header has the two commands). It only needs rebuilding if
the map's coverage changes.

</details>

<details>
<summary><strong>Favicon and logo</strong></summary>

The browser icons are generated from the hand-drawn P.P.I. logo (`assets/img/logo.svg`)
with `npm run favicons`. The script's header explains the two follow-up steps
(building `favicon.ico` and bumping the `?v=` cache number).

</details>

<details>
<summary><strong>Settings</strong></summary>

Everything site-wide is in `_config.yml`:

| Setting                   | Used for                                                            |
| ------------------------- | ------------------------------------------------------------------- |
| `title`, `description`    | Site name and the home page's search description                    |
| `navigation`              | The links in the top menu                                           |
| `analytics.ga4`           | Google Analytics 4 measurement ID (only loaded after consent)       |
| `disqus`                  | Comments. Keep `identifier_base` as it is or existing threads will detach |
| `newsletter`              | The Mailchimp sign-up form in the footer                            |
| `image`                   | The fallback share image                                            |

</details>

<details>
<summary><strong>Where things live</strong></summary>

```
content/                  the writing: _posts/ (essays), _tips/, _work/ (projects),
                          _publications/, _books/
_pages/                   standalone pages (home, about, services, products, contact,
                          cookies…) plus robots.txt, llms.txt, manifest.json, sw.js
blog/                     listing pages (writing, tips, publications, books…)
Projects/                 older standalone project pages and demos, served as-is
_layouts/  _includes/     page templates and shared pieces
_sass/                    styles (design tokens, layout, article, home story…)
assets/js/                site behaviour, home chart, cookie consent
assets/img/               images, share cards (og/), icons, badges, thoughts/
assets/testimonials/img/  event photos and product images
_plugins/editorial.rb     the build plugin described above
script/                   helper scripts behind the npm commands
_data/                    home page picks (featured_products.yml, places.yml), plus
                          generated data: image sizes, share cards, GitHub stats
assets/data/land.json     the dotted land behind the home map
docker/                   the image behind `docker compose up`
.github/workflows/        build and deploy to GitHub Pages
```

</details>

---

## Deploying

Push to `master` (or merge a pull request) and GitHub Actions builds and publishes the
site, usually within two minutes. Pull requests get a build check without being published.
Dependabot opens a pull request once a month when Jekyll, its plugins, the build actions
or Playwright have updates; merge it once its build check is green.

The site as it was before the 2026 redesign is kept under the tag `pre-redesign`, and the
redesign's step-by-step history under `redesign-history`.
Pages is set to deploy from **GitHub Actions** in the repository settings, and the
`ppiconsulting.dev` domain is verified for this account.

## License

The code is released under the MIT License (see [`LICENSE.md`](LICENSE.md)).
