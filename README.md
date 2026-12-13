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

Every kind of content is a Markdown file in its own folder under `content/`: essays in
`_posts/`, tips in `_tips/`, projects in `_work/`, publications and talks in
`_publications/`, book notes in `_books/`. Copy a recent file from the same folder,
change the text, and push. An essay needs only this:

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

## Deploying

Push to `master` and GitHub Actions builds and publishes the site, usually within two
minutes. Before anything goes live, the build checks every internal link and stops if
one is broken.

## Managing the site

The [contribution guide](CONTRIBUTING.md) covers everything else: projects, talks and
mentions, images and GIFs, home page picks, front-matter options, privacy and cookies,
settings, and how the build works.

## License

The code is released under the MIT License (see [`LICENSE.md`](LICENSE.md)).
