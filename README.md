# ShortForge — AI short-form video pipeline

An end-to-end pipeline for producing short-form video (YouTube Shorts, Instagram
Reels, TikTok) from a script brief: prompt drafting/refinement, trend research,
character/visual consistency checks, programmatic FFmpeg assembly, local TTS
planning, and a review queue with revision tracking.

Built as a proof project for the **HookItIn AI Video Editor Internship**
(WFH, part-time, 3 months; fixed ₹20,000–30,000/mo + ₹2,000–5,000/mo
incentive). All demo content is fictional — no real people, channels, videos
or trends are referenced.

## How it maps to the role

| Role demand | What ShortForge does |
|---|---|
| Create engaging, realistic AI-generated videos | Script-to-video briefs; image/video prompts built from a character bible and refined (rules, Gemini, or the Python ai-service) |
| Edit short-form videos for social media | FFmpeg assembly: stills + programmatic motion (zoom/pan) + burned captions + silent-audio track, 1080×1920, 30 fps, H.264 |
| Write/refine AI prompts for high-quality realistic videos | Versioned prompts with a deterministic 0–100 quality score and a character-consistency block + negative prompts |
| Research viral trends/formats | Trend notes with momentum + recency scoring and keyword matching against a brief's topic |
| Experiment with new AI tools, styles, storytelling | Pluggable refinement backends (rules / Gemini / Python service) with automatic fallback |
| Maintain character/visual/quality consistency | Character bible + a consistency checker (missing character tokens, voice/language mismatch, long captions, off-topic hook, missing style) |
| Collaborate on viral concepts | Review queue: draft → in-review → approved/changes-requested (with revision rounds) → published, with overdue flagging |
| Deliver on time with revisions | Revision history per brief; queue shows what is waiting and for how long |

## Architecture

```
demo UI (/demo) ──► Node/TS API (server/) ──► Python ai-service (python-service/)
  Express + TypeScript      prompt refine · consistency · trends · TTS chunk
  briefs · prompts · trends · assembly · TTS plan · render · review queue
        │                                  ▲ falls back to local rules if down
        ├─► FFmpeg (real rendering: stills + zoompan + SRT captions)
        └─► Store: in-memory (default) or PostgreSQL (DATABASE_URL)
  Gemini (optional, GEMINI_API_KEY) — stub mode without a key
```

## Quickstart

```bash
# API (Node 20+)
cd server && npm install && npm run dev   # http://localhost:3000/demo

# ai-service (Python 3.12)
cd python-service && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8000

# Docker (all three services incl. Postgres)
docker compose up --build
```

## API (highlights)

| Endpoint | What it does |
|---|---|
| `GET /health` | Service + store + Gemini mode |
| `GET/POST /api/briefs` | Script-to-video briefs (validated: duration caps, beat sums) |
| `POST /api/briefs/:id/prompts` | Build + refine a prompt (`refineVia`: rules / gemini / python) |
| `GET /api/briefs/:id/consistency` | Character/visual consistency report (0–100) |
| `POST /api/briefs/:id/assembly` | FFmpeg assembly plan (argv + shell command) |
| `POST /api/briefs/:id/tts` | Kokoro TTS plan (utterances, voice, timing estimate) |
| `POST /api/briefs/:id/render` | Actually render the clip with FFmpeg → `evidence/` |
| `GET /api/queue`, `POST /api/queue/:briefId/transition` | Review queue + state machine |
| `GET /api/trends/match?topic=…`, `GET /api/hooks?topic=…` | Trend matching, hook drafts |

The Python service exposes the same rules at `POST /refine-prompt`,
`/score-prompt`, `/consistency-check`, `/trends/match`, `/tts/chunk`.

## Tests

- **Vitest (server): 63 tests** — briefs, prompts, trends, consistency, TTS,
  FFmpeg planning, a real 2-second FFmpeg render, review queue, memory +
  Postgres (fake-pool) stores, Gemini stub/live mocks, Python-service
  fallback, full HTTP API, and a Playwright end-to-end test in real Chromium.
- **pytest (python-service): 15 tests** — logic + API endpoints.

Run with `npm test` (server) and `.venv/bin/python -m pytest -q` (python-service).

Evidence: `evidence/demo-<brief>.mp4` is a real 30-second 1080×1920 clip
rendered by this pipeline from the seeded brief (placeholder stills in the
character palette + burned captions + silent audio).

## Honest limits

- **No AI video generation.** There is no free daily watermark-free
  commercially-licensed AI-video generator on no-GPU hardware, so this
  pipeline assembles real video from stills with FFmpeg (the verified $0
  workflow: stills + stock + programmatic motion + local TTS + burned
  captions). It never claims otherwise, and it never wires up a paid or
  watermarked generator.
- **CapCut is not used** (blocked in India since June 2020, non-commercial).
- **TTS is plan-only.** Kokoro (Apache 2.0) voices are selected
  (`af_heart` for English, `hf_alpha` for Hindi) and timings estimated, but
  no audio is synthesized on this VM — Kokoro is not installed here. English
  and Hindi only; no Telugu/Kannada TTS is claimed.
- **Gemini is stub mode without a key.** With `GEMINI_API_KEY` it calls
  Gemini REST (`gemini-3.6-flash`); on any failure it falls back to the
  rule-based refinement and says so.
- **Rendered stills are placeholders.** The render uses solid-colour stills
  from the character palette; real AI-generated stills would come from an
  image tool at production time.
- **Postgres path not live-tested.** The SQL is parameterized and unit-tested
  with a fake pool; no Postgres runs on this VM. The default in-memory store
  is what the tests and demo use.
- **Docker files written, not executed** (no Docker on this VM).
- **All demo content is fictional** — invented presenter "Asha", invented
  trends, invented briefs. No scraping, no real channels or users, no
  invented traction.
