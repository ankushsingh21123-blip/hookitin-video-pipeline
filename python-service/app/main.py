"""ShortForge ai-service (FastAPI): prompt refinement, consistency checks,
trend matching and TTS chunking. Pure rules in app/logic.py; this file is
only the HTTP surface. Run: uvicorn app.main:app --port 8000"""

from __future__ import annotations

from fastapi import FastAPI
from pydantic import BaseModel

from .logic import check_consistency, chunk_script, match_trends, refine_prompt, score_prompt

app = FastAPI(title="shortforge-ai-service", version="1.0.0")


class Bible(BaseModel):
    id: str
    name: str
    role: str
    visualTraits: list[str]
    palette: list[str]
    style: str
    voiceId: str
    voiceLang: str
    negativePrompts: list[str]


class RefineIn(BaseModel):
    text: str
    bible: Bible


class ScoreIn(BaseModel):
    text: str
    bible: Bible


class BriefIn(BaseModel):
    id: str
    title: str
    topic: str
    platform: str
    language: str
    durationSec: int
    hook: str
    beats: list[dict]
    characterId: str
    trendIds: list[str] = []
    status: str = "draft"
    createdAt: str = ""
    updatedAt: str = ""


class ConsistencyIn(BaseModel):
    brief: BriefIn
    bible: Bible
    prompts: list[str] = []


class TrendIn(BaseModel):
    id: str
    title: str
    format: str
    platform: str
    momentum: str
    observedAt: str
    notes: str
    exampleHooks: list[str]


class MatchIn(BaseModel):
    topic: str
    trends: list[TrendIn]


class ChunkIn(BaseModel):
    text: str
    max_chars: int = 180


@app.get("/health")
def health() -> dict:
    return {"ok": True, "service": "shortforge-ai-service"}


@app.post("/refine-prompt")
def refine(payload: RefineIn) -> dict:
    bible = payload.bible.model_dump()
    refined = refine_prompt(payload.text, bible)
    return {"refined": refined, "score": score_prompt(refined, bible)}


@app.post("/score-prompt")
def score(payload: ScoreIn) -> dict:
    return {"score": score_prompt(payload.text, payload.bible.model_dump())}


@app.post("/consistency-check")
def consistency(payload: ConsistencyIn) -> dict:
    return check_consistency(
        payload.brief.model_dump(), payload.bible.model_dump(), payload.prompts
    )


@app.post("/trends/match")
def trends_match(payload: MatchIn) -> list[dict]:
    return match_trends(payload.topic, [t.model_dump() for t in payload.trends])


@app.post("/tts/chunk")
def tts_chunk(payload: ChunkIn) -> dict:
    return {"chunks": chunk_script(payload.text, payload.max_chars)}
