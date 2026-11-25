import process from "node:process";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.3-70b-versatile";

type GroqMessage = {
  role: "system" | "user";
  content: string;
};

type GroqOptions = {
  maxTokens?: number;
  responseFormat?: "json_object";
};

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function completeWithGroq(
  messages: GroqMessage[],
  options: GroqOptions = {},
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured in the environment.");
  }

  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.2,
      ...(options.maxTokens === undefined
        ? {}
        : { max_tokens: options.maxTokens }),
      ...(options.responseFormat
        ? { response_format: { type: options.responseFormat } }
        : {}),
      messages,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Groq completion request failed (${response.status})`);
  }

  const result: unknown = await response.json();
  if (!isRecord(result) || !Array.isArray(result.choices)) {
    throw new Error("Groq returned an invalid completion response");
  }

  const choice = result.choices[0];
  if (!isRecord(choice) || !isRecord(choice.message)) {
    throw new Error("Groq returned an invalid completion response");
  }

  const content = choice.message.content;
  if (typeof content !== "string") {
    throw new Error("Groq returned an invalid completion response");
  }

  return content;
}
