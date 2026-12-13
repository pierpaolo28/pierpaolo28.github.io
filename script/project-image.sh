#!/bin/sh
# Makes the four sizes a project's tile and page image need from one picture.
# Needs ffmpeg.
#
#   npm run project-image -- path/to/picture.png my_project
#
# Writes assets/img/posts/my_project_{xs,sm,md,lg}.jpg. Then set
# `featured-img: my_project` in the project's front matter. Tiles crop to 4:3,
# so keep the subject near the centre. Smaller pictures are never enlarged.
set -e
[ $# -eq 2 ] || { echo "usage: npm run project-image -- path/to/picture.png name"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg is required (brew install ffmpeg / apt install ffmpeg)"; exit 1; }
src="$1"; name="$2"; out="assets/img/posts"
for size in xs:575 sm:768 md:1000 lg:2000; do
  label="${size%%:*}"; width="${size#*:}"
  ffmpeg -hide_banner -loglevel error -y -i "$src" -frames:v 1 \
    -vf "scale='min($width,iw)':-2:flags=lanczos,format=yuvj444p" -q:v 3 "$out/${name}_$label.jpg"
done
ls -l "$out/${name}"_*.jpg | awk '{print $NF, $5 " bytes"}'
echo "Now set  featured-img: $name  in the project's front matter."
