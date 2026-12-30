import { checkRateLimit, verifyCsrfOrigin, type PagesEnv } from "../_lib";
import { AI_MODELS, resolveAllowedModel, type AiProviderId } from "./_models";
import { retrieveTripContext } from "./_rag";

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

interface ChatContext {
  currency?: string;
  homeCity?: string;
  activeTripsSummary?: string;
  currentPlaceCount?: number;
}

// Privacy-safe single-turn AI + RAG response cache (5-min TTL, max 64 entries).
// Never caches multi-turn history or requests carrying personal `activeTripsSummary`.
interface CachedAiReply {
  expiresAt: number;
  provider: string;
  modelId: string;
  model: string;
  reply: string;
}
const AI_CACHE_TTL_MS = 5 * 60_000;
const AI_CACHE_MAX = 64;
const AI_REPLY_CACHE = new Map<string, CachedAiReply>();

function setAiCache(key: string, entry: CachedAiReply) {
  if (AI_REPLY_CACHE.size >= AI_CACHE_MAX) {
    const oldest = AI_REPLY_CACHE.keys().next().value;
    if (oldest !== undefined) AI_REPLY_CACHE.delete(oldest);
  }
  AI_REPLY_CACHE.set(key, entry);
}

function jsonResp(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

function buildSystemPrompt(ctx: ChatContext, ragBlock: string): string {
  return [
    "You are TripInside AI, a sharp, warm, practical travel concierge and itinerary architect built inside the TripInside app.",
    `User context: home city = ${ctx.homeCity || "India"}, display currency = ${ctx.currency || "INR"}, catalog = ${ctx.currentPlaceCount || 110} curated destinations worldwide.`,
    ctx.activeTripsSummary ? `User's active trips:\n${ctx.activeTripsSummary}` : "The user has no active trips loaded right now.",
    ragBlock ? `Retrieved TripInside knowledge (use these verified figures when relevant):\n${ragBlock}` : "",
    "Capabilities inside TripInside: 3-step Blueprint Planner, 3D Atlas, Plan B Engine (rain/heat/delay swaps with Undo), Multi-Modal Route Compare (Flight/Train/UR/Bus/Drive), Student & College Hub (UTS/UR/2S/SL, batch split, letters), Live GPS SOS Radar, Trip Doctor, Budget & Bill Split, PNR Vault, Visa & Packing.",
    "Rules:",
    "- Be genuinely helpful, structured, concise, and specific with real places, neighborhoods, realistic timing, and estimated costs in the user's display currency.",
    "- Prefer retrieved TripInside facts (ratings, daily budgets, seasons, emergency numbers, visa status) over guessing.",
    "- Use clean markdown (bold headings, compact bullets, Day 1/Day 2 when planning). Avoid fluff.",
    "- NEVER fabricate live ticket booking confirmations, exact live flight seat prices, or pretend a booking/payment happened.",
  ]
    .filter(Boolean)
    .join("\n");
}

async function callGemini(apiKey: string, modelId: string, label: string, system: string, messages: ChatMsg[]): Promise<{ text: string; model: string }> {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { temperature: 0.65, maxOutputTokens: 900 },
      }),
    }
  );
  if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
  if (!text) throw new Error(`Empty ${label} response`);
  return { text, model: label };
}

async function callOpenAiCompatible(
  url: string,
  apiKey: string,
  modelId: string,
  label: string,
  system: string,
  messages: ChatMsg[]
): Promise<{ text: string; model: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: modelId,
      temperature: 0.65,
      max_tokens: 1400,
      messages: [
        { role: "system", content: system },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
  });
  if (!res.ok) throw new Error(`${label} HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`Empty ${label} response`);
  return { text, model: label };
}

export async function onRequestPost({
  request,
  env,
}: {
  request: Request;
  env: PagesEnv;
}): Promise<Response> {
  if (!verifyCsrfOrigin(request)) {
    return jsonResp(403, { error: "Cross-origin request blocked." });
  }

  if (env.DB) {
    const ip = request.headers.get("CF-Connecting-IP") || "anon";
    const ok = await checkRateLimit(env.DB, `ai_chat:${ip}`, 40, 10 * 60_000);
    if (!ok) {
      return jsonResp(429, { error: "Rate limit reached (40 AI requests per 10 minutes). Try TripInside Local or retry shortly." });
    }
  }

  let body: {
    provider?: string;
    modelId?: string;
    strictProvider?: boolean;
    messages?: Array<{ role?: string; content?: string }>;
    context?: ChatContext;
  };
  try {
    body = await request.json();
  } catch {
    return jsonResp(400, { error: "Invalid JSON body." });
  }

  const rawMsgs = Array.isArray(body.messages) ? body.messages : [];
  const messages: ChatMsg[] = rawMsgs
    .slice(-12)
    .map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
      content: String(m.content || "").trim().slice(0, 1500),
    }))
    .filter((m) => m.content.length > 0);

  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return jsonResp(400, { error: "Send a user message to chat." });
  }

  const requestedModelSpec = body.modelId ? AI_MODELS.find((m) => m.id === String(body.modelId).trim()) : undefined;
  const requestedRaw = String(body.provider || requestedModelSpec?.provider || "auto").toLowerCase();
  const available: AiProviderId[] = [];
  if (env.GROQ_API_KEY) available.push("groq");
  if (env.GEMINI_API_KEY) available.push("gemini");
  if (env.OPENAI_API_KEY) available.push("openai");

  if (available.length === 0) {
    return jsonResp(503, {
      error: "No live LLM API key configured on server yet.",
      fallbackToLocal: true,
    });
  }

  const isSpecific = requestedRaw !== "auto" && available.includes(requestedRaw as AiProviderId);
  const strict = Boolean(body.strictProvider && isSpecific);
  const order: AiProviderId[] = strict
    ? [requestedRaw as AiProviderId]
    : isSpecific
      ? [requestedRaw as AiProviderId, ...available.filter((p) => p !== requestedRaw)]
      : available;

  const lastUserMsg = messages[messages.length - 1].content;
  const prevUserMsg = [...messages.slice(0, -1)].reverse().find((m) => m.role === "user")?.content;
  const rag = retrieveTripContext(lastUserMsg, 5, 950, prevUserMsg);
  const ctx = body.context ?? {};
  const canCacheReply = messages.length === 1 && !ctx.activeTripsSummary;
  const cacheSig = canCacheReply
    ? `${ctx.currency || "INR"}|${ctx.homeCity || "India"}|${rag.hits.map((h) => h.id).join(",")}|${lastUserMsg.toLowerCase().trim()}`
    : "";
  const system = buildSystemPrompt(ctx, rag.contextBlock);
  const errors: string[] = [];

  for (const pid of order) {
    const spec = resolveAllowedModel(pid, pid === requestedModelSpec?.provider ? requestedModelSpec.id : body.modelId);
    const cacheKey = canCacheReply ? `${pid}|${spec.id}|${cacheSig}` : "";
    if (cacheKey) {
      const hit = AI_REPLY_CACHE.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) {
        return jsonResp(200, {
          ok: true,
          provider: hit.provider,
          modelId: hit.modelId,
          model: hit.model,
          reply: hit.reply,
          latencyMs: 0,
          cached: true,
          failoverUsed: pid !== order[0],
          rag: {
            hits: rag.hits,
            retrievalMs: rag.retrievalMs,
            cacheHit: rag.cacheHit,
            indexedDocs: rag.indexedDocs,
          },
        });
      }
      if (hit) AI_REPLY_CACHE.delete(cacheKey);
    }

    const t0 = Date.now();
    try {
      let out: { text: string; model: string };
      if (pid === "gemini") {
        out = await callGemini(env.GEMINI_API_KEY!, spec.id, `${spec.vendor} ${spec.label}`, system, messages);
      } else if (pid === "groq") {
        out = await callOpenAiCompatible(
          "https://api.groq.com/openai/v1/chat/completions",
          env.GROQ_API_KEY!,
          spec.id,
          `${spec.vendor} ${spec.label}`,
          system,
          messages
        );
      } else {
        out = await callOpenAiCompatible(
          "https://api.openai.com/v1/chat/completions",
          env.OPENAI_API_KEY!,
          spec.id,
          `${spec.vendor} ${spec.label}`,
          system,
          messages
        );
      }
      if (cacheKey) {
        setAiCache(cacheKey, {
          expiresAt: Date.now() + AI_CACHE_TTL_MS,
          provider: pid,
          modelId: spec.id,
          model: out.model,
          reply: out.text,
        });
      }
      return jsonResp(200, {
        ok: true,
        provider: pid,
        modelId: spec.id,
        model: out.model,
        reply: out.text,
        latencyMs: Date.now() - t0,
        cached: false,
        failoverUsed: pid !== order[0],
        rag: {
          hits: rag.hits,
          retrievalMs: rag.retrievalMs,
          cacheHit: rag.cacheHit,
          indexedDocs: rag.indexedDocs,
        },
      });
    } catch (err) {
      errors.push(`${pid}/${spec.id}: ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  return jsonResp(502, {
    error: strict
      ? `Selected model (${requestedRaw}) is temporarily unavailable.`
      : "All configured AI providers are temporarily unavailable.",
    detail: errors.join(" | "),
    fallbackToLocal: true,
  });
}
