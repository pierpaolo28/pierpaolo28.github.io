# Managing the site

Everything about adding to and looking after
[ppiconsulting.dev](https://ppiconsulting.dev) beyond the basics in the
[README](README.md). The short version: copy a recent file from the same folder, change
the text, and push to `master`.

- [Publishing](#publishing): essays, projects, talks and mentions, home page picks,
  images, front-matter options, pushing
- [How the site works](#how-the-site-works): the build plugin, privacy and cookies,
  search engines, home page figures, Product Hunt badges, favicon, settings, where
  things live
- [Deploying](#deploying)

## Publishing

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
- **A LinkedIn post for Thoughts**: run `python3 script/import_post.py` from the repo
  folder and paste the post's address. It fetches the title and image, saves the image
  in `assets/img/thoughts/` and adds a card at the top of
  `content/_publications/Thoughts.md`.
- Save images from social posts in the repo rather than linking to them: LinkedIn and
  X image links expire after a while.

### Home page picks

- **Selected products**: `_data/featured_products.yml` lists the six shown, in order,
  with a tag and one line each; every entry links to its section on `/products/`.
- **Selected projects**: the newest six projects with an image (pinned ones first).
- **Places map**: see *Home page figures* below.

### Images

Save images in `assets/img/posts/` and refer to them from the root,
`![What the image shows](/assets/img/posts/my-chart.png)`. Always write the alt text in
the brackets: it is what screen readers announce and what shows if the image fails.

Keep every image in the repo rather than linking to another site: other sites' links
break over time, and loading from them lets those sites set cookies on readers.

#### Large animated GIFs

GIFs over about 1 MB are slow on phones. Make a video version once and the site shows
it instead (same look, typically 80–95% smaller), playing only while on screen:

```bash
npm run gif-video -- assets/img/posts/my-animation.gif   # needs ffmpeg
```

Run it on the full-size GIF, then commit the `.mp4` and `.poster.jpg` it writes next to it.
The GIF stays at its address for outside sites that link to it, replaced by a lighter copy.

#### Smaller copies for phones

A large image can have smaller copies next to it, named by width: `chart.png` with
`chart-700.png` and `chart-1400.png`. The build offers them to each screen through
`srcset`, so phones download a fraction of the full file. Copies are optional and only
worth making for images wider than 1400px.

#### Posts imported from Medium

Images in posts copied from Medium still point at Medium's servers. One command copies
them into the site, makes the smaller copies and the GIF videos, and updates the post:

```bash
npm run medium-images -- content/_posts/2026-12-20-My-New-Essay.md   # needs ffmpeg
npm run images
```

Without a file name it checks every page. The build prints a warning for any page that
still loads images from Medium.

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

## How the site works

### Writing pages look after themselves

A small build plugin (`_plugins/editorial.rb`) tidies every article when the site builds,
so posts imported from Medium years ago look as good as new ones:

- picks out the cover image, subtitle, description and reading time;
- lets large landscape images break out wider than the text, using their real sizes
  (`_data/image_dims.json`), and offers smaller copies of large images to phones;
- makes tables scroll on phones, code blocks keyboard-friendly, and external links safe;
- turns YouTube embeds into click-to-play previews and holds back other third-party
  embeds until the visitor allows them (see *Privacy* below);
- embeds old Jupyter or slide exports (`isolate: true` or `isolate: slides` in front
  matter) in a frame so their styles can't leak into the site.

### Privacy and cookies

Visitors in the EU (and everyone else) choose what loads. Until they do, nothing optional
runs: no Google Analytics, no Disqus, no Crisp chat, no Buy Me a Coffee widget, no
Spotify, X or LinkedIn embeds, and no Plotly, Datawrapper, Tableau
or Prezi charts. Their choice is remembered for 12 months and can be changed from
**Cookie settings** in the footer. The policy lives in `_pages/cookies.md`.

Embedded iframes from the providers listed in `GATED_EMBEDS` (in `_plugins/editorial.rb`)
are held back automatically behind a "Load…" placeholder; YouTube becomes a click-to-play
preview. To add a new third-party service:

1. Load it only after consent: for an iframe, add its host to `GATED_EMBEDS`; for a
   script, use `<script type="text/plain" data-consent="embeds" data-src="https://…"></script>`
2. List it on the cookie policy page (`_pages/cookies.md`) and in the settings dialog
   (`_includes/consent.html`).
3. Increase `V` in `_includes/consent-head.html` so returning visitors are asked again.

### Search engines and AI assistants

- Every page has a title, description, canonical address, share image and structured data;
  the sitemap is at `/sitemap.xml`.
- AI assistants are welcome: `/llms.txt` lists every article, and each article is also
  published as plain Markdown next to the page (for example `/blog/blog1/index.md`).
- Old addresses from earlier versions of the site redirect to their new pages.

### Home page figures and GitHub stats

The essay and tip counts update by themselves. The GitHub figures come from
`_data/github.json`, which the deploy workflow refreshes before every build and once a
week. To refresh it by hand: `npm run github-stats`.

The last two steps of the scroller map the places lived, studied and worked in. Cities,
roles and the route between them are in `_data/places.yml` (the comments at the top
explain each field); the counts in the text follow from it. The dotted land is
`assets/data/land.json`, built once from Natural Earth's public-domain land shapes by
`script/land-dots.mjs` (its header has the two commands). It only needs rebuilding if
the map's coverage changes.

### Product Hunt badges

The badges on `/products/` are served from the site (`assets/img/producthunt/`) so
visitors never contact Product Hunt. The deploy workflow refreshes them before every
build and once a week, which keeps the upvote count current; `npm run producthunt` does
the same by hand. To add a badge, follow the note at the top of
`script/producthunt-badges.mjs`.

### Favicon and logo

The browser icons are generated from the hand-drawn P.P.I. logo (`assets/img/logo.svg`)
with `npm run favicons`. The script's header explains the two follow-up steps
(building `favicon.ico` and bumping the `?v=` cache number).

### Settings

Everything site-wide is in `_config.yml`:

| Setting                   | Used for                                                            |
| ------------------------- | ------------------------------------------------------------------- |
| `title`, `description`    | Site name and the home page's search description                    |
| `navigation`              | The links in the top menu                                           |
| `analytics.ga4`           | Google Analytics 4 measurement ID (only loaded after consent)       |
| `disqus`                  | Comments. Keep `identifier_base` as it is or existing threads will detach |
| `newsletter`              | The Mailchimp sign-up form in the footer                            |
| `image`                   | The fallback share image                                            |

### Where things live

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
assets/img/               images, share cards (og/), icons, badges, thoughts/,
                          medium/ (images copied from Medium posts)
assets/testimonials/img/  event photos and product images
_plugins/editorial.rb     the build plugin described above
script/                   helper scripts behind the npm commands
_data/                    home page picks (featured_products.yml, places.yml), plus
                          generated data: image sizes, share cards, GitHub stats
assets/data/land.json     the dotted land behind the home map
docker/                   the image behind `docker compose up`
.github/workflows/        build and deploy to GitHub Pages
```

## Deploying

Push to `master` (or merge a pull request) and GitHub Actions builds and publishes the
site, usually within two minutes. Pull requests get a build check without being published.
If the deploy step fails with "Deployment failed, try again later", GitHub Pages is busy:
wait a few minutes, then open the run under **Actions** and choose **Re-run failed jobs**.
Dependabot opens a pull request once a month when Jekyll, its plugins, the build actions
or Playwright have updates; merge it once its build check is green.

The site as it was before the 2026 redesign is kept under the tag `pre-redesign`, and the
redesign's step-by-step history under `redesign-history`.
Pages is set to deploy from **GitHub Actions** in the repository settings, and the
`ppiconsulting.dev` domain is verified for this account.
