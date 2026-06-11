// Template: add a free neural voice-over to the recorded demo.
//
//   pip3 install edge-tts          (free Microsoft neural voices)
//   node add-voiceover.mjs         (after record-demo-video.mjs)
//   → out/demo-vo.mp4              (X/Twitter-compatible)
//
// Lines are generated per scene, ALIGNED to timeline.json, MEASURED, and
// auto-shifted so they never overlap — then mixed and muxed with the static
// ffmpeg from @ffmpeg-installer/ffmpeg (no system ffmpeg needed).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ── CONFIG ──────────────────────────────────────────────────────────────────
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(HERE, "out");
const VOICE = "en-US-AndrewNeural"; // zh-TW-HsiaoChenNeural, en-US-AriaNeural, ...
// Keys must match the mark() ids in record-demo-video.mjs.
const SCRIPT = [
  { mark: "intro", text: "Spoken opening line." },
  { mark: "home", text: "Narration for the first scene." },
  { mark: "outro", text: "Closing call to action." },
];
// ────────────────────────────────────────────────────────────────────────────

const timeline = JSON.parse(readFileSync(path.join(OUT_DIR, "timeline.json"), "utf8"));
const videoPath = path.join(OUT_DIR, "demo.webm");
if (!existsSync(videoPath)) {
  console.error("Run record-demo-video.mjs first.");
  process.exit(1);
}

const require_ = createRequire(path.join(HERE, "package.json"));
const ffmpeg = require_("@ffmpeg-installer/ffmpeg").path;

// Static ffmpeg has no ffprobe — parse "Duration:" from `ffmpeg -i` stderr.
function clipMs(file) {
  try {
    execFileSync(ffmpeg, ["-i", file], { stdio: ["ignore", "ignore", "pipe"] });
  } catch (err) {
    const m = String(err.stderr).match(/Duration: (\d+):(\d+):(\d+)\.(\d+)/);
    if (m) return (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + +m[4] * 10;
  }
  return 4000;
}

// 1. TTS per line.
const clips = [];
for (const [i, line] of SCRIPT.entries()) {
  const at = timeline[line.mark];
  if (at === undefined) { console.warn(`! no mark "${line.mark}"`); continue; }
  const file = path.join(OUT_DIR, `vo-${i}-${line.mark}.mp3`);
  execFileSync("python3", ["-m", "edge_tts", "--text", line.text, "--voice", VOICE, "--write-media", file]);
  clips.push({ file, mark: line.mark, delay: at + 250 }); // +250ms after scene cut
}

// 2. Measure + auto-shift so lines never overlap (the gotcha that bites everyone).
const GAP_MS = 300;
let cursor = 0;
for (const c of clips) {
  c.duration = clipMs(c.file);
  if (c.delay < cursor + GAP_MS) c.delay = cursor + GAP_MS;
  console.log(`  ${c.mark} @ ${(c.delay / 1000).toFixed(1)}s (${(c.duration / 1000).toFixed(1)}s)`);
  cursor = c.delay + c.duration;
}

// 3. Mix at timestamps, mux onto the video, encode X-compatible mp4.
const inputs = clips.flatMap((c) => ["-i", c.file]);
const delayed = clips.map((c, i) => `[${i + 1}:a]adelay=${c.delay}|${c.delay}[a${i}]`).join(";");
const labels = clips.map((_, i) => `[a${i}]`).join("");
const out = path.join(OUT_DIR, "demo-vo.mp4");
execFileSync(ffmpeg, [
  "-y", "-i", videoPath, ...inputs,
  "-filter_complex", `${delayed};${labels}amix=inputs=${clips.length}:normalize=0[aout]`,
  "-map", "0:v", "-map", "[aout]",
  "-c:v", "libx264", "-pix_fmt", "yuv420p",
  "-c:a", "aac", "-b:a", "128k",
  "-movflags", "+faststart", out,
], { stdio: ["ignore", "ignore", "pipe"] });
console.log("done:", out);
console.log("verify: ffmpeg -ss <t> -t 2 -i demo-vo.mp4 -af volumedetect -f null -  (speech ≈ -20dB, gaps ≈ -91dB)");
