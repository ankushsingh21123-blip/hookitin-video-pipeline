import type { CharacterBible } from "./types.js";
import { refinePrompt } from "./prompts.js";

export type ServiceResult =
  | { ok: true; data: unknown }
  | { ok: false; error: string };

/** Call the Python FastAPI ai-service. Never throws — returns ok:false. */
export async function callAiService(
  path: string,
  body: unknown,
  baseUrl: string = process.env.PYTHON_SERVICE_URL ?? "http://127.0.0.1:8000",
  timeoutMs = 3000,
  fetchFn: typeof fetch = fetch,
): Promise<ServiceResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, error: `ai-service returned HTTP ${res.status}` };
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

export interface RefineViaServiceResult {
  refined: string;
  source: "python-service" | "local-fallback";
  note: string;
}

/** Refine via the Python service when it is up; local rules otherwise. */
export async function refinePromptViaService(
  text: string,
  bible: CharacterBible,
  baseUrl?: string,
  fetchFn?: typeof fetch,
): Promise<RefineViaServiceResult> {
  const result = await callAiService(
    "/refine-prompt",
    { text, bible },
    baseUrl,
    3000,
    fetchFn,
  );
  if (result.ok) {
    const data = result.data as { refined?: string };
    if (typeof data.refined === "string" && data.refined.length > 0) {
      return { refined: data.refined, source: "python-service", note: "Refined by the Python ai-service." };
    }
  }
  return {
    refined: refinePrompt(text, bible),
    source: "local-fallback",
    note: `Python ai-service unavailable (${!result.ok ? result.error : "empty reply"}) — local fallback.`,
  };
}
