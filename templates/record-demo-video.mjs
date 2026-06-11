// Template: record a captioned product demo with Playwright.
// Adapt CONFIG + the scene script at the bottom; the plumbing is proven.
//
//   npm i playwright @ffmpeg-installer/ffmpeg   (in this folder!)
//   node record-demo-video.mjs
//   → out/demo.webm + out/timeline.json  (then run add-voiceover.mjs)
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ── CONFIG ──────────────────────────────────────────────────────────────────
const BRAND = {
  name: "MyProduct",
  emoji: "⚡",
  bg: "#161310", // page + card background
  fg: "#f2efe9",
  accent: "#e2622b",
};
const OUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
const SIZE = { width: 1600, height: 900 };
// ────────────────────────────────────────────────────────────────────────────

mkdirSync(OUT_DIR, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT_DIR, size: SIZE } });
const page = await ctx.newPage();

// Scene timestamps (ms from start) — add-voiceover.mjs aligns TTS to these.
const T0 = Date.now();
const marks = {};
const mark = (id) => (marks[id] = Date.now() - T0);

// Brand-styled caption pill, injected into the live page. Re-injects itself
// after navigation (gotcha: page.goto wipes the DOM).
async function caption(text) {
  await page.evaluate(
    ([t, brand]) => {
      let el = document.getElementById("__cap");
      if (!el) {
        el = document.createElement("div");
        el.id = "__cap";
        Object.assign(el.style, {
          position: "fixed", bottom: "36px", left: "50%",
          transform: "translateX(-50%)", zIndex: "99999",
          background: "rgba(16,14,11,.88)",
          border: `1px solid ${brand.accent}77`,
          borderRadius: "12px", padding: "12px 22px", color: brand.fg,
          font: "600 21px/1.4 -apple-system,'Segoe UI',Helvetica,sans-serif",
          boxShadow: "0 8px 40px rgba(0,0,0,.5)",
          transition: "opacity .35s ease", opacity: "0",
          maxWidth: "80%", textAlign: "center", pointerEvents: "none",
        });
        document.body.appendChild(el);
      }
      el.style.opacity = "0";
      setTimeout(() => { el.innerHTML = t; el.style.opacity = "1"; }, 180);
    },
    [text, BRAND],
  );
}

// Full-screen intro/outro card. charset=utf-8 is REQUIRED (mojibake otherwise).
async function brandCard({ title, subtitle, ms }) {
  const html = `<!doctype html><body style="margin:0;display:grid;place-items:center;height:100vh;background:${BRAND.bg};font-family:-apple-system,'Segoe UI',Helvetica,sans-serif">
    <div style="text-align:center">
      <div style="display:inline-flex;align-items:center;gap:14px;margin-bottom:26px">
        <span style="display:grid;place-items:center;width:54px;height:54px;border-radius:14px;background:${BRAND.accent};font-size:30px">${BRAND.emoji}</span>
        <span style="color:${BRAND.fg};font-size:42px;font-weight:700">${BRAND.name}</span>
      </div>
      <div style="color:${BRAND.fg};font-size:54px;font-weight:800;line-height:1.15">${title}</div>
      <div style="color:${BRAND.accent};font-size:26px;font-weight:600;margin-top:18px">${subtitle}</div>
    </div></body>`;
  await page.goto(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await page.waitForTimeout(ms);
}

const drift = async (px, step = 120, delay = 40) => {
  for (let s = 0; s < px; s += step) { await page.mouse.wheel(0, step); await page.waitForTimeout(delay); }
};
const type = async (sel, text) => {
  await page.click(sel); await page.fill(sel, ""); await page.keyboard.type(text, { delay: 70 });
};

// ── SCENE SCRIPT — replace with your product's walkthrough ──────────────────
mark("intro");
await brandCard({ title: "Your headline here.", subtitle: "subtitle · with · benefits", ms: 3200 });

await page.goto("https://example.com/", { waitUntil: "networkidle" });
mark("home");
await caption("First scene caption");
await page.waitForTimeout(4000);
await drift(800);

// IMPORTANT: before lingering on a scene, wait for REAL content —
// e.g. await page.getByText("Dashboard", { exact: true }).waitFor();
// otherwise the video shows loading skeletons.

mark("outro");
await brandCard({ title: "yoursite.com", subtitle: "call to action here", ms: 4500 });
// ─────────────────────────────────────────────────────────────────────────────

writeFileSync(path.join(OUT_DIR, "timeline.json"), JSON.stringify(marks, null, 2));
console.log("timeline:", JSON.stringify(marks));
const video = page.video();
await ctx.close(); // finalizes the webm — only now is the path valid
renameSync(await video.path(), path.join(OUT_DIR, "demo.webm"));
console.log("saved:", path.join(OUT_DIR, "demo.webm"));
await browser.close();
