import { describe, expect, it } from "vitest";
import { createBrief, sumBeatDurations, validateBrief } from "../src/briefs.js";
import { validBriefInput } from "./helpers.js";

describe("validateBrief", () => {
  it("accepts a valid brief", () => {
    expect(validateBrief(validBriefInput())).toEqual([]);
  });

  it("requires title, topic, hook and character", () => {
    const errors = validateBrief(validBriefInput({ title: "", topic: "", hook: "", characterId: "" }));
    expect(errors).toContain("title is required");
    expect(errors).toContain("topic is required");
    expect(errors).toContain("hook is required (first 2 seconds)");
    expect(errors).toContain("characterId is required");
  });

  it("rejects an unknown platform", () => {
    const errors = validateBrief(validBriefInput({ platform: "vimeo" as never }));
    expect(errors.some((e) => e.includes("platform must be one of"))).toBe(true);
  });

  it("caps YouTube Shorts at 60 seconds", () => {
    const errors = validateBrief(
      validBriefInput({ durationSec: 90, beats: [{ text: "x", durationSec: 30, visual: "v", motion: "static", caption: "c" }] }),
    );
    expect(errors.some((e) => e.includes("at most 60 seconds"))).toBe(true);
  });

  it("allows Reels up to 90 seconds", () => {
    const input = validBriefInput({
      platform: "instagram-reels",
      durationSec: 90,
      beats: [
        { text: "a", durationSec: 30, visual: "v", motion: "static", caption: "c" },
        { text: "b", durationSec: 30, visual: "v", motion: "static", caption: "c" },
        { text: "c", durationSec: 30, visual: "v", motion: "static", caption: "c" },
      ],
    });
    expect(validateBrief(input)).toEqual([]);
  });

  it("rejects beat durations that do not add up", () => {
    const errors = validateBrief(validBriefInput({ durationSec: 10 }));
    expect(errors.some((e) => e.includes("beat durations sum to 30s"))).toBe(true);
  });

  it("rejects long captions and bad motions", () => {
    const errors = validateBrief(
      validBriefInput({
        beats: [{ text: "t", durationSec: 30, visual: "v", motion: "spin" as never, caption: "x".repeat(81) }],
      }),
    );
    expect(errors.some((e) => e.includes("caption must be 80 characters or less"))).toBe(true);
    expect(errors.some((e) => e.includes("motion must be one of"))).toBe(true);
  });
});

describe("createBrief", () => {
  it("creates a draft brief with ids", () => {
    const brief = createBrief(validBriefInput());
    expect(brief.id).toBeTruthy();
    expect(brief.status).toBe("draft");
    expect(brief.beats).toHaveLength(3);
    expect(brief.beats[0].id).toBeTruthy();
    expect(sumBeatDurations(brief.beats)).toBe(30);
  });

  it("throws on invalid input", () => {
    expect(() => createBrief(validBriefInput({ title: "" }))).toThrow(/title is required/);
  });
});
