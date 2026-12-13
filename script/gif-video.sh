#!/bin/sh
# Makes a video version of large animated GIFs, which the site then shows
# instead of the GIF (about 80-95% smaller, same look). Needs ffmpeg.
#
#   npm run gif-video -- assets/img/posts/my-animation.gif [more.gif …]
#
# Writes my-animation.mp4 and my-animation.poster.jpg next to the GIF. Keep
# the GIF: the page links to it as a fallback and outside sites may embed it.
set -e
[ $# -gt 0 ] || { echo "usage: npm run gif-video -- path/to/file.gif [...]"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (brew install ffmpeg / apt install ffmpeg)"; exit 1; }
for gif in "$@"; do
  base="${gif%.*}"
  # Even dimensions, capped at 2800x2000 so phones can decode it.
  scale="scale='min(2800,iw)':'min(2000,ih)':force_original_aspect_ratio=decrease:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2"
  ffmpeg -hide_banner -loglevel error -y -i "$gif" -vf "$scale,format=yuv420p" -fps_mode passthrough \
    -c:v libx264 -preset veryslow -profile:v high -crf 18 -tune animation -movflags +faststart -an "$base.mp4"
  ffmpeg -hide_banner -loglevel error -y -i "$gif" -vf "scale='min(1400,iw)':-2:flags=lanczos" -frames:v 1 -q:v 4 "$base.poster.jpg"
  echo "$gif -> $base.mp4 ($(du -h "$base.mp4" | cut -f1)), poster $(du -h "$base.poster.jpg" | cut -f1)"
done
