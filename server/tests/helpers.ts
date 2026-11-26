import { createApp } from "../src/server.js";
import { MemoryStore } from "../src/store.js";
import { seedStore } from "../src/seed.js";
import type { BriefInput } from "../src/briefs.js";

export function validBriefInput(overrides: Partial<BriefInput> = {}): BriefInput {
  return {
    title: "Why sunsets turn the sky orange",
    topic: "why sunsets turn the sky orange",
    platform: "youtube-shorts",
    language: "en",
    durationSec: 30,
    hook: "The sky isn't changing colour — the light is. Here's why in 30 seconds.",
    characterId: "char-asha",
    beats: [
      {
        text: "When the sun sits low, its light travels through much more air than at noon.",
        durationSec: 10,
        visual: "Asha standing on a rooftop at golden hour, city skyline behind her",
        motion: "zoom-in",
        caption: "Low sun = longer trip through air",
      },
      {
        text: "Air scatters blue light away first, so only the warm oranges and reds reach your eyes.",
        durationSec: 10,
        visual: "Close-up of Asha holding a glass prism catching the sunset light",
        motion: "pan-left",
        caption: "Blue scatters away, warm colours stay",
      },
      {
        text: "That is why the same sun looks white at noon and orange at dusk. Follow for one science story a day.",
        durationSec: 10,
        visual: "Wide shot of the orange sky over the skyline as Asha waves goodbye",
        motion: "zoom-out",
        caption: "White at noon, orange at dusk",
      },
    ],
    ...overrides,
  };
}

export async function startTestServer(publicDir?: string) {
  const store = new MemoryStore();
  await seedStore(store);
  const app = createApp(store, publicDir ? { publicDir } : {});
  const server = await new Promise<import("node:http").Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((r) => server.close(() => r())),
  };
}
