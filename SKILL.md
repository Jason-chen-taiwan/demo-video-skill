---
name: recording-demo-videos
description: Use when asked to create, record, edit, or narrate a product demo video, screencast, or promo clip of a web app from the command line — including burned-in captions, subtitles, intro/outro title cards, or AI voice-over — without screen-recording apps, video editors, or paid TTS services.
---

# Recording Product Demo Videos

## Overview

Produce a narrated, captioned product demo video entirely from CLI: Playwright records a scripted browser walkthrough (`recordVideo`), captions and title cards are **rendered by the browser during recording** (no ffmpeg subtitle filters needed), and a free neural voice-over is mixed in afterwards, aligned by scene timestamps logged during recording.

**Core principle:** the browser is your renderer AND your editor. Anything visual (captions, cards, cursors) gets injected into the page at record time; ffmpeg only converts and mixes audio.

## When to Use

- "Make/record a demo video of my app" · "add subtitles/captions" · "add a voice-over/narration"
- Output must be X/Twitter/YouTube-compatible mp4, re-runnable when the product changes
- NOT for: editing footage you didn't record (use ffmpeg directly), native-app capture

## Pipeline

```
record.mjs    Playwright recordVideo → scenes + injected captions + data-URL
              brand cards + timeline.json (ms timestamp per scene mark)
voiceover.mjs edge-tts per line → measure clip lengths → auto-shift overlaps
              → ffmpeg adelay/amix → mux onto video → final .mp4
verify        browser <video> duration + seek-screenshot frames (Read them!)
              + ffmpeg volumedetect at speech vs. silence timestamps
```

Working templates: `templates/record-demo-video.mjs`, `templates/add-voiceover.mjs`. Adapt the CONFIG block + scene list; the plumbing is proven.

## Tool choices (tested)

| Need | Use | Not |
|---|---|---|
| Recording | Playwright `recordVideo` on the context | screen-recording apps |
| Captions/cards | DOM injection + `data:text/html` pages | ffmpeg drawtext/libass (missing in static builds) |
| TTS | `pip3 install edge-tts` → `python3 -m edge_tts` (neural, free) | Piper (robotic), say (worse), paid APIs |
| ffmpeg | `npm i @ffmpeg-installer/ffmpeg` static binary | assuming system ffmpeg exists |

## Gotchas (each one cost real debugging time)

| Symptom | Fix |
|---|---|
| Mojibake (â€", Â·) on title cards | `data:text/html;charset=utf-8,` + encodeURIComponent |
| `ERR_MODULE_NOT_FOUND: playwright` | ESM resolves from the SCRIPT's dir, not cwd — run scripts inside the folder that has node_modules |
| Captions vanish after navigation | re-inject overlay after every `page.goto` (helper creates-if-missing) |
| Voice-over lines talk over each other | measure each clip (`ffmpeg -i`, parse `Duration:` from stderr — no ffprobe in static builds), push next clip to `prevEnd + 300ms` |
| Caption/scene shows loading skeletons | `getByText(...).waitFor()` for real content before lingering; beware `text=Trial` matching "7-day trial" — use `{ exact: true }` |
| Output video is `page@<hash>.webm` | get path via `page.video().path()` AFTER `ctx.close()`, then rename |
| VO timing drifts run-to-run | never hardcode offsets — log `Date.now()-T0` marks during recording into timeline.json |
| Audio outlasts video | give the last scene/outro card enough hold time for its line; verify total |

## Verification (no media player needed)

1. Load the file in headless Chromium (`file://...webm`), read `video.duration`, seek to scene timestamps, screenshot, **Read the screenshots**.
2. `ffmpeg -ss T -t 2 -i out.mp4 -af volumedetect -f null -` → expect ≈ −20 dB during speech, ≈ −91 dB in gaps. Check the previously-overlapping region after any narration change.
3. mp4 for X: `-c:v libx264 -pix_fmt yuv420p -movflags +faststart`, audio `-c:a aac`.

## Common Mistakes

- Burning subtitles with ffmpeg filters → fails on static builds; browser injection always works and matches brand styling.
- Generating audio without measuring it → overlap is guaranteed eventually; always auto-shift.
- Trusting that the page "should be loaded" → wait for a content selector, then start the lingering wait.
- Localized voice: swap `--voice` (e.g. `zh-TW-HsiaoChenNeural`) and the script lines — nothing else changes.
