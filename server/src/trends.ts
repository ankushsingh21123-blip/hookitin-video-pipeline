import type { TrendNote } from "./types.js";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "about", "how", "why", "what", "this", "that", "your", "you",
  "into", "from", "explained", "seconds", "days",
]);

function topicWords(topic: string): string[] {
  return topic
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/** 0-100: momentum base + recency bonus. */
export function scoreTrend(trend: TrendNote, now: Date = new Date()): number {
  const base = trend.momentum === "rising" ? 70 : trend.momentum === "stable" ? 50 : 25;
  const ageDays = (now.getTime() - new Date(trend.observedAt).getTime()) / 86_400_000;
  const recency = ageDays <= 7 ? 20 : ageDays <= 30 ? 10 : 0;
  return Math.min(100, base + recency);
}

export interface TrendMatch {
  trend: TrendNote;
  score: number;
  matchedWords: string[];
}

/** Rank trends by keyword overlap with the topic, trend score as tiebreak. */
export function matchTrends(topic: string, trends: TrendNote[], now: Date = new Date()): TrendMatch[] {
  const words = topicWords(topic);
  return trends
    .map((trend) => {
      const haystack = `${trend.title} ${trend.format} ${trend.notes} ${trend.exampleHooks.join(" ")}`.toLowerCase();
      const matched = words.filter((w) => haystack.includes(w));
      const score = matched.length * 20 + scoreTrend(trend, now) * 0.3;
      return { trend, score: Math.round(score * 10) / 10, matchedWords: matched };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score);
}
