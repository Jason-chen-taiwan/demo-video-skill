# recording-demo-videos

A [Claude Code skill](https://agentskills.io) for producing narrated, captioned product demo videos entirely from the command line — no screen-recording apps, no video editors, no paid TTS.

**How it works:** Playwright records a scripted browser walkthrough; captions and brand title cards are rendered *by the browser during recording*; a free neural voice-over (Microsoft Edge TTS) is generated per scene, aligned to timestamps logged at record time, auto-shifted to prevent overlaps, and mixed in with a static ffmpeg build.

Born from shipping the launch video for [0stack.org](https://0stack.org) — the gotcha table in [SKILL.md](SKILL.md) is paid for in real debugging time.

## Install

```sh
mkdir -p ~/.claude/skills
git clone https://github.com/Jason-chen-taiwan/demo-video-skill ~/.claude/skills/recording-demo-videos
```

Then ask Claude Code: *"record a demo video of my app with captions and a voice-over"*.

## Manual use

```sh
cd templates
npm i playwright @ffmpeg-installer/ffmpeg
npx playwright install chromium
pip3 install edge-tts

# 1. edit CONFIG + scene script, then:
node record-demo-video.mjs     # → out/demo.webm + out/timeline.json
# 2. edit the narration SCRIPT, then:
node add-voiceover.mjs         # → out/demo-vo.mp4 (X/Twitter-ready)
```

## License

MIT
