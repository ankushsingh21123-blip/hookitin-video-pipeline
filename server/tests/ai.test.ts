import { describe, expect, it, vi } from "vitest";
import { refineWithGemini } from "../src/ai.js";
import { seedCharacter } from "../src/seed.js";

const bible = seedCharacter();

describe("refineWithGemini", () => {
  it("uses the labelled stub when no API key is set", async () => {
    const result = await refineWithGemini("A rooftop at sunset.", bible, undefined);
    expect(result.mode).toBe("stub");
    expect(result.refined).toContain("Character consistency:");
    expect(result.note).toContain("No GEMINI_API_KEY");
  });

  it("uses Gemini when the call succeeds", async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "Gemini refined text about Asha, warm documentary style, palette teal, 9:16" }] } }],
      }),
    })) as unknown as typeof fetch;
    const result = await refineWithGemini("A rooftop.", bible, "fake-key", fetchFn);
    expect(result.mode).toBe("gemini");
    expect(result.refined).toContain("Gemini refined text");
    expect(result.refined).toContain("Character consistency:");
  });

  it("falls back to the stub when Gemini fails", async () => {
    const failing = vi.fn(async () => {
      throw new Error("network down");
    }) as unknown as typeof fetch;
    const result = await refineWithGemini("A rooftop.", bible, "fake-key", failing);
    expect(result.mode).toBe("stub");
    expect(result.note).toContain("Gemini call failed");

    const badStatus = vi.fn(async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
    const result2 = await refineWithGemini("A rooftop.", bible, "fake-key", badStatus);
    expect(result2.mode).toBe("stub");
    expect(result2.note).toContain("HTTP 500");
  });
});
