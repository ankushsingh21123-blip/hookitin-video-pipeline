import type { Brief, CharacterBible, ScriptBeat } from "./types.js";

/**
 * Prompt drafting / refinement for AI image & video generation.
 * Rule-based and deterministic. When GEMINI_API_KEY is set, ai.ts can ask
 * Gemini to refine further; the rules here are always applied as the base.
 */

export function buildImagePrompt(brief: Brief, bible: CharacterBible, beat: ScriptBeat): string {
  return [
    `${beat.visual}, featuring ${bible.name} (${bible.visualTraits.join(", ")}),`,
    `${bible.style} style, palette ${bible.palette.join(", ")},`,
    `vertical 9:16 composition for a ${brief.platform} short-form video still,`,
    `realistic, high detail, no text in the image.`,
  ].join(" ");
}

export function buildVideoPrompt(brief: Brief, bible: CharacterBible, beat: ScriptBeat): string {
  return [
    `Short realistic video clip: ${beat.visual}.`,
    `Character ${bible.name} (${bible.visualTraits.join(", ")}), ${bible.style} style.`,
    `Camera motion: ${beat.motion}. Duration ${beat.durationSec}s, vertical 9:16,`,
    `smooth natural movement, consistent with the character bible.`,
  ].join(" ");
}

const CONSISTENCY_MARKER = "Character consistency:";

/** Append the character-bible consistency block + negative prompts. Idempotent. */
export function refinePrompt(text: string, bible: CharacterBible): string {
  const trimmed = text.trim();
  if (trimmed.includes(CONSISTENCY_MARKER)) return trimmed;
  const block = [
    `${CONSISTENCY_MARKER} ${bible.name} — ${bible.visualTraits.join(", ")}.`,
    `Style: ${bible.style}. Palette: ${bible.palette.join(", ")}.`,
    `Avoid: ${bible.negativePrompts.join("; ")}.`,
  ].join(" ");
  return `${trimmed} ${block}`;
}

/** Deterministic 0-100 heuristic: character tokens, style, palette, length, negatives. */
export function scorePrompt(text: string, bible: CharacterBible): number {
  const lower = text.toLowerCase();
  let score = 40;
  const traitWords = bible.visualTraits
    .flatMap((t) => t.toLowerCase().split(/[^a-z]+/))
    .filter((w) => w.length >= 4);
  if (traitWords.some((w) => lower.includes(w))) score += 15;
  const styleToken = bible.style.toLowerCase().split(/[^a-z]+/).find((w) => w.length >= 4);
  if (styleToken && lower.includes(styleToken)) score += 10;
  if (bible.palette.some((p) => lower.includes(p.toLowerCase()))) score += 10;
  if (text.length >= 80 && text.length <= 500) score += 10;
  if (lower.includes("avoid:")) score += 10;
  if (lower.includes("9:16")) score += 5;
  return Math.min(100, score);
}

/** Rule-based hook drafts for a topic (number-first, question, bold claim). */
export function draftHooks(topic: string): string[] {
  const t = topic.trim();
  return [
    `3 things about ${t} nobody tells you`,
    `Stop getting ${t} wrong — do this instead`,
    `I tried ${t} for 7 days. Here's what happened`,
  ];
}
