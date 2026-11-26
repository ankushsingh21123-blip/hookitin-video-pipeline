import type { CharacterBible } from "./types.js";
import { refinePrompt } from "./prompts.js";

export interface GeminiResult {
  mode: "gemini" | "stub";
  refined: string;
  note: string;
}

/**
 * Gemini prompt refinement. Without GEMINI_API_KEY the app runs in a clearly
 * labelled demo-stub mode (the same deterministic rules as prompts.ts).
 * With a key it calls Gemini REST (gemini-3.6-flash, verified live for this
 * key family by the sibling RoleFit project) and falls back to the stub on
 * any error — the pipeline never blocks on the LLM.
 */
export async function refineWithGemini(
  text: string,
  bible: CharacterBible,
  apiKey: string | undefined = process.env.GEMINI_API_KEY,
  fetchFn: typeof fetch = fetch,
): Promise<GeminiResult> {
  const stub = (note: string): GeminiResult => ({
    mode: "stub",
    refined: refinePrompt(text, bible),
    note,
  });
  if (!apiKey) {
    return stub("No GEMINI_API_KEY set — rule-based demo refinement (stub mode).");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const prompt = [
      "Refine this AI video generation prompt for consistency and quality.",
      "Keep it under 400 characters. Keep the character description intact.",
      `Character bible: ${bible.name} — ${bible.visualTraits.join(", ")}. Style: ${bible.style}.`,
      `Prompt: ${text}`,
    ].join(" ");
    const res = await fetchFn(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: controller.signal,
      },
    );
    if (!res.ok) return stub(`Gemini returned HTTP ${res.status} — rule-based fallback.`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const out = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!out) return stub("Gemini returned no text — rule-based fallback.");
    return { mode: "gemini", refined: refinePrompt(out, bible), note: "Refined by Gemini (gemini-3.6-flash)." };
  } catch (err) {
    return stub(`Gemini call failed (${err instanceof Error ? err.message : String(err)}) — rule-based fallback.`);
  } finally {
    clearTimeout(timer);
  }
}
