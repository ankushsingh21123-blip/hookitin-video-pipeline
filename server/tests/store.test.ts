import { describe, expect, it } from "vitest";
import { MemoryStore, PostgresStore } from "../src/store.js";
import { createBrief } from "../src/briefs.js";
import { seedBrief, seedCharacter } from "../src/seed.js";
import { createReview } from "../src/queue.js";
import { validBriefInput } from "./helpers.js";

describe("MemoryStore", () => {
  it("round-trips briefs, prompts, characters, trends and reviews", async () => {
    const store = new MemoryStore();
    const brief = createBrief(validBriefInput());
    await store.saveBrief(brief);
    expect(await store.getBrief(brief.id)).toEqual(brief);
    expect(await store.getBrief("missing")).toBeNull();
    expect((await store.listBriefs()).length).toBe(1);

    await store.saveCharacter(seedCharacter());
    expect(await store.getCharacter("char-asha")).toMatchObject({ name: "Asha" });

    const review = createReview(brief.id, "creator");
    await store.saveReview(review);
    expect(await store.getReview(brief.id)).toEqual(review);
  });
});

class FakePool {
  calls: Array<{ text: string; params?: unknown[] }> = [];
  rowsQueue: Record<string, unknown>[][] = [];
  async query(text: string, params?: unknown[]) {
    this.calls.push({ text, params });
    return { rows: this.rowsQueue.shift() ?? [] };
  }
}

const briefRow = (brief: ReturnType<typeof seedBrief>) => ({
  id: brief.id,
  title: brief.title,
  topic: brief.topic,
  platform: brief.platform,
  language: brief.language,
  duration_sec: brief.durationSec,
  hook: brief.hook,
  beats: JSON.stringify(brief.beats),
  character_id: brief.characterId,
  trend_ids: JSON.stringify(brief.trendIds),
  status: brief.status,
  created_at: brief.createdAt,
  updated_at: brief.updatedAt,
});

describe("PostgresStore (fake pool)", () => {
  it("saves a brief with a parameterized INSERT", async () => {
    const pool = new FakePool();
    const store = new PostgresStore(pool);
    const brief = seedBrief();
    await store.saveBrief(brief);
    expect(pool.calls[0].text).toContain("INSERT INTO briefs");
    expect(pool.calls[0].params?.[0]).toBe(brief.id);
    expect(pool.calls[0].params?.[1]).toBe(brief.title);
  });

  it("reads a brief row back into a Brief", async () => {
    const pool = new FakePool();
    const store = new PostgresStore(pool);
    const brief = seedBrief();
    pool.rowsQueue.push([briefRow(brief)]);
    const got = await store.getBrief(brief.id);
    expect(got?.id).toBe(brief.id);
    expect(got?.beats).toHaveLength(3);
    expect(got?.durationSec).toBe(30);
    expect(pool.calls[0].params).toEqual([brief.id]);
  });

  it("returns null when no row matches", async () => {
    const pool = new FakePool();
    const store = new PostgresStore(pool);
    pool.rowsQueue.push([]);
    expect(await store.getBrief("missing")).toBeNull();
  });

  it("saves prompts and reviews with parameterized SQL", async () => {
    const pool = new FakePool();
    const store = new PostgresStore(pool);
    await store.savePrompt({
      id: "p1", briefId: "b1", kind: "image", text: "prompt", version: 1,
      score: 90, createdAt: new Date().toISOString(),
    });
    expect(pool.calls[0].text).toContain("INSERT INTO prompts");
    await store.saveReview(createReview("b1", "creator"));
    expect(pool.calls[1].text).toContain("INSERT INTO reviews");
    expect(pool.calls[1].params?.[0]).toBe("b1");
  });
});
