import { randomUUID } from "node:crypto";
import type { Brief, BriefStatus, Language, Motion, Platform, ScriptBeat } from "./types.js";

export const PLATFORMS: Platform[] = ["youtube-shorts", "instagram-reels", "tiktok"];
export const MOTIONS: Motion[] = ["zoom-in", "zoom-out", "pan-left", "pan-right", "static"];

export const MAX_DURATION_SEC: Record<Platform, number> = {
  "youtube-shorts": 60,
  "instagram-reels": 90,
  tiktok: 60,
};

export function sumBeatDurations(beats: ScriptBeat[]): number {
  return beats.reduce((sum, b) => sum + b.durationSec, 0);
}

export interface BriefInput {
  title: string;
  topic: string;
  platform: Platform;
  language: Language;
  durationSec: number;
  hook: string;
  beats: Array<{
    text: string;
    durationSec: number;
    visual: string;
    motion: Motion;
    caption: string;
  }>;
  characterId: string;
  trendIds?: string[];
}

/** Returns a list of validation problems; empty means the brief is valid. */
export function validateBrief(input: BriefInput): string[] {
  const errors: string[] = [];
  if (!input.title || input.title.trim().length === 0) errors.push("title is required");
  if (input.title && input.title.length > 120) errors.push("title must be 120 characters or less");
  if (!input.topic || input.topic.trim().length === 0) errors.push("topic is required");
  if (!PLATFORMS.includes(input.platform)) errors.push(`platform must be one of ${PLATFORMS.join(", ")}`);
  if (input.language !== "en" && input.language !== "hi")
    errors.push("language must be 'en' or 'hi'");
  if (!Number.isInteger(input.durationSec) || input.durationSec < 5 || input.durationSec > 90)
    errors.push("durationSec must be an integer between 5 and 90");
  if (PLATFORMS.includes(input.platform) && input.durationSec > MAX_DURATION_SEC[input.platform])
    errors.push(`${input.platform} clips are at most ${MAX_DURATION_SEC[input.platform]} seconds`);
  if (!input.hook || input.hook.trim().length === 0) errors.push("hook is required (first 2 seconds)");
  if (input.hook && input.hook.length > 140) errors.push("hook must be 140 characters or less");
  if (!input.beats || input.beats.length === 0) errors.push("at least one script beat is required");
  if (input.beats && input.beats.length > 12) errors.push("at most 12 beats per brief");
  if (!input.characterId) errors.push("characterId is required");

  (input.beats ?? []).forEach((beat, i) => {
    const at = `beat ${i + 1}`;
    if (!beat.text || beat.text.trim().length === 0) errors.push(`${at}: text is required`);
    if (beat.text && beat.text.length > 280) errors.push(`${at}: text must be 280 characters or less`);
    if (!Number.isInteger(beat.durationSec) || beat.durationSec < 1 || beat.durationSec > 30)
      errors.push(`${at}: durationSec must be an integer between 1 and 30`);
    if (!beat.visual || beat.visual.trim().length === 0) errors.push(`${at}: visual is required`);
    if (!MOTIONS.includes(beat.motion)) errors.push(`${at}: motion must be one of ${MOTIONS.join(", ")}`);
    if (beat.caption && beat.caption.length > 80) errors.push(`${at}: caption must be 80 characters or less`);
  });

  if (input.beats && input.beats.length > 0 && Number.isInteger(input.durationSec)) {
    const sum = input.beats.reduce((s, b) => s + (Number.isInteger(b.durationSec) ? b.durationSec : 0), 0);
    if (Math.abs(sum - input.durationSec) > 3)
      errors.push(
        `beat durations sum to ${sum}s but durationSec is ${input.durationSec}s (must match within 3s)`,
      );
  }
  return errors;
}

export function createBrief(input: BriefInput): Brief {
  const errors = validateBrief(input);
  if (errors.length > 0) throw new Error(`Invalid brief: ${errors.join("; ")}`);
  const now = new Date().toISOString();
  const beats: ScriptBeat[] = input.beats.map((b) => ({
    id: randomUUID(),
    text: b.text.trim(),
    durationSec: b.durationSec,
    visual: b.visual.trim(),
    motion: b.motion,
    caption: (b.caption ?? "").trim(),
  }));
  const brief: Brief = {
    id: randomUUID(),
    title: input.title.trim(),
    topic: input.topic.trim(),
    platform: input.platform,
    language: input.language,
    durationSec: input.durationSec,
    hook: input.hook.trim(),
    beats,
    characterId: input.characterId,
    trendIds: input.trendIds ?? [],
    status: "draft" satisfies BriefStatus,
    createdAt: now,
    updatedAt: now,
  };
  return brief;
}
