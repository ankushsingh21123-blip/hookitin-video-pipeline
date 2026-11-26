import { describe, expect, it } from "vitest";
import { matchTrends, scoreTrend } from "../src/trends.js";
import { seedTrends } from "../src/seed.js";

describe("scoreTrend", () => {
  it("scores a rising recent trend high and a falling old trend low", () => {
    const trends = seedTrends();
    const rising = trends.find((t) => t.id === "trend-mythology-60")!;
    const falling = { ...trends[0], id: "old", momentum: "falling" as const, observedAt: new Date(Date.now() - 40 * 86_400_000).toISOString() };
    expect(scoreTrend(rising)).toBe(90);
    expect(scoreTrend(falling)).toBe(25);
  });
});

describe("matchTrends", () => {
  it("ranks the physics trend first for a physics topic", () => {
    const matches = matchTrends("everyday physics in the kitchen", seedTrends());
    expect(matches[0].trend.id).toBe("trend-everyday-physics");
    expect(matches[0].matchedWords).toContain("physics");
  });

  it("returns matches sorted by score", () => {
    const matches = matchTrends("mythology stories", seedTrends());
    const scores = matches.map((m) => m.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(matches[0].trend.id).toBe("trend-mythology-60");
  });
});
