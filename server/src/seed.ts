import type { Brief, CharacterBible, TrendNote } from "./types.js";
import type { Store } from "./store.js";
import { createBrief } from "./briefs.js";
import { createReview } from "./queue.js";

/**
 * Fictional seed data only. No real people, channels, videos or trends are
 * referenced. "Asha" is an invented presenter persona for this demo.
 */

export function seedCharacter(): CharacterBible {
  return {
    id: "char-asha",
    name: "Asha",
    role: "Curious science explainer",
    visualTraits: ["curly black hair", "round glasses", "teal kurta", "warm smile"],
    palette: ["teal", "amber", "cream"],
    style: "warm documentary, soft daylight",
    voiceId: "af_heart",
    voiceLang: "en",
    negativePrompts: ["no distorted faces", "no extra fingers", "no watermark", "no text in the image"],
  };
}

export function seedTrends(): TrendNote[] {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  return [
    {
      id: "trend-mythology-60",
      title: "Mythology in 60 seconds",
      format: "60-second myth retelling with a modern twist",
      platform: "youtube-shorts",
      momentum: "rising",
      observedAt: daysAgo(2),
      notes: "Short myth retellings are outperforming long explainers; the hook must land the twist in the first 2 seconds.",
      exampleHooks: ["The Ramayana in 60 seconds? Watch this", "3 things the Mahabharata got right about leadership"],
    },
    {
      id: "trend-ai-tool-day",
      title: "AI tool of the day",
      format: "One AI tool, one real demo, 30 seconds",
      platform: "instagram-reels",
      momentum: "rising",
      observedAt: daysAgo(1),
      notes: "Viewers want a real on-screen demo, not a slideshow of features.",
      exampleHooks: ["This free AI tool just replaced my editor", "I tested 5 AI editors so you don't have to"],
    },
    {
      id: "trend-street-food-science",
      title: "Street-food science",
      format: "Why your favourite street food tastes the way it does",
      platform: "youtube-shorts",
      momentum: "stable",
      observedAt: daysAgo(5),
      notes: "Food + science crossovers hold retention when the payoff is a fact viewers can repeat.",
      exampleHooks: ["Why pani puri bursts the way it does", "The science hiding in your chaat"],
    },
    {
      id: "trend-money-myths",
      title: "Money myths busted",
      format: "One money myth, busted with numbers",
      platform: "instagram-reels",
      momentum: "rising",
      observedAt: daysAgo(3),
      notes: "Number-first hooks work best here; vague claims get skipped.",
      exampleHooks: ["Saving 10% is a myth — here's the maths", "3 money rules that quietly fail"],
    },
    {
      id: "trend-everyday-physics",
      title: "Everyday physics",
      format: "The physics hiding in your kitchen",
      platform: "tiktok",
      momentum: "stable",
      observedAt: daysAgo(9),
      notes: "Kitchen demos are cheap to shoot and easy to follow; keep each beat to one idea.",
      exampleHooks: ["Your pressure cooker is a physics lab", "Why onions make you cry — in 20 seconds"],
    },
  ];
}

export function seedBrief(): Brief {
  return createBrief({
    title: "Why sunsets turn the sky orange",
    topic: "why sunsets turn the sky orange",
    platform: "youtube-shorts",
    language: "en",
    durationSec: 30,
    hook: "The sky isn't changing colour — the light is. Here's why in 30 seconds.",
    characterId: "char-asha",
    trendIds: ["trend-everyday-physics"],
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
  });
}

export async function seedStore(store: Store): Promise<void> {
  if ((await store.listBriefs()).length > 0) return;
  await store.saveCharacter(seedCharacter());
  for (const trend of seedTrends()) await store.saveTrend(trend);
  const brief = seedBrief();
  await store.saveBrief(brief);
  await store.saveReview(createReview(brief.id, "demo-creator"));
}
