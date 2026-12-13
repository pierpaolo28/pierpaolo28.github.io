#!/bin/sh
# Makes a video version of large animated GIFs, which the site then shows
# instead of the GIF (about 80-95% smaller, same look). Needs ffmpeg.
#
#   npm run gif-video -- assets/img/posts/my-animation.gif [more.gif …]
#
# Writes my-animation.mp4 and my-animation.poster.jpg next to the GIF. Pages
# show the video; the GIF stays at its address only for outside sites that
# link to it, so it is then replaced by a lighter copy (at most 480px wide).
# Run it on the full-size GIF: the video is made from it first.
set -e
[ $# -gt 0 ] || { echo "usage: npm run gif-video -- path/to/file.gif [...]"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (brew install ffmpeg / apt install ffmpeg)"; exit 1; }
for gif in "$@"; do
  base="${gif%.*}"
  # Even dimensions, capped at 2800x2000 so phones can decode it. CRF 23 looks
  # the same as the GIF for screen recordings and charts at a third less size.
  scale="scale='min(2800,iw)':'min(2000,ih)':force_original_aspect_ratio=decrease:flags=lanczos,scale=trunc(iw/2)*2:trunc(ih/2)*2"
  ffmpeg -hide_banner -loglevel error -y -i "$gif" -vf "$scale,format=yuv420p" -fps_mode passthrough \
    -c:v libx264 -preset veryslow -profile:v high -crf 23 -tune animation -movflags +faststart -an "$base.mp4"
  ffmpeg -hide_banner -loglevel error -y -i "$gif" -vf "scale='min(1400,iw)':-2:flags=lanczos" -frames:v 1 -q:v 4 "$base.poster.jpg"
  # Lighter fallback GIF, kept only if it is actually smaller.
  ffmpeg -hide_banner -loglevel error -y -i "$gif" -filter_complex \
    "scale='min(480,iw)':-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
    -fps_mode passthrough "$base.light.gif"
  if [ "$(wc -c < "$base.light.gif")" -lt "$(wc -c < "$gif")" ]; then mv "$base.light.gif" "$gif"; else rm "$base.light.gif"; fi
  echo "$gif -> $base.mp4 ($(du -h "$base.mp4" | cut -f1)), poster $(du -h "$base.poster.jpg" | cut -f1), GIF $(du -h "$gif" | cut -f1)"
done
