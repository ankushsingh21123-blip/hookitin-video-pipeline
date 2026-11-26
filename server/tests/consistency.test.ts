import { describe, expect, it } from "vitest";
import { checkBrief } from "../src/consistency.js";
import { buildImagePrompt, refinePrompt } from "../src/prompts.js";
import { createBrief } from "../src/briefs.js";
import { seedBrief, seedCharacter } from "../src/seed.js";
import { validBriefInput } from "./helpers.js";

const bible = seedCharacter();

describe("checkBrief", () => {
  it("scores a clean brief 100 with no violations", () => {
    const brief = seedBrief();
    const prompts = brief.beats.map((beat) => refinePrompt(buildImagePrompt(brief, bible, beat), bible));
    const report = checkBrief(brief, bible, prompts);
    expect(report.score).toBe(100);
    expect(report.violations).toEqual([]);
  });

  it("flags missing character tokens, voice mismatch, long captions and missing style", () => {
    const brief = createBrief(
      validBriefInput({
        language: "hi",
        beats: [{ text: "t", durationSec: 30, visual: "A generic city skyline", motion: "static", caption: "x".repeat(70) }],
      }),
    );
    const report = checkBrief(brief, bible, ["A generic city skyline"]);
    const types = new Set(report.violations.map((v) => v.type));
    expect(types.has("missing-character-token")).toBe(true);
    expect(types.has("voice-language-mismatch")).toBe(true);
    expect(types.has("caption-too-long")).toBe(true);
    expect(types.has("style-missing")).toBe(true);
    expect(report.score).toBeLessThan(60);
  });

  it("flags a hook that does not mention the topic", () => {
    const brief = createBrief(validBriefInput({ hook: "You will not believe this one weird trick!" }));
    const prompts = brief.beats.map((beat) => refinePrompt(buildImagePrompt(brief, bible, beat), bible));
    const report = checkBrief(brief, bible, prompts);
    expect(report.violations.some((v) => v.type === "hook-off-topic")).toBe(true);
  });
});
