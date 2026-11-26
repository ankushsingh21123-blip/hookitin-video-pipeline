import { describe, expect, it, vi } from "vitest";
import { callAiService, refinePromptViaService } from "../src/pythonClient.js";
import { seedCharacter } from "../src/seed.js";

const bible = seedCharacter();

describe("callAiService", () => {
  it("returns ok:false when the service is unreachable", async () => {
    const failing = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const result = await callAiService("/refine-prompt", { text: "x" }, "http://127.0.0.1:9", 1000, failing);
    expect(result.ok).toBe(false);
  });

  it("returns ok:false on a non-200 status", async () => {
    const bad = vi.fn(async () => ({ ok: false, status: 500 })) as unknown as typeof fetch;
    const result = await callAiService("/refine-prompt", {}, "http://127.0.0.1:8000", 1000, bad);
    expect(result).toEqual({ ok: false, error: "ai-service returned HTTP 500" });
  });
});

describe("refinePromptViaService", () => {
  it("uses the Python service when it answers", async () => {
    const ok = vi.fn(async () => ({
      ok: true,
      json: async () => ({ refined: "refined by python service" }),
    })) as unknown as typeof fetch;
    const result = await refinePromptViaService("A rooftop.", bible, "http://127.0.0.1:8000", ok);
    expect(result.source).toBe("python-service");
    expect(result.refined).toBe("refined by python service");
  });

  it("falls back to local rules when the service is down", async () => {
    const failing = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const result = await refinePromptViaService("A rooftop.", bible, "http://127.0.0.1:9", failing);
    expect(result.source).toBe("local-fallback");
    expect(result.refined).toContain("Character consistency:");
  });
});
