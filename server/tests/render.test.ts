import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildAssemblyPlan, buildShotsFromBrief } from "../src/ffmpeg.js";
import { generateStill, renderPlan } from "../src/render.js";
import type { Brief } from "../src/types.js";

const now = new Date().toISOString();

/** A tiny 2-second brief (built directly, not via createBrief's >=5s rule). */
function tinyBrief(): Brief {
  return {
    id: "render-test",
    title: "tiny render",
    topic: "tiny",
    platform: "youtube-shorts",
    language: "en",
    durationSec: 2,
    hook: "tiny hook",
    beats: [
      { id: "b1", text: "One.", durationSec: 1, visual: "Asha on a rooftop", motion: "zoom-in", caption: "One" },
      { id: "b2", text: "Two.", durationSec: 1, visual: "Asha waving", motion: "static", caption: "Two" },
    ],
    characterId: "char-asha",
    trendIds: [],
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}

describe("generateStill", () => {
  it("generates a PNG still with ffmpeg", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shortforge-still-"));
    try {
      const out = path.join(dir, "still.png");
      await generateStill("ffmpeg", "0F766E", out);
      expect(fs.existsSync(out)).toBe(true);
      expect(fs.statSync(out).size).toBeGreaterThan(1000);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("renderPlan (real ffmpeg)", () => {
  it("renders a real 2s vertical clip with burned captions", async () => {
    const brief = tinyBrief();
    const plan = buildAssemblyPlan(brief, buildShotsFromBrief(brief), {
      outputPath: "output.mp4",
      srtPath: "captions.srt",
    });
    const workdir = fs.mkdtempSync(path.join(os.tmpdir(), "shortforge-render-"));
    try {
      const result = await renderPlan(plan, workdir);
      expect(result.durationSec).toBe(2);
      expect(fs.existsSync(result.outputPath)).toBe(true);
      expect(result.sizeBytes).toBeGreaterThan(10_000);
    } finally {
      fs.rmSync(workdir, { recursive: true, force: true });
    }
  }, 60_000);
});
