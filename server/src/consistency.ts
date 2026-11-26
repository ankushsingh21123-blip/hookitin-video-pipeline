import type { Brief, CharacterBible, ConsistencyReport, ConsistencyViolation } from "./types.js";

/** Distinctive keywords (>=4 letters) from the character's visual traits. */
export function traitKeywords(bible: CharacterBible): string[] {
  const words = bible.visualTraits
    .flatMap((t) => t.toLowerCase().split(/[^a-z]+/))
    .filter((w) => w.length >= 4);
  return [...new Set(words)];
}

function topicWords(topic: string): string[] {
  return topic
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3);
}

/**
 * Character / visual consistency check for a brief against its bible.
 * promptTexts are the (refined) image/video prompts for the brief's beats.
 */
export function checkBrief(
  brief: Brief,
  bible: CharacterBible,
  promptTexts: string[],
): ConsistencyReport {
  const violations: ConsistencyViolation[] = [];
  const keywords = traitKeywords(bible);
  const styleToken = bible.style.toLowerCase().split(/[^a-z]+/).find((w) => w.length >= 4);

  brief.beats.forEach((beat, i) => {
    const haystack = `${beat.visual} ${(promptTexts[i] ?? "")}`.toLowerCase();
    if (keywords.length > 0 && !keywords.some((k) => haystack.includes(k))) {
      violations.push({
        type: "missing-character-token",
        severity: "high",
        message: `Beat ${i + 1} visual/prompt does not mention any character trait of ${bible.name} (${keywords.join(", ")}).`,
      });
    }
    if (beat.caption && beat.caption.length > 60) {
      violations.push({
        type: "caption-too-long",
        severity: "medium",
        message: `Beat ${i + 1} caption is ${beat.caption.length} chars (keep captions under 60 for readability).`,
      });
    }
  });

  if (bible.voiceLang !== brief.language) {
    violations.push({
      type: "voice-language-mismatch",
      severity: "high",
      message: `Character voice is ${bible.voiceLang} (${bible.voiceId}) but the brief is in ${brief.language}.`,
    });
  }

  const hookWords = topicWords(brief.hook);
  const topic = topicWords(brief.topic);
  if (topic.length > 0 && !topic.some((w) => hookWords.includes(w))) {
    violations.push({
      type: "hook-off-topic",
      severity: "low",
      message: "Hook does not mention any word from the topic.",
    });
  }

  if (styleToken && promptTexts.length > 0 && !promptTexts.some((p) => p.toLowerCase().includes(styleToken))) {
    violations.push({
      type: "style-missing",
      severity: "medium",
      message: `No prompt mentions the bible style token "${styleToken}".`,
    });
  }

  const penalty = violations.reduce(
    (sum, v) => sum + (v.severity === "high" ? 15 : v.severity === "medium" ? 8 : 4),
    0,
  );
  return {
    briefId: brief.id,
    characterId: bible.id,
    score: Math.max(0, 100 - penalty),
    violations,
  };
}
