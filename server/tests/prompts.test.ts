import { describe, expect, it } from "vitest";
import { createBrief } from "../src/briefs.js";
import { buildImagePrompt, buildVideoPrompt, draftHooks, refinePrompt, scorePrompt } from "../src/prompts.js";
import { seedBrief, seedCharacter } from "../src/seed.js";
import { validBriefInput } from "./helpers.js";

const bible = seedCharacter();

describe("buildImagePrompt / buildVideoPrompt", () => {
  it("builds an image prompt with character, style and 9:16", () => {
    const brief = createBrief(validBriefInput());
    const prompt = buildImagePrompt(brief, bible, brief.beats[0]);
    expect(prompt).toContain("Asha");
    expect(prompt).toContain("curly black hair");
    expect(prompt).toContain("warm documentary");
    expect(prompt).toContain("9:16");
    expect(prompt).toContain("teal");
  });

  it("builds a video prompt with motion and duration", () => {
    const brief = createBrief(validBriefInput());
    const prompt = buildVideoPrompt(brief, bible, brief.beats[0]);
    expect(prompt).toContain("zoom-in");
    expect(prompt).toContain("10s");
  });
});

describe("refinePrompt", () => {
  it("appends the character consistency block and negatives", () => {
    const out = refinePrompt("A rooftop at sunset.", bible);
    expect(out).toContain("Character consistency:");
    expect(out).toContain("curly black hair");
    expect(out).toContain("Avoid: no distorted faces");
  });

  it("is idempotent", () => {
    const once = refinePrompt("A rooftop at sunset.", bible);
    expect(refinePrompt(once, bible)).toBe(once);
  });
});

describe("scorePrompt", () => {
  it("scores a bare prompt low and a refined prompt high", () => {
    const bare = scorePrompt("A rooftop.", bible);
    const full = scorePrompt(refinePrompt(buildImagePrompt(seedBrief(), bible, seedBrief().beats[0]), bible), bible);
    expect(bare).toBeLessThan(60);
    expect(full).toBeGreaterThanOrEqual(90);
  });
});

describe("draftHooks", () => {
  it("drafts three hooks mentioning the topic", () => {
    const hooks = draftHooks("sunsets");
    expect(hooks).toHaveLength(3);
    expect(hooks.every((h) => h.includes("sunsets"))).toBe(true);
    expect(hooks[0]).toContain("3 things");
  });
});
