import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser } from "../../../server/auth";
import { completeWithGroq } from "../../../server/groq";

type GreetingPeriod = "morning" | "afternoon" | "evening";

interface GreetingInput {
  context?: string;
  period: GreetingPeriod;
  streak: number;
  resonanceScore: number;
  entries: number;
  rooms: number;
  threads: number;
}

const defaultMessages: Record<GreetingPeriod, string[]> = {
  morning: [
    "A fresh canvas awaits your thoughts.",
    "The dawn carries new patterns. What will you synthesize?",
    "Begin with intention. End with clarity.",
  ],
  afternoon: [
    "You're in the flow. Keep the synthesis going.",
    "Momentum builds. Your threads are weaving something.",
    "The afternoon is yours. What deserves your attention?",
  ],
  evening: [
    "Reflect on the patterns that emerged today.",
    "The quiet hours are for deep contemplation.",
    "Let the day's noise settle. What remains is signal.",
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseInput(value: unknown): GreetingInput | null {
  if (!isRecord(value)) return null;
  const { period } = value;
  if (
    period !== "morning" && period !== "afternoon" && period !== "evening"
  ) return null;

  const numeric = (key: string) => {
    const candidate = value[key];
    return typeof candidate === "number" && Number.isFinite(candidate)
      ? Math.max(0, candidate)
      : 0;
  };
  return {
    context: typeof value.context === "string" ? value.context : undefined,
    period,
    streak: numeric("streak"),
    resonanceScore: numeric("resonanceScore"),
    entries: numeric("entries"),
    rooms: numeric("rooms"),
    threads: numeric("threads"),
  };
}

function fallbackGreeting(input: GreetingInput): string {
  const messages = input.streak >= 7 && input.resonanceScore > 500 &&
      input.entries >= 10
    ? [
      "The synthesis engine is firing on all cylinders. Let's keep the momentum.",
      "You're building something here. The patterns are getting clearer.",
      "High resonance detected. Your wisdom is connecting deeply.",
    ]
    : input.streak >= 3 && input.resonanceScore > 200
    ? [
      `You've got ${input.streak} days running. The momentum is real. Don't break it.`,
      "The streak is alive. Feed it with something real today.",
      "Your consistency is becoming part of you.",
    ]
    : input.rooms >= 3 || input.threads >= 5
    ? [
      "You're woven into the community's fabric now. What new threads will you create?",
      "Your threads are connecting others' wisdom. Keep building those bridges.",
      "The collective wisdom grows as you contribute.",
    ]
    : input.entries < 5
    ? [
      "Starting fresh. The first entries are always the most honest.",
      "Small entries compound into deep patterns. Start now.",
      "Every stream starts small. Yours is starting here.",
    ]
    : defaultMessages[input.period];
  return messages[Math.floor(Math.random() * messages.length)];
}

function cleanGreeting(value: string): string {
  let greeting = value.trim().replace(/^["']|["']$/g, "");
  const sentences = greeting.split(/(?<=[.!?])\s+/);
  if (sentences.length > 2) greeting = sentences.slice(0, 2).join(" ");
  if (greeting.length > 180) {
    const lastSpace = greeting.lastIndexOf(" ", 177);
    greeting = `${greeting.slice(0, lastSpace > 80 ? lastSpace : 177)}…`;
  }
  return greeting;
}

export const Route = createFileRoute("/api/personality/greeting")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const userId = await getSessionUser(request);
        const hour = new Date().getHours();
        const greeting = hour < 12
          ? "Good morning"
          : hour < 18
          ? "Good afternoon"
          : "Good evening";
        return Response.json({ greeting, user: Boolean(userId) });
      },
      POST: async ({ request }) => {
        const userId = await getSessionUser(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });

        const input = parseInput(await request.json().catch(() => null));
        if (!input) {
          return new Response("Invalid request payload or period", {
            status: 400,
          });
        }

        const fallback = fallbackGreeting(input);
        if (!process.env.GROQ_API_KEY) {
          return Response.json({ greeting: fallback });
        }

        try {
          const generated = await completeWithGroq(
            [
              {
                role: "system",
                content:
                  "You are Muse's personality engine. Write one witty, thoughtful greeting, no more than two sentences and 180 characters. Be encouraging but not saccharine. Use Muse concepts such as synthesis, resonance, threads, wisdom, or signal.",
              },
              {
                role: "user",
                content: JSON.stringify({
                  context: input.context ?? "general_dashboard",
                  period: input.period,
                  streak: input.streak,
                  resonanceScore: input.resonanceScore,
                  entries: input.entries,
                  rooms: input.rooms,
                  threads: input.threads,
                }),
              },
            ],
            { maxTokens: 100 },
          );
          return Response.json({ greeting: cleanGreeting(generated) || fallback });
        } catch (error) {
          console.error("Personality greeting generation failed.", error);
          return new Response("Unable to generate a personalized greeting.", {
            status: 502,
          });
        }
      },
    },
  },
});
