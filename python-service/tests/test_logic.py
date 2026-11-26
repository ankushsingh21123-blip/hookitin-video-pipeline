from datetime import datetime, timedelta, timezone

from app.logic import (
    check_consistency,
    chunk_script,
    match_trends,
    refine_prompt,
    score_prompt,
    score_trend,
)

BIBLE = {
    "id": "char-asha",
    "name": "Asha",
    "role": "Curious science explainer",
    "visualTraits": ["curly black hair", "round glasses", "teal kurta", "warm smile"],
    "palette": ["teal", "amber", "cream"],
    "style": "warm documentary, soft daylight",
    "voiceId": "af_heart",
    "voiceLang": "en",
    "negativePrompts": ["no distorted faces", "no extra fingers", "no watermark"],
}


def test_refine_prompt_appends_bible_block():
    out = refine_prompt("A rooftop at sunset.", BIBLE)
    assert "Character consistency:" in out
    assert "Asha" in out
    assert "curly black hair" in out
    assert "Avoid: no distorted faces" in out


def test_refine_prompt_is_idempotent():
    once = refine_prompt("A rooftop at sunset.", BIBLE)
    assert refine_prompt(once, BIBLE) == once


def test_score_prompt_rewards_complete_prompts():
    bare = "A rooftop."
    full = refine_prompt(
        "Asha with curly black hair and round glasses on a rooftop at sunset, warm documentary style, palette teal, vertical 9:16 composition",
        BIBLE,
    )
    assert score_prompt(full, BIBLE) > score_prompt(bare, BIBLE)
    assert score_prompt(full, BIBLE) >= 90


def test_check_consistency_clean_brief_scores_100():
    brief = {
        "id": "b1",
        "topic": "why sunsets turn orange",
        "language": "en",
        "hook": "Why do sunsets turn orange? Here's the answer.",
        "beats": [
            {"visual": "Asha with curly black hair on a rooftop", "caption": "Low sun, long trip"},
            {"visual": "Asha holding a prism in warm light", "caption": "Blue scatters away"},
        ],
    }
    prompts = [
        "Asha with curly black hair on a rooftop, warm documentary style",
        "Asha holding a prism, warm documentary style",
    ]
    report = check_consistency(brief, BIBLE, prompts)
    assert report["score"] == 100
    assert report["violations"] == []


def test_check_consistency_flags_missing_character_and_voice_mismatch():
    brief = {
        "id": "b2",
        "topic": "why sunsets turn orange",
        "language": "hi",
        "hook": "Why do sunsets turn orange?",
        "beats": [{"visual": "A generic city skyline", "caption": "x" * 70}],
    }
    report = check_consistency(brief, BIBLE, ["A generic city skyline"])
    types = {v["type"] for v in report["violations"]}
    assert "missing-character-token" in types
    assert "voice-language-mismatch" in types
    assert "caption-too-long" in types
    assert "style-missing" in types
    assert report["score"] < 60


def test_score_trend_rising_and_recent_beats_falling_and_old():
    now = datetime.now(timezone.utc)
    rising = {"momentum": "rising", "observedAt": (now - timedelta(days=1)).isoformat()}
    falling = {"momentum": "falling", "observedAt": (now - timedelta(days=40)).isoformat()}
    assert score_trend(rising, now) == 90
    assert score_trend(falling, now) == 25


def test_match_trends_ranks_by_keyword_overlap():
    now = datetime.now(timezone.utc)
    trends = [
        {"id": "t1", "title": "Mythology in 60 seconds", "format": "myth retelling",
         "platform": "youtube-shorts", "momentum": "rising",
         "observedAt": (now - timedelta(days=2)).isoformat(), "notes": "myth stories",
         "exampleHooks": ["The Ramayana in 60 seconds"]},
        {"id": "t2", "title": "Everyday physics", "format": "kitchen physics",
         "platform": "tiktok", "momentum": "stable",
         "observedAt": (now - timedelta(days=9)).isoformat(), "notes": "physics demos",
         "exampleHooks": ["Your pressure cooker is a physics lab"]},
    ]
    matches = match_trends("why sunsets turn orange physics", trends, now)
    assert matches[0]["trend"]["id"] == "t2"
    assert "physics" in matches[0]["matchedWords"]


def test_chunk_script_splits_at_sentences_and_caps_length():
    text = "First sentence here. Second sentence follows! " + "word " * 60 + "end."
    chunks = chunk_script(text, 180)
    assert len(chunks) >= 3
    assert all(len(c) <= 180 for c in chunks)
    assert " ".join(chunks).replace("  ", " ").strip() != ""


def test_chunk_script_short_text_is_one_chunk():
    assert chunk_script("Hello world. Short and sweet.") == ["Hello world. Short and sweet."]
