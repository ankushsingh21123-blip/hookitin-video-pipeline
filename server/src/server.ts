import { randomUUID } from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Brief, PromptVersion } from "./types.js";
import { createBrief, validateBrief, type BriefInput } from "./briefs.js";
import { buildImagePrompt, buildVideoPrompt, draftHooks, refinePrompt, scorePrompt } from "./prompts.js";
import { checkBrief } from "./consistency.js";
import { matchTrends, scoreTrend } from "./trends.js";
import { buildAssemblyPlan, buildShotsFromBrief } from "./ffmpeg.js";
import { planTts } from "./tts.js";
import { renderPlan } from "./render.js";
import { createReview, isOverdue, transitionReview } from "./queue.js";
import type { Store } from "./store.js";
import { refineWithGemini } from "./ai.js";
import { refinePromptViaService } from "./pythonClient.js";

export interface AppOptions {
  evidenceDir?: string;
  publicDir?: string;
}

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;
const wrap =
  (fn: AsyncHandler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };

export function createApp(store: Store, opts: AppOptions = {}): Express {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      service: "shortforge-api",
      store: process.env.DATABASE_URL ? "postgres" : "memory",
      pythonService: process.env.PYTHON_SERVICE_URL ?? "http://127.0.0.1:8000",
      gemini: process.env.GEMINI_API_KEY ? "configured" : "stub",
    });
  });

  app.get("/", (_req, res) => res.redirect("/demo"));

  if (opts.publicDir) {
    const publicDir = opts.publicDir;
    app.get("/demo", (_req, res) => res.sendFile(path.join(publicDir, "demo.html")));
  }
  if (opts.evidenceDir) {
    fs.mkdirSync(opts.evidenceDir, { recursive: true });
    app.use("/evidence", express.static(opts.evidenceDir));
  }

  app.get(
    "/api/characters",
    wrap(async (_req, res) => res.json(await store.listCharacters())),
  );

  app.get(
    "/api/trends",
    wrap(async (_req, res) => {
      const trends = await store.listTrends();
      res.json(trends.map((t) => ({ ...t, score: scoreTrend(t) })));
    }),
  );

  app.get(
    "/api/trends/match",
    wrap(async (req, res) => {
      const topic = String(req.query.topic ?? "");
      if (!topic) return res.status(400).json({ error: "topic query param is required" });
      res.json(matchTrends(topic, await store.listTrends()));
    }),
  );

  app.get(
    "/api/hooks",
    wrap(async (req, res) => {
      const topic = String(req.query.topic ?? "");
      if (!topic) return res.status(400).json({ error: "topic query param is required" });
      res.json({ topic, hooks: draftHooks(topic) });
    }),
  );

  app.get(
    "/api/briefs",
    wrap(async (_req, res) => res.json(await store.listBriefs())),
  );

  app.post(
    "/api/briefs",
    wrap(async (req, res) => {
      const input = req.body as BriefInput & { assignee?: string };
      const errors = validateBrief(input);
      if (errors.length > 0) return res.status(400).json({ errors });
      const brief = createBrief(input);
      await store.saveBrief(brief);
      await store.saveReview(createReview(brief.id, input.assignee ?? ""));
      res.status(201).json(brief);
    }),
  );

  const loadBrief = async (req: Request): Promise<Brief | null> =>
    store.getBrief(String(req.params.id));

  app.get(
    "/api/briefs/:id",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      res.json(brief);
    }),
  );

  app.post(
    "/api/briefs/:id/prompts",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      const { kind, beatIndex, refineVia } = req.body as {
        kind: "image" | "video";
        beatIndex: number;
        refineVia?: "rules" | "gemini" | "python";
      };
      if (kind !== "image" && kind !== "video")
        return res.status(400).json({ error: "kind must be 'image' or 'video'" });
      const beat = brief.beats[beatIndex];
      if (!beat) return res.status(400).json({ error: "beatIndex out of range" });
      const bible = await store.getCharacter(brief.characterId);
      if (!bible) return res.status(400).json({ error: "character bible not found" });
      const base = kind === "image" ? buildImagePrompt(brief, bible, beat) : buildVideoPrompt(brief, bible, beat);
      let refined = refinePrompt(base, bible);
      let source = "rules";
      let note = "Refined with deterministic rules.";
      if (refineVia === "gemini") {
        const result = await refineWithGemini(base, bible);
        refined = result.refined;
        source = result.mode;
        note = result.note;
      } else if (refineVia === "python") {
        const result = await refinePromptViaService(base, bible);
        refined = result.refined;
        source = result.source;
        note = result.note;
      }
      const existing = await store.listPrompts(brief.id);
      const prompt: PromptVersion = {
        id: randomUUID(),
        briefId: brief.id,
        kind,
        text: refined,
        version: existing.length + 1,
        refinedFrom: base,
        score: scorePrompt(refined, bible),
        createdAt: new Date().toISOString(),
      };
      await store.savePrompt(prompt);
      res.status(201).json({ prompt, source, note });
    }),
  );

  app.get(
    "/api/briefs/:id/prompts",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      res.json(await store.listPrompts(brief.id));
    }),
  );

  app.get(
    "/api/briefs/:id/consistency",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      const bible = await store.getCharacter(brief.characterId);
      if (!bible) return res.status(400).json({ error: "character bible not found" });
      const stored = await store.listPrompts(brief.id);
      const promptTexts = brief.beats.map((_, i) => {
        const match = stored.filter((p) => p.kind === "image")[i];
        return match ? match.text : refinePrompt(buildImagePrompt(brief, bible, brief.beats[i]), bible);
      });
      res.json(checkBrief(brief, bible, promptTexts));
    }),
  );

  app.post(
    "/api/briefs/:id/assembly",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      const shots = buildShotsFromBrief(brief);
      const plan = buildAssemblyPlan(brief, shots, {
        outputPath: `output-${brief.id.slice(0, 8)}.mp4`,
        srtPath: "captions.srt",
      });
      res.json(plan);
    }),
  );

  app.post(
    "/api/briefs/:id/tts",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      const bible = await store.getCharacter(brief.characterId);
      if (!bible) return res.status(400).json({ error: "character bible not found" });
      res.json(planTts(brief, bible));
    }),
  );

  app.post(
    "/api/briefs/:id/render",
    wrap(async (req, res) => {
      const brief = await loadBrief(req);
      if (!brief) return res.status(404).json({ error: "brief not found" });
      const shots = buildShotsFromBrief(brief);
      const outputName = `demo-${brief.id.slice(0, 8)}.mp4`;
      const plan = buildAssemblyPlan(brief, shots, { outputPath: outputName, srtPath: "captions.srt" });
      const workdir = fs.mkdtempSync(path.join(os.tmpdir(), "shortforge-"));
      try {
        const result = await renderPlan(plan, workdir);
        let url: string | null = null;
        if (opts.evidenceDir) {
          fs.copyFileSync(result.outputPath, path.join(opts.evidenceDir, outputName));
          url = `/evidence/${outputName}`;
        }
        res.json({ ...result, url, plan });
      } finally {
        fs.rmSync(workdir, { recursive: true, force: true });
      }
    }),
  );

  app.get(
    "/api/queue",
    wrap(async (_req, res) => {
      const reviews = await store.listReviews();
      const now = new Date();
      res.json(
        reviews.map((r) => ({ ...r, overdue: isOverdue(r, now), revisions: r.revisions.length })),
      );
    }),
  );

  app.get(
    "/api/briefs/:id/review",
    wrap(async (req, res) => {
      const review = await store.getReview(String(req.params.id));
      if (!review) return res.status(404).json({ error: "review not found" });
      res.json(review);
    }),
  );

  app.post(
    "/api/queue/:briefId/transition",
    wrap(async (req, res) => {
      const review = await store.getReview(String(req.params.briefId));
      if (!review) return res.status(404).json({ error: "review not found" });
      const { to, by, note, changes } = req.body as {
        to: Brief["status"];
        by: string;
        note?: string;
        changes?: string[];
      };
      try {
        const next = transitionReview(review, to, by ?? "reviewer", note ?? "", changes ?? []);
        await store.saveReview(next);
        const brief = await store.getBrief(review.briefId);
        if (brief) {
          brief.status = to;
          brief.updatedAt = new Date().toISOString();
          await store.saveBrief(brief);
        }
        res.json(next);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
      }
    }),
  );

  app.use((_req, res) => res.status(404).json({ error: "not found" }));

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: err.message || "internal error" });
  });

  return app;
}
