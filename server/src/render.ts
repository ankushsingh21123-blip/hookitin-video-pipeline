import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { AssemblyPlan } from "./types.js";
import { buildSrt } from "./ffmpeg.js";

const execFileAsync = promisify(execFile);

export interface RenderResult {
  outputPath: string;
  durationSec: number;
  sizeBytes: number;
}

/** Generate a solid-colour placeholder still with ffmpeg lavfi. */
export async function generateStill(
  ffmpegPath: string,
  colorHex: string,
  outPath: string,
  width = 1080,
  height = 1920,
): Promise<void> {
  await execFileAsync(ffmpegPath, [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=0x${colorHex}:s=${width}x${height}:d=0.1`,
    "-frames:v",
    "1",
    outPath,
  ]);
}

/**
 * Execute an assembly plan: write captions.srt, generate placeholder stills,
 * run ffmpeg. Placeholder stills are solid colours from the character palette
 * — the pipeline assembles real video; real AI-generated stills would come
 * from an image tool at production time (out of scope for this $0 demo).
 */
export async function renderPlan(
  plan: AssemblyPlan,
  workdir: string,
  opts: { ffmpegPath?: string; timeoutMs?: number } = {},
): Promise<RenderResult> {
  const ffmpegPath = opts.ffmpegPath ?? process.env.FFMPEG_PATH ?? "ffmpeg";
  const timeoutMs = opts.timeoutMs ?? 120_000;
  const assetsDir = path.join(workdir, "assets");
  fs.mkdirSync(assetsDir, { recursive: true });

  fs.writeFileSync(path.join(workdir, "captions.srt"), buildSrt(plan.shots), "utf8");

  for (const shot of plan.shots) {
    const stillPath = path.join(assetsDir, `${shot.stillLabel}.png`);
    if (!fs.existsSync(stillPath)) {
      await generateStill(ffmpegPath, shot.stillColor, stillPath, plan.width, plan.height);
    }
  }

  const outputName = plan.ffmpegArgs[plan.ffmpegArgs.length - 1];
  await execFileAsync(ffmpegPath, ["-y", ...plan.ffmpegArgs], { cwd: workdir, timeout: timeoutMs });
  const outputPath = path.join(workdir, outputName);
  const stat = fs.statSync(outputPath);
  return { outputPath, durationSec: plan.totalDurationSec, sizeBytes: stat.size };
}
