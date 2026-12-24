---
layout: post_body
date: 2026-12-24
pinned: true
title: "Pier OS: Open-Source Video CV"
tags: [Product Development, Web Development]
featured-img: video_cv
img-type: jpg
summary: A 42-second Living Desktop Video CV coded from scratch with HTML5, CSS, Node.js audio synthesis, Playwright, and FFmpeg. No video editor required.
github: https://github.com/pierpaolo28/pierpaolo28.github.io/tree/master/Projects/VideoCV
---

Static PDF resumes rarely capture how you actually think, ship, and communicate. Instead of editing a timeline in proprietary software, I built a 42-second **Living Desktop Video CV** entirely in code using free, open-source tools.

<figure style="margin: 1.5rem 0 2rem;">
  <video controls playsinline preload="metadata" poster="{{ '/assets/img/about/video-cv-poster.jpg' | relative_url }}" style="width:100%;aspect-ratio:16/9;background:#0b161e;border-radius:6px;display:block;" aria-label="Pier Paolo Ippolito 42-second Living Desktop Video CV">
    <source src="{{ '/assets/img/about/video-cv-720.mp4' | relative_url }}" type="video/mp4" media="(max-width: 40rem)">
    <source src="{{ '/assets/img/about/video-cv.mp4' | relative_url }}" type="video/mp4">
  </video>
</figure>

<p class="actions">
  <a class="btn btn--solid" href="https://github.com/pierpaolo28/pierpaolo28.github.io/tree/master/Projects/VideoCV" target="_blank" rel="noopener">View source code</a>
  <a class="btn" href="{{ '/about/' | relative_url }}">See it on the About page</a>
</p>

## Why build a video in HTML instead of a video editor?

1. **Everything is version-controlled.** Updating a metric, swapping a stage photo, or fixing a date is a one-line text diff instead of hunting through nested keyframes in After Effects or Premiere.
2. **Real web components, real typography.** The film reuses the exact fonts (`Newsreader` and `IBM Plex Mono`), color palette, photos, and even a live HTML5 Canvas mini-version of [The AI Shift](/Projects/the_ai_shift.html) already living in this repository.
3. **Zero paid tools or subscriptions.** The whole pipeline runs locally with Node.js, Python, Playwright, and FFmpeg.

## How it works under the hood

The generator lives in [`Projects/VideoCV/`](https://github.com/pierpaolo28/pierpaolo28.github.io/tree/master/Projects/VideoCV) and splits the video into three clean layers:

- **Deterministic visual timeline (`index.html`):** Instead of relying on real-time CSS animations (which stutter or drift during screen recording), every element on screen is driven by a single pure function `window.seekTo(t)`. Four horizontal desktop Spaces glide across on a 7680px track:
  - **Space 1 (0 to 14.6s):** Spotlight types the prompt, the cursor drags `Pier_CV.pdf` straight into the Trash, `FlightLog.app` animates SVG flight arcs across London, Zurich, Singapore, and New York, `Terminal` runs `google/agents-cli`, and stacked GitHub star notifications roll in.
  - **Space 2 (14.8 to 24.2s):** `EnterpriseScale.app` animates key production milestones alongside `Proof.app`, a cycling photo lightbox showcasing real conference talks and published writing.
  - **Space 3 (24.4 to 33.6s):** Safari live-plays an embedded HTML5 Canvas version of *The AI Shift* while `OpenSource.app` cycles through shipped weekend projects.
  - **Space 4 (33.8 to 42.0s):** A `Contacts` card lands center-frame, the cursor clicks `ppiconsulting.dev`, and a final notification pops in top-right.
- **Zero-dependency soundtrack & UI foley (`build_audio.mjs`):** A small Node.js script synthesizes a 44.1 kHz stereo WAV from raw PCM waveforms: a 124 BPM Rhodes electric piano + bass groove paired with millisecond-synced mechanical keystrokes, a crumpled-paper Trash drop, stereo Space-swipe whooshes, ascending notification chimes, and 8-bit coin blips.
- **Frame-accurate rendering (`render.py`):** Headless Chromium opens `index.html` at `1920x1080`, calls `window.seekTo(frame / 30)` for all 1,260 frames, grabs each JPEG via Chrome DevTools Protocol (`Page.captureScreenshot`), and pipes the bytes directly into FFmpeg (`libx264`, `yuv420p`, `+faststart`) alongside the mastered AAC audio track. Zero dropped frames, zero audio drift.

## Fork it and make your own

Clone the repository, edit your timeline, photos, and milestones in `Projects/VideoCV/index.html`, and run:

```bash
cd Projects/VideoCV
node build_audio.mjs soundtrack_raw.wav
python3 render.py --full --mobile --gif
```

That outputs a 1080p master MP4, a lightweight 720p mobile MP4, a poster JPG, and an optimized animated GIF ready for your website or GitHub profile README.
