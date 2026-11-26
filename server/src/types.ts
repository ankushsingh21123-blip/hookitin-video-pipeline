export type Platform = "youtube-shorts" | "instagram-reels" | "tiktok";
export type Language = "en" | "hi";
export type Motion = "zoom-in" | "zoom-out" | "pan-left" | "pan-right" | "static";
export type BriefStatus = "draft" | "in-review" | "changes-requested" | "approved" | "published";
export type Momentum = "rising" | "stable" | "falling";

export interface ScriptBeat {
  id: string;
  text: string;
  /** Spoken / narrated line for this beat. */
  durationSec: number;
  /** What is on screen, in plain words (fictional still / scene description). */
  visual: string;
  motion: Motion;
  /** Burned-in caption text for this beat. */
  caption: string;
}

export interface Brief {
  id: string;
  title: string;
  topic: string;
  platform: Platform;
  language: Language;
  durationSec: number;
  /** The first-2-seconds hook, in plain words. */
  hook: string;
  beats: ScriptBeat[];
  characterId: string;
  trendIds: string[];
  status: BriefStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterBible {
  id: string;
  name: string;
  role: string;
  /** Distinctive visual descriptors, e.g. "curly black hair". */
  visualTraits: string[];
  palette: string[];
  style: string;
  /** Kokoro voice id, e.g. af_heart (English) / hf_alpha (Hindi). */
  voiceId: string;
  voiceLang: Language;
  negativePrompts: string[];
}

export interface PromptVersion {
  id: string;
  briefId: string;
  kind: "image" | "video" | "voice";
  text: string;
  version: number;
  refinedFrom?: string;
  /** 0-100 deterministic heuristic score. */
  score: number;
  createdAt: string;
}

export interface TrendNote {
  id: string;
  title: string;
  format: string;
  platform: Platform;
  momentum: Momentum;
  observedAt: string;
  notes: string;
  exampleHooks: string[];
}

export interface ReviewRevision {
  round: number;
  requestedBy: string;
  note: string;
  changes: string[];
  at: string;
}

export interface ReviewItem {
  briefId: string;
  status: BriefStatus;
  assignee: string;
  revisions: ReviewRevision[];
  updatedAt: string;
}

export interface Shot {
  id: string;
  /** Fictional still asset label, e.g. "shot-1". Rendered to assets/<label>.png. */
  stillLabel: string;
  /** Hex colour used for the generated placeholder still. */
  stillColor: string;
  durationSec: number;
  startSec: number;
  motion: Motion;
  caption: string;
  captionStartSec: number;
  captionEndSec: number;
  ttsText: string;
}

export interface AssemblyPlan {
  briefId: string;
  width: number;
  height: number;
  fps: number;
  codec: string;
  shots: Shot[];
  totalDurationSec: number;
  /** argv for child_process.execFile("ffmpeg", args). */
  ffmpegArgs: string[];
  command: string;
  warnings: string[];
}

export interface Utterance {
  text: string;
  voice: string;
  lang: Language;
  estDurationSec: number;
}

export interface TtsPlan {
  briefId: string;
  voice: string;
  lang: Language;
  utterances: Utterance[];
  totalEstSec: number;
  warnings: string[];
}

export interface ConsistencyViolation {
  type:
    | "missing-character-token"
    | "voice-language-mismatch"
    | "caption-too-long"
    | "hook-off-topic"
    | "style-missing";
  severity: "high" | "medium" | "low";
  message: string;
}

export interface ConsistencyReport {
  briefId: string;
  characterId: string;
  score: number;
  violations: ConsistencyViolation[];
}
