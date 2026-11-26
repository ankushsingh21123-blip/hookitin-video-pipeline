import { describe, expect, it } from "vitest";
import { chunkScript, estimateDurationSec, planTts } from "../src/tts.js";
import { createBrief } from "../src/briefs.js";
import { seedBrief, seedCharacter } from "../src/seed.js";
import { validBriefInput } from "./helpers.js";

const bible = seedCharacter();

describe("chunkScript", () => {
  it("keeps a short script in one chunk", () => {
    expect(chunkScript("Hello world. Short and sweet.")).toEqual(["Hello world. Short and sweet."]);
  });

  it("splits long scripts into chunks under the cap", () => {
    const text = `First sentence here. Second sentence follows! ${"word ".repeat(60)}end.`;
    const chunks = chunkScript(text, 180);
    expect(chunks.length).toBeGreaterThanOrEqual(3);
    expect(chunks.every((c) => c.length <= 180)).toBe(true);
  });
});

describe("estimateDurationSec", () => {
  it("estimates ~10s for 135 English chars", () => {
    expect(estimateDurationSec("x".repeat(135), "en")).toBe(10);
  });
});

describe("planTts", () => {
  it("plans Kokoro English narration for the seed brief", () => {
    const plan = planTts(seedBrief(), bible);
    expect(plan.voice).toBe("af_heart");
    expect(plan.lang).toBe("en");
    expect(plan.utterances.length).toBeGreaterThan(0);
    expect(plan.totalEstSec).toBeGreaterThan(0);
    expect(plan.warnings).toEqual([]);
  });

  it("warns when narration overruns the clip", () => {
    const brief = createBrief(
      validBriefInput({
        durationSec: 30,
        beats: [0, 1, 2].map((i) => ({
          text: "word ".repeat(55).trim(),
          durationSec: 10,
          visual: "Asha on a rooftop",
          motion: "static" as const,
          caption: "caption",
        })),
      }),
    );
    const plan = planTts(brief, bible);
    expect(plan.warnings.some((w) => w.includes("exceeds"))).toBe(true);
  });

  it("uses the Hindi Kokoro voice for Hindi briefs", () => {
    const hindiBible = { ...bible, voiceId: "hf_alpha", voiceLang: "hi" as const };
    const brief = createBrief(validBriefInput({ language: "hi" }));
    const plan = planTts(brief, hindiBible);
    expect(plan.voice).toBe("hf_alpha");
    expect(plan.lang).toBe("hi");
  });
});
