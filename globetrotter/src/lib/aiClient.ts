export type AiProviderId = "auto" | "gemini" | "groq" | "openai" | "local";

export interface AiProviderInfo {
  id: Exclude<AiProviderId, "auto" | "local">;
  label: string;
  vendor: string;
  configured: boolean;
  tier: string;
}

export interface AiProvidersResponse {
  providers: AiProviderInfo[];
  anyLive: boolean;
  defaultModel: AiProviderId;
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiRagInfo {
  hits: Array<{ id: string; title: string; kind: string; score: number }>;
  retrievalMs: number;
  cacheHit: boolean;
  indexedDocs: number;
}

export interface AiChatResponse {
  ok: boolean;
  provider?: string;
  model?: string;
  reply?: string;
  latencyMs?: number;
  cached?: boolean;
  failoverUsed?: boolean;
  fallbackToLocal?: boolean;
  rag?: AiRagInfo;
  error?: string;
}

const DEFAULT_PROVIDERS: AiProvidersResponse = {
  anyLive: false,
  defaultModel: "local",
  providers: [
    { id: "gemini", label: "Gemini 3.5 Flash-Lite", vendor: "Google", configured: false, tier: "Free tier available" },
    { id: "groq", label: "GPT-OSS 120B", vendor: "Groq", configured: false, tier: "Fast free tier" },
    { id: "openai", label: "GPT-4o Mini", vendor: "OpenAI", configured: false, tier: "Paid API" },
  ],
};

export async function fetchAiProviders(): Promise<AiProvidersResponse> {
  try {
    const res = await fetch("/api/ai/providers", { headers: { Accept: "application/json" } });
    if (!res.ok) return DEFAULT_PROVIDERS;
    return (await res.json()) as AiProvidersResponse;
  } catch {
    return DEFAULT_PROVIDERS;
  }
}

export async function sendAiChat(
  provider: AiProviderId,
  messages: AiChatMessage[],
  context: {
    currency: string;
    homeCity: string;
    activeTripsSummary: string;
    currentPlaceCount: number;
  }
): Promise<AiChatResponse> {
  try {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, messages, context }),
    });
    const data = (await res.json().catch(() => ({}))) as AiChatResponse;
    if (!res.ok) {
      return {
        ok: false,
        fallbackToLocal: data.fallbackToLocal ?? res.status >= 500,
        error: data.error || `AI service error (HTTP ${res.status}).`,
      };
    }
    return data;
  } catch {
    return {
      ok: false,
      fallbackToLocal: true,
      error: "Network error reaching AI backend.",
    };
  }
}
