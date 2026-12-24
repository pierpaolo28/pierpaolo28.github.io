#!/usr/bin/env python3
"""
Deterministic 1920x1080 30fps renderer for the Pier OS Living Desktop Video CV.

Serves the repository root over localhost so Projects/VideoCV/index.html can load
existing site fonts and photos without duplicating assets, steps window.seekTo(t)
frame-by-frame via Playwright CDP, and pipes frames directly into FFmpeg.

Usage:
  node build_audio.mjs soundtrack_raw.wav
  python3 render.py --full --mobile --poster --gif
"""
import argparse
import base64
import http.server
import io
import socketserver
import subprocess
import threading
import time
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

FPS = 30
DURATION = 42.0


def start_server(root_dir: Path):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(root_dir), **kwargs)

        def log_message(self, format, *args):
            pass

    httpd = socketserver.TCPServer(("127.0.0.1", 0), QuietHandler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, port


def master_audio(raw_wav: Path, out_m4a: Path):
    if not raw_wav.exists():
        raise FileNotFoundError(
            f"Missing {raw_wav}. Run `node build_audio.mjs soundtrack_raw.wav` first."
        )
    subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y",
            "-i", str(raw_wav),
            "-af", (
                "highpass=f=30,equalizer=f=220:t=q:w=1.2:g=1.4,"
                "acompressor=threshold=-14dB:ratio=2.4:attack=12:release=130:makeup=2.2,"
                "alimiter=limit=0.92"
            ),
            "-c:a", "aac", "-b:a", "192k", str(out_m4a),
        ],
        check=True,
    )


def render_mp4(url: str, audio_m4a: Path, out_mp4: Path, duration: float):
    total_frames = int(round(duration * FPS))
    t0 = time.time()
    cmd = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", str(FPS), "-i", "-",
        "-i", str(audio_m4a),
        "-c:v", "libx264", "-preset", "medium", "-crf", "17",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-c:a", "copy", "-shortest", str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            args=["--no-sandbox", "--disable-gpu-sandbox", "--font-render-hinting=none"]
        )
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.goto(url, wait_until="networkidle")
        page.evaluate("() => document.fonts.ready")
        time.sleep(0.25)
        cdp = page.context.new_cdp_session(page)
        for frame in range(total_frames):
            page.evaluate(f"window.seekTo({frame / FPS:.5f})")
            shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 92})
            proc.stdin.write(base64.b64decode(shot["data"]))
            if (frame + 1) % 300 == 0 or frame == total_frames - 1:
                elapsed = max(0.01, time.time() - t0)
                print(f"[{out_mp4.name}] {frame + 1}/{total_frames} ({(frame + 1)/elapsed:.1f} fps)")
        browser.close()
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("FFmpeg encoding failed")
    print(f"Saved {out_mp4} ({out_mp4.stat().st_size / 1e6:.2f} MB)")


def export_poster(url: str, out_jpg: Path, t_sec: float = 13.55):
    with sync_playwright() as p:
        browser = p.chromium.launch(
            args=["--no-sandbox", "--disable-gpu-sandbox", "--font-render-hinting=none"]
        )
        page = browser.new_page(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page.goto(url, wait_until="networkidle")
        page.evaluate("() => document.fonts.ready")
        page.evaluate(f"window.seekTo({t_sec:.4f})")
        raw = page.screenshot(type="jpeg", quality=92)
        Image.open(io.BytesIO(raw)).save(out_jpg, "JPEG", quality=88, optimize=True)
        browser.close()
    print(f"Saved poster -> {out_jpg}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--duration", type=float, default=DURATION)
    ap.add_argument("--full", action="store_true", help="Render 1080p MP4")
    ap.add_argument("--mobile", action="store_true", help="Transcode 720p MP4 from 1080p")
    ap.add_argument("--poster", action="store_true", help="Export 1080p poster JPG")
    ap.add_argument("--gif", action="store_true", help="Export optimized GitHub profile GIF")
    ap.add_argument("--out", default="video-cv.mp4")
    args = ap.parse_args()

    here = Path(__file__).resolve().parent
    repo_root = here.parent.parent
    httpd, port = start_server(repo_root)
    url = f"http://127.0.0.1:{port}/Projects/VideoCV/index.html"
    out_mp4 = here / args.out

    try:
        if args.full:
            audio_m4a = here / "soundtrack.m4a"
            master_audio(here / "soundtrack_raw.wav", audio_m4a)
            render_mp4(url, audio_m4a, out_mp4, args.duration)
        if args.poster:
            export_poster(url, here / "video-cv-poster.jpg")
        if args.mobile and out_mp4.exists():
            out_720 = here / "video-cv-720.mp4"
            subprocess.run(
                [
                    "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y",
                    "-i", str(out_mp4), "-vf", "scale=1280:720:flags=lanczos",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "23",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                    "-c:a", "aac", "-b:a", "128k", str(out_720),
                ],
                check=True,
            )
            print(f"Saved 720p mobile MP4 -> {out_720}")
        if args.gif and out_mp4.exists():
            out_gif = here / "video-cv.gif"
            subprocess.run(
                [
                    "ffmpeg", "-hide_banner", "-loglevel", "warning", "-y",
                    "-i", str(out_mp4),
                    "-vf", (
                        "fps=7,scale=768:-1:flags=lanczos,split[s0][s1];"
                        "[s0]palettegen=max_colors=128:stats_mode=diff[p];"
                        "[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle"
                    ),
                    str(out_gif),
                ],
                check=True,
            )
            print(f"Saved GitHub GIF -> {out_gif}")
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
