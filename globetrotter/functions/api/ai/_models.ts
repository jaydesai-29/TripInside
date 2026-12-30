export type AiProviderId = "groq" | "gemini" | "openai";

export interface AiModelSpec {
  id: string;
  provider: AiProviderId;
  label: string;
  shortLabel: string;
  vendor: string;
  speed: "Instant" | "Fast" | "Balanced";
  tier: string;
  description: string;
}

export const AI_MODELS: AiModelSpec[] = [
  {
    id: "openai/gpt-oss-120b",
    provider: "groq",
    label: "GPT-OSS 120B",
    shortLabel: "GPT-OSS 120B",
    vendor: "Groq",
    speed: "Fast",
    tier: "Fast free tier",
    description: "Flagship open-weights reasoning at Groq speed",
  },
  {
    id: "llama-3.3-70b-versatile",
    provider: "groq",
    label: "Llama 3.3 70B",
    shortLabel: "Llama 3.3",
    vendor: "Groq",
    speed: "Fast",
    tier: "Fast free tier",
    description: "Versatile multi-day itineraries & comparisons",
  },
  {
    id: "llama-3.1-8b-instant",
    provider: "groq",
    label: "Llama 3.1 8B",
    shortLabel: "Llama 8B",
    vendor: "Groq",
    speed: "Instant",
    tier: "Ultra-fast free tier",
    description: "Near-instant travel Q&A & quick tips",
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "gemini",
    label: "Gemini 3.5 Flash-Lite",
    shortLabel: "Gemini 3.5",
    vendor: "Google",
    speed: "Fast",
    tier: "Free tier available",
    description: "Light, sharp travel concierge with wide context",
  },
  {
    id: "gemini-2.5-flash",
    provider: "gemini",
    label: "Gemini 2.5 Flash",
    shortLabel: "Gemini 2.5",
    vendor: "Google",
    speed: "Balanced",
    tier: "Free tier available",
    description: "Balanced reasoning for complex multi-city trips",
  },
  {
    id: "gpt-4o-mini",
    provider: "openai",
    label: "GPT-4o Mini",
    shortLabel: "GPT-4o Mini",
    vendor: "OpenAI",
    speed: "Fast",
    tier: "Paid API",
    description: "Reliable formatting & crisp daily schedules",
  },
  {
    id: "gpt-4.1-mini",
    provider: "openai",
    label: "GPT-4.1 Mini",
    shortLabel: "GPT-4.1 Mini",
    vendor: "OpenAI",
    speed: "Balanced",
    tier: "Paid API",
    description: "High-precision budget audits & logistics",
  },
];

export const DEFAULT_MODEL_BY_PROVIDER: Record<AiProviderId, string> = {
  groq: "openai/gpt-oss-120b",
  gemini: "gemini-3.5-flash-lite",
  openai: "gpt-4o-mini",
};

export function resolveAllowedModel(provider: AiProviderId, requestedModelId?: string): AiModelSpec {
  const clean = (requestedModelId || "").trim();
  const exact = AI_MODELS.find((m) => m.provider === provider && m.id === clean);
  if (exact) return exact;
  return (
    AI_MODELS.find((m) => m.provider === provider && m.id === DEFAULT_MODEL_BY_PROVIDER[provider]) ??
    AI_MODELS.find((m) => m.provider === provider)!
  );
}
