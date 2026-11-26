import type { Brief, CharacterBible, Language, TtsPlan, Utterance } from "./types.js";

/**
 * Local TTS plan (Kokoro, Apache 2.0). Plan-only: Kokoro is not installed on
 * this VM, so no audio is actually synthesized here. English and Hindi only —
 * no clean CPU/permissive Telugu/Kannada TTS was verified.
 */
export const KOKORO_VOICES: Record<Language, string> = {
  en: "af_heart",
  hi: "hf_alpha",
};

/** Heuristic speaking rate used for timing estimates (chars per second). */
export const CHARS_PER_SEC: Record<Language, number> = { en: 13.5, hi: 11 };

/** Split a script into utterances at sentence boundaries, each <= maxChars. */
export function chunkScript(text: string, maxChars = 180): string[] {
  const sentences = text
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      const last = chunks[chunks.length - 1];
      if (last && last.length + 1 + sentence.length <= maxChars) {
        chunks[chunks.length - 1] = `${last} ${sentence}`;
      } else {
        chunks.push(sentence);
      }
    } else {
      // Very long sentence: split on commas, then on words.
      for (const part of sentence.split(/,\s+/)) {
        if (part.length <= maxChars) {
          chunks.push(part);
        } else {
          let current = "";
          for (const word of part.split(/\s+/)) {
            if ((current + " " + word).trim().length > maxChars && current) {
              chunks.push(current.trim());
              current = word;
            } else {
              current = `${current} ${word}`.trim();
            }
          }
          if (current) chunks.push(current.trim());
        }
      }
    }
  }
  return chunks;
}

export function estimateDurationSec(text: string, lang: Language): number {
  return Math.round((text.length / CHARS_PER_SEC[lang]) * 10) / 10;
}

/** Build the TTS plan for a brief: one utterance per script chunk. */
export function planTts(brief: Brief, bible: CharacterBible): TtsPlan {
  const voice = bible.voiceId || KOKORO_VOICES[brief.language];
  const lang = brief.language;
  const utterances: Utterance[] = [];
  for (const beat of brief.beats) {
    for (const chunk of chunkScript(beat.text)) {
      utterances.push({
        text: chunk,
        voice,
        lang,
        estDurationSec: estimateDurationSec(chunk, lang),
      });
    }
  }
  const totalEstSec = Math.round(utterances.reduce((s, u) => s + u.estDurationSec, 0) * 10) / 10;
  const warnings: string[] = [];
  if (totalEstSec > brief.durationSec * 1.1) {
    warnings.push(
      `Estimated narration ${totalEstSec}s exceeds the ${brief.durationSec}s clip by more than 10% — trim the script or slow the pacing.`,
    );
  }
  if (voice !== KOKORO_VOICES[lang]) {
    warnings.push(`Voice ${voice} is not the default Kokoro voice for ${lang} (${KOKORO_VOICES[lang]}).`);
  }
  return { briefId: brief.id, voice, lang, utterances, totalEstSec, warnings };
}
