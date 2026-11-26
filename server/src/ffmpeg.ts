import type { AssemblyPlan, Brief, Shot } from "./types.js";

/**
 * FFmpeg assembly planning for the $0 watermark-free workflow:
 * stills + programmatic motion (zoompan) + burned captions (SRT subtitles)
 * + local TTS audio. No AI video generator is involved — there is no free
 * daily watermark-free commercially-licensed AI-video generator on no-GPU
 * hardware, so this pipeline assembles real video from stills instead.
 * This module only BUILDS the plan (pure function); render.ts executes it.
 */

export const PALETTE_HEX = ["0F766E", "D97706", "FEF3C7", "334155", "BE185D"];

export function buildShotsFromBrief(brief: Brief): Shot[] {
  let cursor = 0;
  return brief.beats.map((beat, i) => {
    const shot: Shot = {
      id: `shot-${i + 1}`,
      stillLabel: `shot-${i + 1}`,
      stillColor: PALETTE_HEX[i % PALETTE_HEX.length],
      durationSec: beat.durationSec,
      startSec: cursor,
      motion: beat.motion,
      caption: beat.caption,
      captionStartSec: cursor,
      captionEndSec: cursor + beat.durationSec,
      ttsText: beat.text,
    };
    cursor += beat.durationSec;
    return shot;
  });
}

export function srtTimestamp(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  const ms = Math.round((totalSec - Math.floor(totalSec)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function buildSrt(shots: Shot[]): string {
  return shots
    .filter((s) => s.caption)
    .map((s, i) => `${i + 1}\n${srtTimestamp(s.captionStartSec)} --> ${srtTimestamp(s.captionEndSec)}\n${s.caption}\n`)
    .join("\n");
}

export interface AssemblyOptions {
  width?: number;
  height?: number;
  fps?: number;
  /** Output file path (relative to the render working directory). */
  outputPath?: string;
  /** SRT path (relative to the render working directory). */
  srtPath?: string;
  silentAudio?: boolean;
}

function shotFilter(shot: Shot, index: number, width: number, height: number, fps: number): string {
  const frames = Math.max(1, Math.round(shot.durationSec * fps));
  const upscale = `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${height * 2}`;
  let motion: string;
  switch (shot.motion) {
    case "zoom-in":
      motion = `zoompan=z='min(zoom+0.0015,1.15)':d=${frames}:s=${width}x${height}:fps=${fps}`;
      break;
    case "zoom-out":
      motion = `zoompan=z='if(eq(on,1),1.15,max(zoom-0.0015,1.0))':d=${frames}:s=${width}x${height}:fps=${fps}`;
      break;
    case "pan-left":
      motion = `zoompan=z=1.15:x='(iw-iw/zoom)*on/${frames}':y='(ih-ih/zoom)/2':d=${frames}:s=${width}x${height}:fps=${fps}`;
      break;
    case "pan-right":
      motion = `zoompan=z=1.15:x='(iw-iw/zoom)*(1-on/${frames})':y='(ih-ih/zoom)/2':d=${frames}:s=${width}x${height}:fps=${fps}`;
      break;
    case "static":
    default:
      return `[${index}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=${fps},format=yuv420p,setsar=1[v${index}]`;
  }
  return `[${index}:v]${upscale},${motion},format=yuv420p,setsar=1[v${index}]`;
}

function shellQuote(arg: string): string {
  if (/^[A-Za-z0-9_\/:.,=+@%-]+$/.test(arg)) return arg;
  return `'${arg.replace(/'/g, `'\\''`)}'`;
}

export function buildAssemblyPlan(brief: Brief, shots: Shot[], opts: AssemblyOptions = {}): AssemblyPlan {
  const width = opts.width ?? 1080;
  const height = opts.height ?? 1920;
  const fps = opts.fps ?? 30;
  const outputPath = opts.outputPath ?? "output.mp4";
  const srtPath = opts.srtPath ?? "captions.srt";
  const silentAudio = opts.silentAudio ?? true;

  if (shots.length === 0) throw new Error("Cannot build an assembly plan with no shots");
  for (const shot of shots) {
    if (!shot.stillLabel) throw new Error("Every shot needs a stillLabel");
    if (shot.durationSec <= 0) throw new Error(`Shot ${shot.id} has non-positive duration`);
    if (!["zoom-in", "zoom-out", "pan-left", "pan-right", "static"].includes(shot.motion))
      throw new Error(`Shot ${shot.id} has unknown motion ${shot.motion}`);
  }

  const totalDurationSec = Math.round(shots.reduce((s, sh) => s + sh.durationSec, 0) * 10) / 10;
  const warnings: string[] = [];
  if (Math.abs(totalDurationSec - brief.durationSec) > 1) {
    warnings.push(
      `Shot durations total ${totalDurationSec}s but the brief is ${brief.durationSec}s — captions/TTS may drift.`,
    );
  }

  const args: string[] = [];
  shots.forEach((shot) => {
    if (shot.motion === "static") {
      args.push("-loop", "1", "-t", String(shot.durationSec));
    }
    args.push("-i", `assets/${shot.stillLabel}.png`);
  });
  const audioInputIndex = shots.length;
  if (silentAudio) {
    args.push("-f", "lavfi", "-t", String(totalDurationSec), "-i", "anullsrc=r=44100:cl=stereo");
  }

  const chains = shots.map((shot, i) => shotFilter(shot, i, width, height, fps));
  const concatInputs = shots.map((_, i) => `[v${i}]`).join("");
  const filter = [
    ...chains,
    `${concatInputs}concat=n=${shots.length}:v=1:a=0[vcat]`,
    `[vcat]subtitles=${srtPath}:force_style='FontName=DejaVu Sans,FontSize=30,PrimaryColour=&HFFFFFF&,OutlineColour=&H000000&,BorderStyle=1,Outline=2,Alignment=2,MarginV=140'[vout]`,
  ].join(";");

  args.push(
    "-filter_complex",
    filter,
    "-map",
    "[vout]",
  );
  if (silentAudio) {
    args.push("-map", `${audioInputIndex}:a`, "-c:a", "aac");
  }
  args.push(
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(fps),
    "-movflags",
    "+faststart",
    outputPath,
  );

  return {
    briefId: brief.id,
    width,
    height,
    fps,
    codec: "libx264",
    shots,
    totalDurationSec,
    ffmpegArgs: args,
    command: `ffmpeg ${args.map(shellQuote).join(" ")}`,
    warnings,
  };
}
