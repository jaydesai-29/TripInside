import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Check,
  Compass,
  Copy,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { AppRoute, CurrencyCode, Trip } from "../types";
import { DESTINATIONS } from "../data/destinations";
import {
  fetchAiProviders,
  sendAiChat,
  type AiProviderId,
  type AiProvidersResponse,
} from "../lib/aiClient";
import { runLocalAssistant } from "../lib/assistantEngine";
import { formatMoney, getTripTotalSpentUsd, isReducedMotionPreferred } from "../lib/utils";

interface TravelAssistantProps {
  trips: Trip[];
  currency: CurrencyCode;
  homeCity: string;
  onNavigate: (route: AppRoute) => void;
}

interface ChatItem {
  id: number;
  role: "user" | "bot";
  text: string;
  modelLabel?: string;
  isLiveCloud?: boolean;
  ragSources?: string[];
  ragMs?: number;
  action?: { label: string; route: AppRoute };
  followUps?: string[];
  rememberedCity?: string;
}

const HISTORY_KEY = "tripinside_assistant_history_v1";
const MODEL_KEY = "tripinside_assistant_model_v1";

const WELCOME_MSG: ChatItem = {
  id: 1,
  role: "bot",
  modelLabel: "TripInside AI Router",
  text: `Hi! I'm **TripInside AI** — connected to **${DESTINATIONS.length} real destinations**, live Open-Meteo weather, route comparisons & your active trips.\n\nSwitch models anytime from the dropdown above (**Groq GPT-OSS 120B**, **Gemini 3.5 Flash-Lite**, **GPT-4o Mini**, or **TripInside Local**).`,
  followUps: [
    "Plan 4 days in Kyoto",
    "Compare Jaipur vs Udaipur",
    "Weather in Leh-Ladakh",
    "Audit my active trip",
  ],
};

/** Safe inline markdown renderer (zero dangerouslySetInnerHTML — XSS safe). */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-[#0F1D2B] dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <span key={idx} className="font-medium text-[#085476] dark:text-sky-300">
          {part.slice(1, -1)}
        </span>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded bg-black/5 px-1 py-0.5 font-mono text-[10.5px] font-semibold text-[#085476] dark:bg-white/10 dark:text-sky-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function RichMessage({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <div key={i} className="h-0.5" />;
        if (line.startsWith("### ")) {
          return (
            <p key={i} className="font-display text-[13px] font-bold tracking-tight text-[#0F1D2B] dark:text-white">
              {line.slice(4)}
            </p>
          );
        }
        if (line.startsWith("## ")) {
          return (
            <p key={i} className="font-display text-sm font-bold text-[#0F1D2B] dark:text-white">
              {line.slice(3)}
            </p>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <div key={i} className="flex items-start gap-1.5 pl-0.5">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C86D18]" aria-hidden="true" />
              <p className="min-w-0 flex-1">{renderInline(line.replace(/^[-*•]\s+/, ""))}</p>
            </div>
          );
        }
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function buildTripsSummary(trips: Trip[], currency: CurrencyCode): string {
  return trips
    .slice(0, 4)
    .map((t) => {
      const cities = t.cities.map((c) => `${c.name} (${c.country})`).join(" → ");
      return `- "${t.title}" [${t.startDate} to ${t.endDate}]: ${cities}. Planned ${formatMoney(getTripTotalSpentUsd(t), currency)} / Budget ${formatMoney(t.budgetUsd, currency)}.`;
    })
    .join("\n");
}

function loadHistory(): ChatItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [WELCOME_MSG];
    const parsed = JSON.parse(raw) as ChatItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.slice(-40) : [WELCOME_MSG];
  } catch {
    return [WELCOME_MSG];
  }
}

export function TravelAssistant({ trips, currency, homeCity, onNavigate }: TravelAssistantProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatItem[]>(loadHistory);
  const [thinking, setThinking] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [streamedLen, setStreamedLen] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [lastCity, setLastCity] = useState<string | undefined>(undefined);
  const [providersMeta, setProvidersMeta] = useState<AiProvidersResponse>({
    anyLive: false,
    defaultModel: "local",
    providers: [],
  });
  const [selectedModel, setSelectedModel] = useState<AiProviderId>(() => {
    try {
      return (localStorage.getItem(MODEL_KEY) as AiProviderId) || "auto";
    } catch {
      return "auto";
    }
  });
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const askRef = useRef<(raw: string) => void>(() => {});

  // Cross-feature bridge: any view can dispatch `ti:ask-ai` to open Copilot with a prefilled prompt
  useEffect(() => {
    const onAsk = (ev: Event) => {
      const prompt = (ev as CustomEvent<{ prompt?: string }>).detail?.prompt?.trim() ?? "";
      setOpen(true);
      if (prompt) {
        window.setTimeout(() => askRef.current(prompt), 80);
      }
    };
    window.addEventListener("ti:ask-ai", onAsk);
    return () => window.removeEventListener("ti:ask-ai", onAsk);
  }, []);

  // Discover configured server-side LLM providers when drawer opens
  useEffect(() => {
    if (!open) return;
    void fetchAiProviders().then(setProvidersMeta);
  }, [open]);

  // Persist history & selected model
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore quota
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(MODEL_KEY, selectedModel);
    } catch {
      // ignore
    }
  }, [selectedModel]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, thinking, streamedLen, open]);

  // Cleanup typewriter timer & speech recognition on unmount
  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
      recognitionRef.current?.stop();
    };
  }, []);

  const revealMessage = (item: ChatItem) => {
    setMessages((prev) => [...prev, item]);
    if (item.rememberedCity) setLastCity(item.rememberedCity);

    if (isReducedMotionPreferred() || item.text.length < 24) {
      setStreamingId(null);
      return;
    }
    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    setStreamingId(item.id);
    setStreamedLen(0);
    let cursor = 0;
    const step = Math.max(4, Math.ceil(item.text.length / 42));
    streamTimerRef.current = window.setInterval(() => {
      cursor += step;
      if (cursor >= item.text.length) {
        setStreamedLen(item.text.length);
        setStreamingId(null);
        if (streamTimerRef.current) {
          window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
        }
      } else {
        setStreamedLen(cursor);
      }
    }, 18);
  };

  const askAssistant = async (rawText: string, appendUser = true) => {
    const clean = rawText.trim();
    if (!clean || thinking) return;

    const historyForApi = [
      ...messages
        .filter((m) => m.id !== 1)
        .slice(-10)
        .map((m) => ({
          role: (m.role === "user" ? "user" : "assistant") as "user" | "assistant",
          content: m.text,
        })),
      { role: "user" as const, content: clean },
    ];

    if (appendUser) {
      setMessages((prev) => [...prev, { id: Date.now(), role: "user", text: clean }]);
      setInput("");
    }
    setThinking(true);

    try {
      const shouldTryCloud =
        selectedModel !== "local" &&
        (selectedModel === "auto"
          ? providersMeta.anyLive
          : providersMeta.providers.some((p) => p.id === selectedModel && p.configured));

      if (shouldTryCloud) {
        const res = await sendAiChat(selectedModel, historyForApi, {
          currency,
          homeCity,
          activeTripsSummary: buildTripsSummary(trips, currency),
          currentPlaceCount: DESTINATIONS.length,
        });
        if (res.ok && res.reply) {
          revealMessage({
            id: Date.now() + 1,
            role: "bot",
            text: res.reply,
            modelLabel: `${res.model || "Cloud AI"}${res.cached ? " · Cached" : ""}${res.failoverUsed ? " · Failover" : ""}${res.rag?.hits.length ? ` · RAG ${res.rag.retrievalMs}ms` : ""}`,
            isLiveCloud: true,
            ragSources: res.rag?.hits.slice(0, 3).map((h) => h.title),
            ragMs: res.rag?.retrievalMs,
            followUps: ["Build a 3-day budget breakdown", "Compare with an alternative city", "Safety & visa tips"],
          });
          return;
        }
      }

      // Smart Local AI fallback (grounded in 110 places + live Open-Meteo weather + active trips)
      const local = await runLocalAssistant(clean, trips, currency, homeCity, lastCity);
      const modelNote =
        selectedModel !== "local" && selectedModel !== "auto" && !providersMeta.providers.some((p) => p.id === selectedModel && p.configured)
          ? `${local.modelLabel} (no ${selectedModel.toUpperCase()} key)`
          : local.modelLabel;

      revealMessage({
        id: Date.now() + 1,
        role: "bot",
        text: local.text,
        modelLabel: modelNote,
        isLiveCloud: false,
        action: local.action,
        followUps: local.followUps,
        rememberedCity: local.rememberedCity,
      });
    } finally {
      setThinking(false);
    }
  };
  askRef.current = (raw) => void askAssistant(raw, true);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askAssistant(input);
  };

  const handleRegenerate = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser || thinking) return;
    setMessages((prev) => {
      const copy = [...prev];
      if (copy[copy.length - 1]?.role === "bot") copy.pop();
      return copy;
    });
    void askAssistant(lastUser.text, false);
  };

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  };

  const handleClear = () => {
    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    setStreamingId(null);
    setLastCity(undefined);
    setMessages([WELCOME_MSG]);
  };

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new SR();
      rec.lang = "en-IN";
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript ?? "";
        if (spoken) setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const voiceSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    );

  const lastBot = [...messages].reverse().find((m) => m.role === "bot");
  const activeChips = lastBot?.followUps ?? ["Plan 4 days in Goa", "Compare Jaipur vs Udaipur", "Budget check", "3D Globe"];

  const activeProviderLabel =
    selectedModel === "local"
      ? "Local AI"
      : selectedModel === "auto"
        ? providersMeta.anyLive
          ? "Auto · Live LLM"
          : "Auto · Local AI"
        : providersMeta.providers.find((p) => p.id === selectedModel)?.label ?? selectedModel;

  return (
    <div className="no-print fixed bottom-5 right-5 z-40">
      {open ? (
        <div
          className={`mb-3 flex flex-col overflow-hidden rounded-3xl border border-[#CBD5E1] bg-white shadow-[0_28px_70px_-20px_rgba(7,21,36,0.48)] transition-[width,height] duration-200 dark:border-sky-300/20 dark:bg-[#0D1A28] ${
            expanded
              ? "h-[min(78vh,680px)] w-[min(94vw,540px)]"
              : "h-[min(72vh,510px)] w-[min(92vw,370px)]"
          }`}
        >
          {/* Header with Multi-LLM Selector */}
          <div className="border-b border-white/10 bg-gradient-to-r from-[#071524] via-[#0B2A42] to-[#085476] px-3.5 py-2.5 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-300/30">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold leading-tight">TripInside AI</p>
                  <p className="flex items-center gap-1 text-[10px] text-sky-200">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${providersMeta.anyLive && selectedModel !== "local" ? "bg-emerald-400" : "bg-amber-300"}`}
                      aria-hidden="true"
                    />
                    {activeProviderLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={handleClear}
                  title="New chat"
                  aria-label="Clear chat history"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  title={expanded ? "Compact view" : "Expand view"}
                  aria-label={expanded ? "Compact assistant window" : "Expand assistant window"}
                  className="hidden cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white sm:inline-flex"
                >
                  {expanded ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close assistant"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-2 flex items-center gap-2">
              <label className="sr-only" htmlFor="ti-ai-model-select">
                Choose AI model
              </label>
              <select
                id="ti-ai-model-select"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value as AiProviderId)}
                className="h-7 flex-1 cursor-pointer rounded-lg border border-white/20 bg-white/10 px-2 text-[11px] font-semibold text-white focus:outline-none [&>option]:bg-[#0B141E] [&>option]:text-white"
              >
                <option value="auto">Auto · Best Available ({providersMeta.anyLive ? "Live LLM" : "Local AI"})</option>
                <option value="gemini">
                  Gemini 3.5 Flash-Lite — Google {providersMeta.providers.find((p) => p.id === "gemini")?.configured ? "● Live" : "(key needed)"}
                </option>
                <option value="groq">
                  GPT-OSS 120B — Groq {providersMeta.providers.find((p) => p.id === "groq")?.configured ? "● Live" : "(key needed)"}
                </option>
                <option value="openai">
                  GPT-4o Mini — OpenAI {providersMeta.providers.find((p) => p.id === "openai")?.configured ? "● Live" : "(key needed)"}
                </option>
                <option value="local">TripInside Local AI (110 Places · Offline)</option>
              </select>
            </div>
          </div>

          {/* Conversation Feed */}
          <div ref={scrollRef} data-lenis-prevent className="flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[#FBF8F3] p-3 text-xs dark:bg-[#0B141E]">
            {messages.map((m, idx) => {
              const isStreaming = m.id === streamingId;
              const shownText = isStreaming ? m.text.slice(0, streamedLen) : m.text;
              const isLast = idx === messages.length - 1;
              return (
                <div key={m.id} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 ${
                      m.role === "user"
                        ? "bg-gradient-to-br from-[#0B6E99] to-[#085476] text-white shadow-sm"
                        : "border border-[#E8E1D6] bg-white text-[#132230] shadow-xs dark:border-sky-300/15 dark:bg-[#122030] dark:text-[#F5F2EC]"
                    }`}
                  >
                    {m.role === "user" ? (
                      <p className="leading-relaxed">{m.text}</p>
                    ) : (
                      <>
                        <RichMessage text={shownText} />
                        {isStreaming ? (
                          <span className="ti-dot-fade ml-0.5 inline-block h-3.5 w-1.5 rounded-xs bg-[#A8570E] align-middle" />
                        ) : null}
                      </>
                    )}

                    {m.action && !isStreaming ? (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(m.action!.route);
                          setOpen(false);
                        }}
                        className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#E6F3F8] px-2.5 py-1 text-[11px] font-bold text-[#085476] hover:bg-[#D2EBF4] dark:bg-sky-500/20 dark:text-sky-200"
                      >
                        <Compass className="h-3 w-3" aria-hidden="true" />
                        {m.action.label}
                      </button>
                    ) : null}
                  </div>

                  {m.role === "bot" && !isStreaming ? (
                    <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-[#64748B] dark:text-[#9EB0C4]">
                      <span className={m.isLiveCloud ? "font-semibold text-emerald-700 dark:text-emerald-400" : ""}>
                        {m.modelLabel || "TripInside AI"}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.text)}
                        aria-label="Copy response"
                        className="inline-flex cursor-pointer items-center gap-0.5 hover:text-[#0B6E99]"
                      >
                        {copiedId === m.id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        {copiedId === m.id ? "Copied" : "Copy"}
                      </button>
                      {isLast && messages.length > 1 ? (
                        <button
                          type="button"
                          onClick={handleRegenerate}
                          aria-label="Regenerate response"
                          className="inline-flex cursor-pointer items-center gap-0.5 hover:text-[#0B6E99]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {thinking ? (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8E1D6] bg-white px-3.5 py-2.5 text-xs text-[#556472] dark:border-sky-300/15 dark:bg-[#122030] dark:text-slate-300">
                  <span className="flex gap-1" aria-hidden="true">
                    <span className="ti-dot-fade h-1.5 w-1.5 rounded-full bg-[#0B6E99] [animation-delay:-0.28s]" />
                    <span className="ti-dot-fade h-1.5 w-1.5 rounded-full bg-[#A8570E] [animation-delay:-0.14s]" />
                    <span className="ti-dot-fade h-1.5 w-1.5 rounded-full bg-[#0B6E99]" />
                  </span>
                  <span>Thinking with {activeProviderLabel}…</span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Dynamic Follow-up Prompt Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#E8E1D6] bg-[#FFFDF9] px-2.5 py-1.5 dark:border-sky-300/15 dark:bg-[#0F1D2C]">
            {activeChips.slice(0, 4).map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={thinking}
                onClick={() => void askAssistant(chip)}
                className="shrink-0 cursor-pointer rounded-full border border-[#E8E1D6] bg-[#FBF8F3] px-2.5 py-1 text-[10px] font-semibold text-[#556472] transition-colors hover:border-[#0B6E99] hover:text-[#085476] disabled:opacity-50 dark:border-sky-300/20 dark:bg-[#16283B] dark:text-slate-200 dark:hover:border-amber-400/50 dark:hover:text-amber-200"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="flex items-center gap-1.5 border-t border-[#E8E1D6] bg-[#FFFDF9] p-2.5 dark:border-sky-300/15 dark:bg-[#0F1D2C]">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask to plan, compare, check weather…"
              aria-label="Message TripInside AI"
              className="h-9 flex-1 rounded-xl border border-[#D4CAB9] bg-[#FBF8F3] px-3 text-xs text-[#132230] focus:border-[#0B6E99] focus:outline-none dark:border-sky-300/20 dark:bg-[#0B141E] dark:text-white"
            />
            {voiceSupported ? (
              <button
                type="button"
                onClick={toggleVoice}
                aria-label={listening ? "Stop voice input" : "Start voice input"}
                title={listening ? "Listening…" : "Voice input"}
                className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                  listening
                    ? "border-red-400 bg-red-500 text-white"
                    : "border-[#D4CAB9] bg-[#FBF8F3] text-[#556472] hover:text-[#0B6E99] dark:border-sky-300/20 dark:bg-[#16283B] dark:text-slate-200 dark:hover:text-amber-300"
                }`}
              >
                {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
            ) : null}
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl bg-[#C86D18] text-white transition-colors hover:bg-[#A8570E] disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close TripInside AI" : "Open TripInside AI"}
        className="ti-btn-shine ml-auto flex h-11 w-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#0B2A42] to-[#085476] text-xs font-bold text-white shadow-[0_14px_30px_-8px_rgba(7,21,36,0.58)] ring-1 ring-white/20 backdrop-blur-md transition-[transform,box-shadow] duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:w-auto sm:px-4"
      >
        <Sparkles className="h-4 w-4 text-amber-300" aria-hidden="true" />
        <span className="hidden sm:inline">TripInside AI</span>
      </button>
    </div>
  );
}
