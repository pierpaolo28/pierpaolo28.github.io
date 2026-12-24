# Pier OS: Open-Source Video CV

A 42-second "Living Desktop" Video CV coded entirely with HTML5, CSS, Node.js audio synthesis, Playwright, and FFmpeg. No video editor, no paid subscriptions, and zero dropped frames.

Watch the rendered cut and read the full breakdown at [ppiconsulting.dev/Projects/video_cv.html](https://ppiconsulting.dev/Projects/video_cv.html).

## Files

- `index.html` — The 1920x1080 4-Space desktop scene driven deterministically by `window.seekTo(t)` (reuses fonts and photos already in `../../assets/`).
- `build_audio.mjs` — Zero-dependency Node.js PCM synthesizer producing a 124 BPM Rhodes + bass groove with synced keyboard taps, paper Trash drop, Space-swipe whooshes, notification chimes, and 8-bit coin blips.
- `render.py` — Serves the repo locally, steps Chromium through all 1,260 frames via Chrome DevTools Protocol (`Page.captureScreenshot`), and pipes straight into FFmpeg for 1080p MP4, 720p mobile MP4, poster JPG, and GitHub profile GIF output.

## Reproduce locally

Requires Node.js 20+, Python 3.10+, Playwright (`pip install playwright pillow && playwright install chromium`), and FFmpeg.

```bash
cd Projects/VideoCV
node build_audio.mjs soundtrack_raw.wav
python3 render.py --full --mobile --poster --gif
```
