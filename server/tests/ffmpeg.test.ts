import { describe, expect, it } from "vitest";
import {
  buildAssemblyPlan,
  buildShotsFromBrief,
  buildSrt,
  srtTimestamp,
} from "../src/ffmpeg.js";
import { seedBrief } from "../src/seed.js";

describe("buildShotsFromBrief", () => {
  it("maps beats to shots with cumulative timing", () => {
    const shots = buildShotsFromBrief(seedBrief());
    expect(shots).toHaveLength(3);
    expect(shots.map((s) => s.startSec)).toEqual([0, 10, 20]);
    expect(shots[0].stillLabel).toBe("shot-1");
    expect(shots[0].captionStartSec).toBe(0);
    expect(shots[0].captionEndSec).toBe(10);
    expect(shots.map((s) => s.motion)).toEqual(["zoom-in", "pan-left", "zoom-out"]);
  });
});

describe("srtTimestamp / buildSrt", () => {
  it("formats timestamps", () => {
    expect(srtTimestamp(0)).toBe("00:00:00,000");
    expect(srtTimestamp(65.5)).toBe("00:01:05,500");
  });

  it("builds an SRT from shots", () => {
    const srt = buildSrt(buildShotsFromBrief(seedBrief()));
    expect(srt).toContain("00:00:00,000 --> 00:00:10,000");
    expect(srt).toContain("Low sun = longer trip through air");
  });
});

describe("buildAssemblyPlan", () => {
  it("builds a 1080x1920 libx264 plan with motion and captions", () => {
    const brief = seedBrief();
    const plan = buildAssemblyPlan(brief, buildShotsFromBrief(brief));
    expect(plan.width).toBe(1080);
    expect(plan.height).toBe(1920);
    expect(plan.fps).toBe(30);
    expect(plan.codec).toBe("libx264");
    expect(plan.totalDurationSec).toBe(30);
    expect(plan.warnings).toEqual([]);
    const args = plan.ffmpegArgs.join(" ");
    expect(args).toContain("assets/shot-1.png");
    expect(args).toContain("zoompan");
    expect(args).toContain("subtitles=captions.srt");
    expect(args).toContain("libx264");
    expect(args).toContain("concat=n=3");
    expect(plan.command.startsWith("ffmpeg ")).toBe(true);
  });

  it("warns when shot durations disagree with the brief", () => {
    const brief = { ...seedBrief(), durationSec: 45 };
    const plan = buildAssemblyPlan(brief, buildShotsFromBrief(brief));
    expect(plan.warnings.length).toBeGreaterThan(0);
  });

  it("rejects empty shots and unknown motion", () => {
    const brief = seedBrief();
    expect(() => buildAssemblyPlan(brief, [])).toThrow(/no shots/);
    const bad = buildShotsFromBrief(brief);
    bad[0] = { ...bad[0], motion: "spin" as never };
    expect(() => buildAssemblyPlan(brief, bad)).toThrow(/unknown motion/);
  });
});
