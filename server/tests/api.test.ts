import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer, validBriefInput } from "./helpers.js";

let baseUrl = "";
let close: () => Promise<void> = async () => {};

beforeAll(async () => {
  const started = await startTestServer();
  baseUrl = started.baseUrl;
  close = started.close;
});

afterAll(async () => {
  await close();
});

async function api(path: string, opts?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, opts);
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, body };
}

describe("HTTP API", () => {
  it("GET /health reports the service and store", async () => {
    const { status, body } = await api("/health");
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.service).toBe("shortforge-api");
    expect(body.store).toBe("memory");
  });

  it("lists the seeded example brief", async () => {
    const { status, body } = await api("/api/briefs");
    expect(status).toBe(200);
    const briefs = body as unknown as Array<Record<string, unknown>>;
    expect(briefs).toHaveLength(1);
    expect(briefs[0].title).toBe("Why sunsets turn the sky orange");
  });

  it("creates a brief and rejects an invalid one", async () => {
    const { status, body } = await api("/api/briefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBriefInput({ title: "A second brief" })),
    });
    expect(status).toBe(201);
    expect((body as Record<string, unknown>).id).toBeTruthy();

    const bad = await api("/api/briefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validBriefInput({ title: "" })),
    });
    expect(bad.status).toBe(400);
    expect((bad.body as Record<string, unknown>).errors).toBeDefined();
  });

  it("returns 404 for an unknown brief", async () => {
    const { status } = await api("/api/briefs/nope");
    expect(status).toBe(404);
  });

  it("builds and scores a prompt for a beat", async () => {
    const { body } = await api("/api/briefs");
    const briefId = (body as unknown as Array<Record<string, unknown>>)[0].id as string;
    const { status, body: created } = await api(`/api/briefs/${briefId}/prompts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "image", beatIndex: 0 }),
    });
    expect(status).toBe(201);
    const prompt = (created as Record<string, unknown>).prompt as Record<string, unknown>;
    expect(prompt.score as number).toBeGreaterThan(0);
    expect((created as Record<string, unknown>).source).toBe("rules");
  });

  it("scores the seeded brief's consistency at 100", async () => {
    const { body } = await api("/api/briefs");
    const briefId = (body as unknown as Array<Record<string, unknown>>)[0].id as string;
    const { status, body: report } = await api(`/api/briefs/${briefId}/consistency`);
    expect(status).toBe(200);
    expect((report as Record<string, unknown>).score).toBe(100);
  });

  it("builds an assembly plan and a TTS plan", async () => {
    const { body } = await api("/api/briefs");
    const briefId = (body as unknown as Array<Record<string, unknown>>)[0].id as string;
    const assembly = await api(`/api/briefs/${briefId}/assembly`, { method: "POST" });
    expect(assembly.status).toBe(200);
    expect((assembly.body as Record<string, unknown>).totalDurationSec).toBe(30);
    const tts = await api(`/api/briefs/${briefId}/tts`, { method: "POST" });
    expect(tts.status).toBe(200);
    expect((tts.body as Record<string, unknown>).voice).toBe("af_heart");
  });

  it("walks the review queue end to end", async () => {
    const { body } = await api("/api/briefs");
    const briefId = (body as unknown as Array<Record<string, unknown>>)[0].id as string;

    const toReview = await api(`/api/queue/${briefId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "in-review", by: "creator" }),
    });
    expect(toReview.status).toBe(200);

    const noNote = await api(`/api/queue/${briefId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "changes-requested", by: "reviewer" }),
    });
    expect(noNote.status).toBe(400);

    const withNote = await api(`/api/queue/${briefId}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "changes-requested", by: "reviewer", note: "Hook is weak", changes: ["Rewrite the hook"] }),
    });
    expect(withNote.status).toBe(200);
    expect(((withNote.body as Record<string, unknown>).revisions as unknown[]).length).toBe(1);

    for (const to of ["in-review", "approved", "published"]) {
      const r = await api(`/api/queue/${briefId}/transition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, by: "reviewer" }),
      });
      expect(r.status).toBe(200);
    }
    const queue = await api("/api/queue");
    const mine = (queue.body as unknown as Array<Record<string, unknown>>).find((r) => r.briefId === briefId);
    expect(mine?.status).toBe("published");
  });

  it("matches trends and drafts hooks", async () => {
    const { body } = await api("/api/trends/match?topic=everyday%20physics%20in%20the%20kitchen");
    const matches = body as unknown as Array<Record<string, unknown>>;
    expect(matches[0].trend).toMatchObject({ id: "trend-everyday-physics" });
    const hooks = await api("/api/hooks?topic=sunsets");
    expect(((hooks.body as Record<string, unknown>).hooks as unknown[]).length).toBe(3);
  });
});
