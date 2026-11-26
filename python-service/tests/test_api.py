from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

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


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"ok": True, "service": "shortforge-ai-service"}


def test_refine_prompt_endpoint():
    res = client.post("/refine-prompt", json={"text": "A rooftop at sunset.", "bible": BIBLE})
    assert res.status_code == 200
    body = res.json()
    assert "Character consistency:" in body["refined"]
    assert body["score"] >= 80


def test_score_prompt_endpoint():
    res = client.post("/score-prompt", json={"text": "A rooftop.", "bible": BIBLE})
    assert res.status_code == 200
    assert res.json()["score"] == 40


def test_consistency_check_endpoint():
    brief = {
        "id": "b1", "title": "t", "topic": "why sunsets turn orange",
        "platform": "youtube-shorts", "language": "en", "durationSec": 10,
        "hook": "Why do sunsets turn orange?",
        "beats": [{"visual": "Asha with curly black hair on a rooftop", "caption": "Low sun"}],
        "characterId": "char-asha",
    }
    res = client.post("/consistency-check", json={
        "brief": brief, "bible": BIBLE,
        "prompts": ["Asha with curly black hair on a rooftop, warm documentary style"],
    })
    assert res.status_code == 200
    assert res.json()["score"] == 100


def test_tts_chunk_endpoint():
    res = client.post("/tts/chunk", json={"text": "Hello world. Short and sweet.", "max_chars": 180})
    assert res.status_code == 200
    assert res.json()["chunks"] == ["Hello world. Short and sweet."]


def test_trends_match_endpoint():
    res = client.post("/trends/match", json={
        "topic": "everyday physics in the kitchen",
        "trends": [{
            "id": "t1", "title": "Everyday physics", "format": "kitchen physics",
            "platform": "tiktok", "momentum": "stable",
            "observedAt": "2026-11-20T00:00:00+00:00", "notes": "physics demos",
            "exampleHooks": ["Your pressure cooker is a physics lab"],
        }],
    })
    assert res.status_code == 200
    body = res.json()
    assert len(body) == 1
    assert body[0]["trend"]["id"] == "t1"
