"""Pure prompt / consistency / trend / TTS-chunking rules for the ShortForge
ai-service. These mirror the TypeScript rules in server/src/ so the two
services agree; the Node orchestrator falls back to its local copy when this
service is down."""

from __future__ import annotations

import re
from datetime import datetime, timezone

CONSISTENCY_MARKER = "Character consistency:"

STOPWORDS = {
    "the", "and", "for", "with", "about", "how", "why", "what", "this", "that",
    "your", "you", "into", "from", "explained", "seconds", "days",
}


def trait_keywords(bible: dict) -> list[str]:
    words: list[str] = []
    for trait in bible.get("visualTraits", []):
        for w in re.split(r"[^a-z]+", trait.lower()):
            if len(w) >= 4 and w not in words:
                words.append(w)
    return words


def refine_prompt(text: str, bible: dict) -> str:
    """Append the character-bible consistency block + negative prompts. Idempotent."""
    trimmed = text.strip()
    if CONSISTENCY_MARKER in trimmed:
        return trimmed
    block = (
        f"{CONSISTENCY_MARKER} {bible['name']} — {', '.join(bible['visualTraits'])}. "
        f"Style: {bible['style']}. Palette: {', '.join(bible['palette'])}. "
        f"Avoid: {'; '.join(bible['negativePrompts'])}."
    )
    return f"{trimmed} {block}"


def score_prompt(text: str, bible: dict) -> int:
    """Deterministic 0-100 heuristic: character tokens, style, palette, length, negatives."""
    lower = text.lower()
    score = 40
    if any(w in lower for w in trait_keywords(bible)):
        score += 15
    style_words = [w for w in re.split(r"[^a-z]+", bible["style"].lower()) if len(w) >= 4]
    if style_words and style_words[0] in lower:
        score += 10
    if any(p.lower() in lower for p in bible.get("palette", [])):
        score += 10
    if 80 <= len(text) <= 500:
        score += 10
    if "avoid:" in lower:
        score += 10
    if "9:16" in lower:
        score += 5
    return min(100, score)


def _topic_words(text: str) -> list[str]:
    return [w for w in re.split(r"[^a-z]+", text.lower()) if len(w) >= 3]


def check_consistency(brief: dict, bible: dict, prompts: list[str]) -> dict:
    """Check a brief against its character bible. Returns {briefId, characterId, score, violations}."""
    violations: list[dict] = []
    keywords = trait_keywords(bible)
    style_words = [w for w in re.split(r"[^a-z]+", bible["style"].lower()) if len(w) >= 4]
    style_token = style_words[0] if style_words else None

    for i, beat in enumerate(brief.get("beats", [])):
        haystack = f"{beat.get('visual', '')} {prompts[i] if i < len(prompts) else ''}".lower()
        if keywords and not any(k in haystack for k in keywords):
            violations.append({
                "type": "missing-character-token",
                "severity": "high",
                "message": f"Beat {i + 1} visual/prompt does not mention any character trait of {bible['name']} ({', '.join(keywords)}).",
            })
        caption = beat.get("caption", "") or ""
        if len(caption) > 60:
            violations.append({
                "type": "caption-too-long",
                "severity": "medium",
                "message": f"Beat {i + 1} caption is {len(caption)} chars (keep captions under 60 for readability).",
            })

    if bible.get("voiceLang") != brief.get("language"):
        violations.append({
            "type": "voice-language-mismatch",
            "severity": "high",
            "message": f"Character voice is {bible.get('voiceLang')} ({bible.get('voiceId')}) but the brief is in {brief.get('language')}.",
        })

    topic = _topic_words(brief.get("topic", ""))
    hook_words = _topic_words(brief.get("hook", ""))
    if topic and not any(w in hook_words for w in topic):
        violations.append({
            "type": "hook-off-topic",
            "severity": "low",
            "message": "Hook does not mention any word from the topic.",
        })

    if style_token and prompts and not any(style_token in p.lower() for p in prompts):
        violations.append({
            "type": "style-missing",
            "severity": "medium",
            "message": f'No prompt mentions the bible style token "{style_token}".',
        })

    penalty = sum(
        15 if v["severity"] == "high" else 8 if v["severity"] == "medium" else 4
        for v in violations
    )
    return {
        "briefId": brief.get("id"),
        "characterId": bible.get("id"),
        "score": max(0, 100 - penalty),
        "violations": violations,
    }


def score_trend(trend: dict, now: datetime | None = None) -> int:
    now = now or datetime.now(timezone.utc)
    base = {"rising": 70, "stable": 50, "falling": 25}.get(trend.get("momentum"), 25)
    observed = datetime.fromisoformat(trend["observedAt"].replace("Z", "+00:00"))
    age_days = (now - observed).total_seconds() / 86400
    recency = 20 if age_days <= 7 else 10 if age_days <= 30 else 0
    return min(100, base + recency)


def match_trends(topic: str, trends: list[dict], now: datetime | None = None) -> list[dict]:
    words = [w for w in re.split(r"[^a-z]+", topic.lower()) if len(w) >= 3 and w not in STOPWORDS]
    scored = []
    for trend in trends:
        haystack = f"{trend['title']} {trend['format']} {trend['notes']} {' '.join(trend['exampleHooks'])}".lower()
        matched = [w for w in words if w in haystack]
        score = round((len(matched) * 20 + score_trend(trend, now) * 0.3) * 10) / 10
        if score > 0:
            scored.append({"trend": trend, "score": score, "matchedWords": matched})
    scored.sort(key=lambda m: m["score"], reverse=True)
    return scored


def chunk_script(text: str, max_chars: int = 180) -> list[str]:
    """Split a script into utterances at sentence boundaries, each <= max_chars."""
    sentences = [s.strip() for s in re.split(r"(?<=[.!?।])\s+", text) if s.strip()]
    chunks: list[str] = []
    for sentence in sentences:
        if len(sentence) <= max_chars:
            if chunks and len(chunks[-1]) + 1 + len(sentence) <= max_chars:
                chunks[-1] = f"{chunks[-1]} {sentence}"
            else:
                chunks.append(sentence)
        else:
            for part in re.split(r",\s+", sentence):
                if len(part) <= max_chars:
                    chunks.append(part)
                else:
                    current = ""
                    for word in part.split():
                        if current and len(f"{current} {word}") > max_chars:
                            chunks.append(current)
                            current = word
                        else:
                            current = f"{current} {word}".strip()
                    if current:
                        chunks.append(current)
    return chunks
