import type {
  Brief,
  CharacterBible,
  PromptVersion,
  ReviewItem,
  TrendNote,
} from "./types.js";

export interface Store {
  saveBrief(brief: Brief): Promise<void>;
  getBrief(id: string): Promise<Brief | null>;
  listBriefs(): Promise<Brief[]>;
  savePrompt(prompt: PromptVersion): Promise<void>;
  listPrompts(briefId: string): Promise<PromptVersion[]>;
  saveCharacter(character: CharacterBible): Promise<void>;
  getCharacter(id: string): Promise<CharacterBible | null>;
  listCharacters(): Promise<CharacterBible[]>;
  saveTrend(trend: TrendNote): Promise<void>;
  listTrends(): Promise<TrendNote[]>;
  saveReview(review: ReviewItem): Promise<void>;
  getReview(briefId: string): Promise<ReviewItem | null>;
  listReviews(): Promise<ReviewItem[]>;
}

/** In-memory store — the default when DATABASE_URL is not set. */
export class MemoryStore implements Store {
  private briefs = new Map<string, Brief>();
  private prompts = new Map<string, PromptVersion[]>();
  private characters = new Map<string, CharacterBible>();
  private trends = new Map<string, TrendNote>();
  private reviews = new Map<string, ReviewItem>();

  async saveBrief(brief: Brief): Promise<void> {
    this.briefs.set(brief.id, structuredClone(brief));
  }
  async getBrief(id: string): Promise<Brief | null> {
    const b = this.briefs.get(id);
    return b ? structuredClone(b) : null;
  }
  async listBriefs(): Promise<Brief[]> {
    return [...this.briefs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((b) => structuredClone(b));
  }
  async savePrompt(prompt: PromptVersion): Promise<void> {
    const list = this.prompts.get(prompt.briefId) ?? [];
    list.push(structuredClone(prompt));
    this.prompts.set(prompt.briefId, list);
  }
  async listPrompts(briefId: string): Promise<PromptVersion[]> {
    return (this.prompts.get(briefId) ?? []).map((p) => structuredClone(p));
  }
  async saveCharacter(c: CharacterBible): Promise<void> {
    this.characters.set(c.id, structuredClone(c));
  }
  async getCharacter(id: string): Promise<CharacterBible | null> {
    const c = this.characters.get(id);
    return c ? structuredClone(c) : null;
  }
  async listCharacters(): Promise<CharacterBible[]> {
    return [...this.characters.values()].map((c) => structuredClone(c));
  }
  async saveTrend(t: TrendNote): Promise<void> {
    this.trends.set(t.id, structuredClone(t));
  }
  async listTrends(): Promise<TrendNote[]> {
    return [...this.trends.values()].map((t) => structuredClone(t));
  }
  async saveReview(r: ReviewItem): Promise<void> {
    this.reviews.set(r.briefId, structuredClone(r));
  }
  async getReview(briefId: string): Promise<ReviewItem | null> {
    const r = this.reviews.get(briefId);
    return r ? structuredClone(r) : null;
  }
  async listReviews(): Promise<ReviewItem[]> {
    return [...this.reviews.values()].map((r) => structuredClone(r));
  }
}

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS briefs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  platform TEXT NOT NULL,
  language TEXT NOT NULL,
  duration_sec INT NOT NULL,
  hook TEXT NOT NULL,
  beats JSONB NOT NULL,
  character_id TEXT NOT NULL,
  trend_ids JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS prompts (
  id TEXT PRIMARY KEY,
  brief_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL,
  version INT NOT NULL,
  refined_from TEXT,
  score INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  visual_traits JSONB NOT NULL,
  palette JSONB NOT NULL,
  style TEXT NOT NULL,
  voice_id TEXT NOT NULL,
  voice_lang TEXT NOT NULL,
  negative_prompts JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS trends (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  format TEXT NOT NULL,
  platform TEXT NOT NULL,
  momentum TEXT NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL,
  notes TEXT NOT NULL,
  example_hooks JSONB NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
  brief_id TEXT PRIMARY KEY,
  status TEXT NOT NULL,
  assignee TEXT NOT NULL DEFAULT '',
  revisions JSONB NOT NULL DEFAULT '[]',
  updated_at TIMESTAMPTZ NOT NULL
);
`;

export type PoolLike = { query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

function parseJson<T>(value: unknown): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : (value as T);
}

function rowToBrief(row: Record<string, unknown>): Brief {
  return {
    id: String(row.id),
    title: String(row.title),
    topic: String(row.topic),
    platform: row.platform as Brief["platform"],
    language: row.language as Brief["language"],
    durationSec: Number(row.duration_sec),
    hook: String(row.hook),
    beats: parseJson(row.beats),
    characterId: String(row.character_id),
    trendIds: parseJson(row.trend_ids),
    status: row.status as Brief["status"],
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

/**
 * PostgreSQL store. Parameterized queries throughout. The Postgres path is
 * code-reviewed and unit-tested with a fake pool — it is NOT live-tested on
 * this VM (no Postgres installed here).
 */
export class PostgresStore implements Store {
  constructor(private pool: PoolLike) {}

  async saveBrief(b: Brief): Promise<void> {
    await this.pool.query(
      `INSERT INTO briefs (id, title, topic, platform, language, duration_sec, hook, beats, character_id, trend_ids, status, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, topic=EXCLUDED.topic, platform=EXCLUDED.platform,
       language=EXCLUDED.language, duration_sec=EXCLUDED.duration_sec, hook=EXCLUDED.hook, beats=EXCLUDED.beats,
       character_id=EXCLUDED.character_id, trend_ids=EXCLUDED.trend_ids, status=EXCLUDED.status, updated_at=EXCLUDED.updated_at`,
      [b.id, b.title, b.topic, b.platform, b.language, b.durationSec, b.hook, JSON.stringify(b.beats),
       b.characterId, JSON.stringify(b.trendIds), b.status, b.createdAt, b.updatedAt],
    );
  }
  async getBrief(id: string): Promise<Brief | null> {
    const { rows } = await this.pool.query("SELECT * FROM briefs WHERE id = $1", [id]);
    return rows[0] ? rowToBrief(rows[0]) : null;
  }
  async listBriefs(): Promise<Brief[]> {
    const { rows } = await this.pool.query("SELECT * FROM briefs ORDER BY created_at DESC");
    return rows.map(rowToBrief);
  }
  async savePrompt(p: PromptVersion): Promise<void> {
    await this.pool.query(
      `INSERT INTO prompts (id, brief_id, kind, text, version, refined_from, score, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [p.id, p.briefId, p.kind, p.text, p.version, p.refinedFrom ?? null, p.score, p.createdAt],
    );
  }
  async listPrompts(briefId: string): Promise<PromptVersion[]> {
    const { rows } = await this.pool.query(
      "SELECT * FROM prompts WHERE brief_id = $1 ORDER BY version ASC",
      [briefId],
    );
    return rows.map((r) => ({
      id: String(r.id),
      briefId: String(r.brief_id),
      kind: r.kind as PromptVersion["kind"],
      text: String(r.text),
      version: Number(r.version),
      refinedFrom: r.refined_from ? String(r.refined_from) : undefined,
      score: Number(r.score),
      createdAt: new Date(String(r.created_at)).toISOString(),
    }));
  }
  async saveCharacter(c: CharacterBible): Promise<void> {
    await this.pool.query(
      `INSERT INTO characters (id, name, role, visual_traits, palette, style, voice_id, voice_lang, negative_prompts)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, role=EXCLUDED.role, visual_traits=EXCLUDED.visual_traits,
       palette=EXCLUDED.palette, style=EXCLUDED.style, voice_id=EXCLUDED.voice_id, voice_lang=EXCLUDED.voice_lang,
       negative_prompts=EXCLUDED.negative_prompts`,
      [c.id, c.name, c.role, JSON.stringify(c.visualTraits), JSON.stringify(c.palette), c.style,
       c.voiceId, c.voiceLang, JSON.stringify(c.negativePrompts)],
    );
  }
  async getCharacter(id: string): Promise<CharacterBible | null> {
    const { rows } = await this.pool.query("SELECT * FROM characters WHERE id = $1", [id]);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      name: String(r.name),
      role: String(r.role),
      visualTraits: parseJson(r.visual_traits),
      palette: parseJson(r.palette),
      style: String(r.style),
      voiceId: String(r.voice_id),
      voiceLang: r.voice_lang as CharacterBible["voiceLang"],
      negativePrompts: parseJson(r.negative_prompts),
    };
  }
  async listCharacters(): Promise<CharacterBible[]> {
    const { rows } = await this.pool.query("SELECT * FROM characters ORDER BY name ASC");
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      role: String(r.role),
      visualTraits: parseJson(r.visual_traits),
      palette: parseJson(r.palette),
      style: String(r.style),
      voiceId: String(r.voice_id),
      voiceLang: r.voice_lang as CharacterBible["voiceLang"],
      negativePrompts: parseJson(r.negative_prompts),
    }));
  }
  async saveTrend(t: TrendNote): Promise<void> {
    await this.pool.query(
      `INSERT INTO trends (id, title, format, platform, momentum, observed_at, notes, example_hooks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, format=EXCLUDED.format, platform=EXCLUDED.platform,
       momentum=EXCLUDED.momentum, observed_at=EXCLUDED.observed_at, notes=EXCLUDED.notes, example_hooks=EXCLUDED.example_hooks`,
      [t.id, t.title, t.format, t.platform, t.momentum, t.observedAt, t.notes, JSON.stringify(t.exampleHooks)],
    );
  }
  async listTrends(): Promise<TrendNote[]> {
    const { rows } = await this.pool.query("SELECT * FROM trends ORDER BY observed_at DESC");
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      format: String(r.format),
      platform: r.platform as TrendNote["platform"],
      momentum: r.momentum as TrendNote["momentum"],
      observedAt: new Date(String(r.observed_at)).toISOString(),
      notes: String(r.notes),
      exampleHooks: parseJson(r.example_hooks),
    }));
  }
  async saveReview(r: ReviewItem): Promise<void> {
    await this.pool.query(
      `INSERT INTO reviews (brief_id, status, assignee, revisions, updated_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (brief_id) DO UPDATE SET status=EXCLUDED.status, assignee=EXCLUDED.assignee,
       revisions=EXCLUDED.revisions, updated_at=EXCLUDED.updated_at`,
      [r.briefId, r.status, r.assignee, JSON.stringify(r.revisions), r.updatedAt],
    );
  }
  async getReview(briefId: string): Promise<ReviewItem | null> {
    const { rows } = await this.pool.query("SELECT * FROM reviews WHERE brief_id = $1", [briefId]);
    if (!rows[0]) return null;
    const r = rows[0];
    return {
      briefId: String(r.brief_id),
      status: r.status as ReviewItem["status"],
      assignee: String(r.assignee ?? ""),
      revisions: parseJson(r.revisions),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
    };
  }
  async listReviews(): Promise<ReviewItem[]> {
    const { rows } = await this.pool.query("SELECT * FROM reviews ORDER BY updated_at DESC");
    return rows.map((r) => ({
      briefId: String(r.brief_id),
      status: r.status as ReviewItem["status"],
      assignee: String(r.assignee ?? ""),
      revisions: parseJson(r.revisions),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
    }));
  }
}
