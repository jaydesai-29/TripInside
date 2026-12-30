import type { PagesEnv } from "../_lib";
import { AI_MODELS, type AiProviderId } from "./_models";

export async function onRequestGet({ env }: { env: PagesEnv }): Promise<Response> {
  const configuredMap: Record<AiProviderId, boolean> = {
    groq: Boolean(env.GROQ_API_KEY),
    gemini: Boolean(env.GEMINI_API_KEY),
    openai: Boolean(env.OPENAI_API_KEY),
  };

  const models = AI_MODELS.map((m) => ({
    ...m,
    configured: configuredMap[m.provider],
  }));

  const providers = [
    {
      id: "groq" as const,
      label: "GPT-OSS 120B",
      vendor: "Groq",
      configured: configuredMap.groq,
      tier: "Fast free tier",
      models: models.filter((m) => m.provider === "groq"),
    },
    {
      id: "gemini" as const,
      label: "Gemini 3.5 Flash-Lite",
      vendor: "Google",
      configured: configuredMap.gemini,
      tier: "Free tier available",
      models: models.filter((m) => m.provider === "gemini"),
    },
    {
      id: "openai" as const,
      label: "GPT-4o Mini",
      vendor: "OpenAI",
      configured: configuredMap.openai,
      tier: "Paid API",
      models: models.filter((m) => m.provider === "openai"),
    },
  ];

  return new Response(
    JSON.stringify({
      providers,
      models,
      anyLive: providers.some((p) => p.configured),
      defaultModel: providers.find((p) => p.configured)?.id ?? "local",
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    }
  );
}
