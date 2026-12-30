import React, { Fragment, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  fetchAiProviders,
  sendLiveAiChat,
  type AiModelOption,
  type AiProviderId,
} from "../lib/backendClient";
import { replyLocalAi } from "../lib/aiLocal";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import { TypingDots } from "../components/MotionGraphics2D";
import { RevealView } from "../components/MotionPrimitives";
import type { CurrencyCode } from "../types";

const HISTORY_KEY = "ti_mob_ai_history_v1";
const MODEL_KEY = "ti_mob_ai_model_v1";

interface ModelChoice {
  key: string; // "auto" | "local" | modelId
  provider: AiProviderId;
  modelId?: string;
  label: string;
  shortLabel: string;
  vendor: string;
  speed: "Auto" | "Instant" | "Fast" | "Balanced" | "Offline";
  tier: string;
  description: string;
  configured: boolean;
}

const STATIC_CLOUD_MODELS: AiModelOption[] = [
  {
    id: "openai/gpt-oss-120b",
    provider: "groq",
    label: "GPT-OSS 120B",
    shortLabel: "GPT-OSS 120B",
    vendor: "Groq",
    speed: "Fast",
    tier: "Fast free tier",
    description: "Flagship open-weights reasoning at Groq speed",
    configured: false,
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
    configured: false,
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
    configured: false,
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
    configured: false,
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
    configured: false,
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
    configured: false,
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
    configured: false,
  },
];

const AUTO_CHOICE: ModelChoice = {
  key: "auto",
  provider: "auto",
  label: "Auto Router",
  shortLabel: "Auto",
  vendor: "Smart Failover",
  speed: "Auto",
  tier: "Best live LLM",
  description: "Routes across Groq, Gemini & OpenAI with automatic failover",
  configured: true,
};

const LOCAL_CHOICE: ModelChoice = {
  key: "local",
  provider: "local",
  label: "TripInside Local",
  shortLabel: "Local",
  vendor: "On-Device",
  speed: "Offline",
  tier: "Zero latency",
  description: "110 real destinations, routes, visas & SOS with zero internet",
  configured: true,
};

interface CompareResult {
  id: string;
  provider: string;
  modelLabel: string;
  reply: string;
  latencyMs: number;
  ok: boolean;
}

interface Msg {
  id: string;
  role: "user" | "assistant";
  text: string;
  promptRef?: string;
  modelTag?: string;
  providerId?: string;
  latencyMs?: number;
  failoverUsed?: boolean;
  isLive?: boolean;
  ragSummary?: string;
  compareResults?: CompareResult[];
}

function makeWelcomeMsg(): Msg {
  return {
    id: "m0",
    role: "assistant",
    modelTag: "AI Router",
    text: "**TripInside AI** now supports **all live LLMs** on Android.\n\n• Tap the **model pill** below to switch between **Groq** (`GPT-OSS 120B`, `Llama 3.3`, `Llama 8B`), **Google Gemini** (`3.5 Flash-Lite`, `2.5 Flash`), **OpenAI** (`GPT-4o Mini`, `GPT-4.1 Mini`), or **Local Offline**.\n• Toggle **Compare** in the header to race all live LLMs side-by-side on one prompt.",
  };
}

function vendorColor(colors: ThemePalette, provider?: string): string {
  if (provider === "groq") return colors.amber;
  if (provider === "gemini") return colors.cyan;
  if (provider === "openai") return colors.emerald;
  if (provider === "auto") return colors.cyan;
  return colors.textSub;
}

function speedBadgeColor(colors: ThemePalette, speed: ModelChoice["speed"]): string {
  if (speed === "Instant") return colors.amber;
  if (speed === "Fast" || speed === "Auto") return colors.cyan;
  if (speed === "Balanced") return colors.emerald;
  return colors.textSub;
}

function renderInline(text: string, colors: ThemePalette, baseColor: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <Text key={idx} style={{ fontWeight: "700", color: colors.text }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <Text
          key={idx}
          style={{
            ...MONO,
            fontSize: 12,
            color: colors.cyan,
            backgroundColor: colors.surface2,
          }}
        >
          {` ${part.slice(1, -1)} `}
        </Text>
      );
    }
    return (
      <Fragment key={idx}>
        <Text style={{ color: baseColor }}>{part}</Text>
      </Fragment>
    );
  });
}

function RichAiText({
  text,
  isUser,
  colors,
  styles,
}: {
  text: string;
  isUser: boolean;
  colors: ThemePalette;
  styles: ReturnType<typeof makeStyles>;
}) {
  if (isUser) {
    return <Text style={styles.userBubbleText}>{text}</Text>;
  }
  const lines = text.split("\n");
  return (
    <View style={{ gap: 5 }}>
      {lines.map((raw, i) => {
        const line = raw.trim();
        if (!line) return <View key={i} style={{ height: 3 }} />;
        if (line.startsWith("### ") || line.startsWith("## ")) {
          const clean = line.replace(/^#{2,3}\s+/, "");
          return (
            <Text key={i} style={styles.mdHeading}>
              {clean}
            </Text>
          );
        }
        if (/^[-*•]\s+/.test(line)) {
          return (
            <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <View style={styles.mdBulletDot} />
              <Text style={styles.bubbleText}>{renderInline(line.replace(/^[-*•]\s+/, ""), colors, colors.text)}</Text>
            </View>
          );
        }
        return (
          <Text key={i} style={styles.bubbleText}>
            {renderInline(line, colors, colors.text)}
          </Text>
        );
      })}
    </View>
  );
}

interface AiCopilotScreenProps {
  currency: CurrencyCode;
  activeTripsSummary?: string;
  activeCity?: string;
  activeCountry?: string;
  initialPrompt?: string | null;
  onConsumePrompt?: () => void;
  onBack: () => void;
}

export function AiCopilotScreen({
  currency,
  activeTripsSummary = "",
  activeCity,
  activeCountry,
  initialPrompt,
  onConsumePrompt,
  onBack,
}: AiCopilotScreenProps) {
  const { colors: C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const [input, setInput] = useState("");
  const [lastCity, setLastCity] = useState<string | undefined>(activeCity);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [thinkingLabel, setThinkingLabel] = useState("Routing to best model");
  const [includeTripCtx, setIncludeTripCtx] = useState(true);
  const [compareMode, setCompareMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [backendOffline, setBackendOffline] = useState(false);
  const [cloudModels, setCloudModels] = useState<AiModelOption[]>(STATIC_CLOUD_MODELS);
  const [selectedKey, setSelectedKey] = useState<string>("auto");
  const [msgs, setMsgs] = useState<Msg[]>([makeWelcomeMsg()]);

  const allChoices: ModelChoice[] = useMemo(() => {
    const cloudChoices: ModelChoice[] = cloudModels.map((m) => ({
      key: m.id,
      provider: m.provider,
      modelId: m.id,
      label: m.label,
      shortLabel: m.shortLabel,
      vendor: m.vendor,
      speed: m.speed,
      tier: m.tier,
      description: m.description,
      configured: m.configured,
    }));
    const anyCloudLive = cloudChoices.some((m) => m.configured);
    return [
      { ...AUTO_CHOICE, configured: anyCloudLive },
      ...cloudChoices,
      LOCAL_CHOICE,
    ];
  }, [cloudModels]);

  const selectedModel = useMemo(
    () => allChoices.find((c) => c.key === selectedKey) ?? allChoices[0],
    [allChoices, selectedKey]
  );

  const liveProviderCount = useMemo(() => {
    const live = new Set(cloudModels.filter((m) => m.configured).map((m) => m.provider));
    return live.size;
  }, [cloudModels]);

  const quickPrompts = useMemo(() => {
    const city = activeCity || "Kyoto";
    const country = activeCountry || "Japan";
    return [
      `Plan 3 days in ${city}`,
      `Rain Plan B for ${city}`,
      `Ahmedabad to ${city}`,
      `${country} safety & visa`,
      "Audit my active trip budget",
    ];
  }, [activeCity, activeCountry]);

  const refreshModels = async () => {
    setRefreshingModels(true);
    const meta = await fetchAiProviders();
    setRefreshingModels(false);
    setBackendOffline(Boolean(meta.offline));
    if (meta.models.length > 0) {
      setCloudModels(meta.models);
    }
  };

  // Load persisted history + selected model + discover live server LLMs
  useEffect(() => {
    void (async () => {
      try {
        const savedModel = await AsyncStorage.getItem(MODEL_KEY);
        if (savedModel) setSelectedKey(savedModel);
        const rawHist = await AsyncStorage.getItem(HISTORY_KEY);
        if (rawHist) {
          const parsed = JSON.parse(rawHist) as Msg[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMsgs(parsed.slice(-40));
          }
        }
      } catch {
        // ignore storage errors
      }
      await refreshModels();
    })();
  }, []);

  // Persist chat history
  useEffect(() => {
    void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(msgs.slice(-40))).catch(() => {});
  }, [msgs]);

  // Auto-scroll when messages arrive
  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(timer);
  }, [msgs, thinking]);

  const pickModel = (choice: ModelChoice) => {
    setSelectedKey(choice.key);
    void AsyncStorage.setItem(MODEL_KEY, choice.key).catch(() => {});
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setPickerOpen(false);
  };

  const runCompareAll = async (q: string, historyForApi: Array<{ role: "user" | "assistant"; content: string }>) => {
    const ctxSummary = includeTripCtx ? activeTripsSummary : "";
    const liveProviders: Array<"groq" | "gemini" | "openai"> = [];
    for (const p of ["groq", "gemini", "openai"] as const) {
      if (cloudModels.some((m) => m.provider === p && m.configured)) {
        liveProviders.push(p);
      }
    }

    // If backend hasn't reported live providers yet, still attempt the 3 providers once
    const targets: Array<{ provider: "groq" | "gemini" | "openai"; modelId: string; label: string }> =
      liveProviders.length > 0
        ? liveProviders.map((p) => {
            const first = cloudModels.find((m) => m.provider === p);
            return {
              provider: p,
              modelId: first?.id ?? "",
              label: first ? `${first.vendor} ${first.shortLabel}` : p.toUpperCase(),
            };
          })
        : [
            { provider: "groq", modelId: "openai/gpt-oss-120b", label: "Groq GPT-OSS 120B" },
            { provider: "gemini", modelId: "gemini-3.5-flash-lite", label: "Google Gemini 3.5" },
            { provider: "openai", modelId: "gpt-4o-mini", label: "OpenAI GPT-4o Mini" },
          ];

    setThinkingLabel(`Comparing ${targets.length} live LLMs`);
    const settled = await Promise.all(
      targets.map(async (t): Promise<CompareResult> => {
        const res = await sendLiveAiChat(
          historyForApi,
          { currency, activeTripsSummary: ctxSummary },
          { provider: t.provider, modelId: t.modelId || undefined, strictProvider: true }
        );
        return {
          id: `${t.provider}_${Date.now()}`,
          provider: t.provider,
          modelLabel: res.model || t.label,
          reply: res.ok && res.reply ? res.reply : res.error || "Unavailable right now",
          latencyMs: res.latencyMs ?? 0,
          ok: Boolean(res.ok && res.reply),
        };
      })
    );

    const anyOk = settled.some((r) => r.ok);
    setThinking(false);

    if (!anyOk) {
      const localRes = replyLocalAi(q, currency, lastCity);
      if (localRes.cityMentioned) setLastCity(localRes.cityMentioned);
      setMsgs((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: "assistant",
          promptRef: q,
          modelTag: "Local AI",
          providerId: "local",
          isLive: false,
          text: `Live LLMs couldn't be reached — here's an instant offline answer:\n\n${localRes.reply}`,
        },
      ]);
      return;
    }

    const okCount = settled.filter((r) => r.ok).length;
    setMsgs((prev) => [
      ...prev,
      {
        id: `cmp_${Date.now()}`,
        role: "assistant",
        promptRef: q,
        modelTag: `${okCount}/${settled.length} Compared`,
        providerId: "auto",
        isLive: true,
        text: `Side-by-side results from **${okCount} live model${okCount === 1 ? "" : "s"}**:`,
        compareResults: settled,
      },
    ]);
  };

  const runPrompt = async (q: string, overrideChoice?: ModelChoice, appendUser = true) => {
    const activeChoice = overrideChoice ?? selectedModel;
    const historyForApi = [
      ...msgs
        .filter((m) => m.id !== "m0" && !m.compareResults)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.text })),
      { role: "user" as const, content: q },
    ];

    if (appendUser) {
      const userMsg: Msg = { id: `u_${Date.now()}`, role: "user", text: q };
      setMsgs((prev) => [...prev, userMsg]);
    }
    setThinking(true);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Parallel Compare Mode (skip if explicitly overriding to Local)
    if (compareMode && !overrideChoice) {
      await runCompareAll(q, historyForApi);
      return;
    }

    // Explicit offline local engine
    if (activeChoice.provider === "local") {
      const res = replyLocalAi(q, currency, lastCity);
      if (res.cityMentioned) setLastCity(res.cityMentioned);
      setThinking(false);
      setMsgs((prev) => [
        ...prev,
        {
          id: `a_${Date.now() + 1}`,
          role: "assistant",
          promptRef: q,
          modelTag: "Local AI",
          providerId: "local",
          isLive: false,
          latencyMs: 8,
          text: res.reply,
        },
      ]);
      return;
    }

    setThinkingLabel(
      activeChoice.provider === "auto"
        ? "Routing to best live LLM"
        : `Asking ${activeChoice.vendor} ${activeChoice.shortLabel}`
    );

    const live = await sendLiveAiChat(
      historyForApi,
      { currency, activeTripsSummary: includeTripCtx ? activeTripsSummary : "" },
      {
        provider: activeChoice.provider,
        modelId: activeChoice.modelId,
        strictProvider: false,
      }
    );
    setThinking(false);

    if (live.ok && live.reply) {
      setBackendOffline(false);
      setMsgs((prev) => [
        ...prev,
        {
          id: `a_${Date.now() + 1}`,
          role: "assistant",
          promptRef: q,
          text: live.reply!,
          modelTag: live.model || `${activeChoice.vendor} ${activeChoice.shortLabel}`,
          providerId: live.provider || activeChoice.provider,
          latencyMs: live.latencyMs,
          failoverUsed: live.failoverUsed,
          isLive: true,
          ragSummary:
            live.cached
              ? `Instant Cache${live.rag?.hits.length ? ` · ${live.rag.hits.length} src` : ""}`
              : live.rag && live.rag.hits.length > 0
                ? `RAG ${live.rag.hits.length} src · ${live.rag.retrievalMs}ms${live.rag.cacheHit ? " ⚡" : ""}`
                : undefined,
        },
      ]);
      return;
    }

    // Seamless fallback to offline 110-place reasoning engine
    const res = replyLocalAi(q, currency, lastCity);
    if (res.cityMentioned) setLastCity(res.cityMentioned);
    setMsgs((prev) => [
      ...prev,
      {
        id: `a_${Date.now() + 1}`,
        role: "assistant",
        promptRef: q,
        text: res.reply,
        modelTag: "Local AI (Fallback)",
        providerId: "local",
        isLive: false,
        failoverUsed: true,
      },
    ]);
  };

  useEffect(() => {
    if (!initialPrompt) return;
    void runPrompt(initialPrompt);
    onConsumePrompt?.();
  }, [initialPrompt]);

  const copyMsg = async (id: string, text: string) => {
    await Clipboard.setStringAsync(text);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const clearChat = () => {
    setLastCity(activeCity);
    setMsgs([makeWelcomeMsg()]);
    void AsyncStorage.removeItem(HISTORY_KEY).catch(() => {});
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const adoptCompareReply = (res: CompareResult, promptRef?: string) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setMsgs((prev) => [
      ...prev,
      {
        id: `adopted_${Date.now()}`,
        role: "assistant",
        promptRef,
        modelTag: res.modelLabel,
        providerId: res.provider,
        latencyMs: res.latencyMs,
        isLive: true,
        text: res.reply,
      },
    ]);
  };

  const send = (raw?: string) => {
    const q = (raw ?? input).trim();
    if (!q || thinking) return;
    setInput("");
    void runPrompt(q);
  };

  const activeStatusColor =
    selectedModel.provider === "local"
      ? C.textSub
      : backendOffline
        ? C.amber
        : liveProviderCount > 0
          ? C.emerald
          : C.amber;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.iconBtn}
          accessibilityLabel="Back to Home"
        >
          <Ionicons name="arrow-back" size={20} color={C.text} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>TripInside AI</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {liveProviderCount > 0
              ? `${liveProviderCount} live provider${liveProviderCount === 1 ? "" : "s"} · ${cloudModels.length} models + Local`
              : backendOffline
                ? "Offline · 110-place Local engine active"
                : `${cloudModels.length} cloud models · Auto failover`}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            setCompareMode((v) => !v);
            if (Platform.OS !== "web") void Haptics.selectionAsync();
          }}
          style={[styles.comparePill, compareMode && styles.comparePillActive]}
          accessibilityLabel="Toggle Compare All LLMs mode"
        >
          <Ionicons
            name="git-compare-outline"
            size={14}
            color={compareMode ? C.bg : C.textSub}
          />
          <Text style={[styles.compareText, compareMode && { color: C.bg }]}>
            Compare
          </Text>
        </Pressable>
        <Pressable
          onPress={clearChat}
          style={styles.iconBtn}
          accessibilityLabel="Clear chat history"
        >
          <Ionicons name="trash-outline" size={18} color={C.textSub} />
        </Pressable>
      </View>

      {/* Active model strip + trip context toggle */}
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={styles.modelTrigger}
          accessibilityLabel="Choose LLM model"
        >
          <View style={[styles.statusDot, { backgroundColor: activeStatusColor }]} />
          <Text style={styles.modelTriggerText} numberOfLines={1}>
            {selectedModel.provider === "auto"
              ? "Auto Router"
              : `${selectedModel.vendor} · ${selectedModel.shortLabel}`}
          </Text>
          <Ionicons name="chevron-down" size={14} color={C.textMuted} />
        </Pressable>

        <Pressable
          onPress={() => {
            setIncludeTripCtx((v) => !v);
            if (Platform.OS !== "web") void Haptics.selectionAsync();
          }}
          style={[styles.ctxChip, includeTripCtx && styles.ctxChipActive]}
          accessibilityLabel="Toggle active trip context"
        >
          <Ionicons
            name={includeTripCtx ? "briefcase" : "briefcase-outline"}
            size={13}
            color={includeTripCtx ? C.cyan : C.textMuted}
          />
          <Text style={[styles.ctxChipText, includeTripCtx && { color: C.cyan }]}>
            Trip context
          </Text>
        </Pressable>
      </View>

      {/* Chat feed */}
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.chatContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {msgs.map((m) => (
          <RevealView
            key={m.id}
            delay={0}
            offsetY={6}
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: m.compareResults ? "100%" : "92%",
              width: m.compareResults ? "100%" : undefined,
            }}
          >
            {m.role === "assistant" && !m.compareResults ? (
              <View style={[styles.aiAvatar, { borderColor: vendorColor(C, m.providerId) }]}>
                <Ionicons name="sparkles" size={13} color={vendorColor(C, m.providerId)} />
              </View>
            ) : null}

            <View
              style={[
                styles.bubble,
                m.role === "user"
                  ? styles.userBubble
                  : m.compareResults
                    ? styles.compareWrapBubble
                    : styles.aiBubble,
              ]}
            >
              <RichAiText text={m.text} isUser={m.role === "user"} colors={C} styles={styles} />

              {/* Side-by-side LLM Compare cards */}
              {m.compareResults ? (
                <View style={{ gap: 10, marginTop: 10 }}>
                  {m.compareResults.map((res) => (
                    <View key={res.id} style={styles.cmpCard}>
                      <View style={styles.cmpCardHeader}>
                        <View style={[styles.statusDot, { backgroundColor: res.ok ? vendorColor(C, res.provider) : C.coral }]} />
                        <Text style={styles.cmpModelName} numberOfLines={1}>
                          {res.modelLabel}
                        </Text>
                        {res.latencyMs > 0 ? (
                          <Text style={styles.cmpLatency}>{`${res.latencyMs} ms`}</Text>
                        ) : null}
                      </View>
                      <RichAiText text={res.reply} isUser={false} colors={C} styles={styles} />
                      {res.ok ? (
                        <View style={styles.cmpActions}>
                          <Pressable
                            onPress={() => adoptCompareReply(res, m.promptRef)}
                            style={styles.cmpBtn}
                            accessibilityLabel={`Use ${res.modelLabel} reply`}
                          >
                            <Ionicons name="checkmark-circle-outline" size={14} color={C.cyan} />
                            <Text style={styles.cmpBtnText}>Use this</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void copyMsg(res.id, res.reply)}
                            style={styles.cmpBtn}
                            accessibilityLabel={`Copy ${res.modelLabel} reply`}
                          >
                            <Ionicons
                              name={copiedId === res.id ? "checkmark" : "copy-outline"}
                              size={14}
                              color={copiedId === res.id ? C.emerald : C.textSub}
                            />
                            <Text style={[styles.cmpBtnText, { color: copiedId === res.id ? C.emerald : C.textSub }]}>
                              {copiedId === res.id ? "Copied" : "Copy"}
                            </Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Assistant metadata & actions */}
              {m.role === "assistant" && !m.compareResults ? (
                <View style={styles.metaRow}>
                  <View style={styles.metaBadges}>
                    <View style={[styles.metaDot, { backgroundColor: vendorColor(C, m.providerId) }]} />
                    <Text style={styles.metaTag}>{m.modelTag || "AI"}</Text>
                    {m.latencyMs ? <Text style={styles.metaLatency}>{`${m.latencyMs} ms`}</Text> : null}
                    {m.ragSummary ? <Text style={[styles.metaLatency, { color: C.emerald }]}>{m.ragSummary}</Text> : null}
                    {m.failoverUsed ? (
                      <View style={styles.failoverPill}>
                        <Text style={styles.failoverText}>Failover</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.metaActions}>
                    {m.promptRef ? (
                      <Pressable
                        onPress={() => void runPrompt(m.promptRef!, selectedModel, false)}
                        hitSlop={10}
                        accessibilityLabel="Regenerate response"
                      >
                        <Ionicons name="refresh-outline" size={15} color={C.textMuted} />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => void copyMsg(m.id, m.text)}
                      hitSlop={10}
                      accessibilityLabel="Copy response"
                    >
                      <Ionicons
                        name={copiedId === m.id ? "checkmark-circle" : "copy-outline"}
                        size={15}
                        color={copiedId === m.id ? C.emerald : C.textMuted}
                      />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </RevealView>
        ))}

        {thinking ? (
          <View style={styles.thinkingRow}>
            <TypingDots color={C.cyan} />
            <Text style={styles.thinkingText}>{`${thinkingLabel}…`}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Composer */}
      <View style={styles.composerWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.promptRow}>
          {quickPrompts.map((p) => (
            <Pressable key={p} onPress={() => send(p)} style={styles.promptPill}>
              <Text style={styles.promptText}>{p}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.inputBar}>
          <TextInput
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => send()}
            placeholder={
              compareMode
                ? "Compare all live LLMs on one prompt…"
                : `Ask ${selectedModel.shortLabel} about any city or route…`
            }
            placeholderTextColor={C.textMuted}
            style={styles.input}
            returnKeyType="send"
          />
          <Pressable
            onPress={() => send()}
            disabled={thinking || !input.trim()}
            style={[styles.sendBtn, (thinking || !input.trim()) && { opacity: 0.45 }]}
            accessibilityLabel="Send message"
          >
            <Ionicons name="arrow-up" size={18} color={C.bg} />
          </Pressable>
        </View>
      </View>

      {/* Multi-LLM Model Picker Modal Sheet */}
      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetTitle}>Choose AI Model</Text>
                <Text style={styles.sheetSub}>
                  {liveProviderCount > 0
                    ? `${liveProviderCount}/3 cloud providers online via TripInside backend`
                    : "Keys stay strictly on server — zero secrets in app"}
                </Text>
              </View>
              <Pressable
                onPress={() => void refreshModels()}
                style={styles.iconBtn}
                accessibilityLabel="Refresh live model status"
              >
                {refreshingModels ? (
                  <ActivityIndicator size="small" color={C.cyan} />
                ) : (
                  <Ionicons name="refresh" size={18} color={C.cyan} />
                )}
              </Pressable>
              <Pressable
                onPress={() => setPickerOpen(false)}
                style={styles.iconBtn}
                accessibilityLabel="Close model picker"
              >
                <Ionicons name="close" size={20} color={C.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
            >
              {allChoices.map((choice) => {
                const active = choice.key === selectedKey;
                const dotColor =
                  choice.provider === "local"
                    ? C.textSub
                    : choice.configured
                      ? C.emerald
                      : C.amber;
                return (
                  <Pressable
                    key={choice.key}
                    onPress={() => pickModel(choice)}
                    style={[styles.modelCard, active && styles.modelCardActive]}
                    accessibilityLabel={`Select ${choice.vendor} ${choice.label}`}
                  >
                    <View style={styles.modelCardTop}>
                      <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
                      <Text style={styles.modelCardTitle} numberOfLines={1}>
                        {choice.label}
                      </Text>
                      <View style={[styles.speedBadge, { borderColor: speedBadgeColor(C, choice.speed) }]}>
                        <Text style={[styles.speedBadgeText, { color: speedBadgeColor(C, choice.speed) }]}>
                          {choice.speed}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.modelCardMeta}>
                      {`${choice.vendor} · ${choice.tier} · ${
                        choice.provider === "local"
                          ? "Always ready"
                          : choice.configured
                            ? "Live"
                            : "Auto-fallback if key missing"
                      }`}
                    </Text>
                    <Text style={styles.modelCardDesc}>{choice.description}</Text>
                    {active ? (
                      <View style={styles.activeCheck}>
                        <Ionicons name="checkmark-circle" size={18} color={C.cyan} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (C: ThemePalette) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  title: { fontSize: 18, fontWeight: "700", color: C.text },
  sub: { fontSize: 11, color: C.textMuted, marginTop: 1 },
  comparePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  comparePillActive: {
    backgroundColor: C.cyan,
    borderColor: C.cyan,
  },
  compareText: { fontSize: 12, fontWeight: "700", color: C.textSub },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.bg,
  },
  modelTrigger: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  modelTriggerText: { flex: 1, fontSize: 12, fontWeight: "700", color: C.text },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  ctxChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  ctxChipActive: {
    backgroundColor: C.cyanSoft,
    borderColor: C.borderStrong,
  },
  ctxChipText: { fontSize: 12, fontWeight: "600", color: C.textMuted },
  chatContent: { padding: 16, gap: 12, paddingBottom: 24 },
  bubble: { flexShrink: 1, borderRadius: RADIUS.r16, paddingHorizontal: 14, paddingVertical: 11 },
  aiAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    marginBottom: 4,
  },
  aiBubble: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  compareWrapBubble: {
    width: "100%",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  userBubble: { backgroundColor: C.cyan },
  userBubbleText: { fontSize: 14, color: C.onAccent, lineHeight: 20, fontWeight: "700" },
  bubbleText: { flexShrink: 1, fontSize: 14, color: C.text, lineHeight: 20 },
  mdHeading: { fontSize: 14, fontWeight: "700", color: C.text, marginTop: 4 },
  mdBulletDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: C.amber, marginTop: 8 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  metaBadges: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, flexWrap: "wrap" },
  metaDot: { width: 6, height: 6, borderRadius: 3 },
  metaTag: { ...MONO, fontSize: 10, color: C.textSub, fontWeight: "700" },
  metaLatency: { ...MONO, fontSize: 10, color: C.textMuted },
  failoverPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.r4,
    backgroundColor: C.amberSoft,
  },
  failoverText: { fontSize: 9, fontWeight: "700", color: C.amber },
  metaActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  cmpCard: {
    borderRadius: RADIUS.r12,
    padding: 12,
    backgroundColor: C.surface2,
    borderWidth: 1,
    borderColor: C.border,
    gap: 6,
  },
  cmpCardHeader: { flexDirection: "row", alignItems: "center", gap: 7 },
  cmpModelName: { flex: 1, fontSize: 12, fontWeight: "700", color: C.text },
  cmpLatency: { ...MONO, fontSize: 10, color: C.textMuted },
  cmpActions: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 4 },
  cmpBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  cmpBtnText: { fontSize: 12, fontWeight: "700", color: C.cyan },
  thinkingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 6 },
  thinkingText: { ...MONO, fontSize: 12, color: C.cyan },
  composerWrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 108,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.bg,
  },
  promptRow: { gap: 8 },
  promptPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  promptText: { fontSize: 12, color: C.cyan, fontWeight: "600" },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.surface,
    borderRadius: RADIUS.full,
    paddingLeft: 16,
    paddingRight: 6,
    height: 48,
    borderWidth: 1,
    borderColor: C.borderStrong,
  },
  input: { flex: 1, color: C.text, fontSize: 14 },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.cyan,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.62)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "82%",
    backgroundColor: C.surface,
    borderTopLeftRadius: RADIUS.r24,
    borderTopRightRadius: RADIUS.r24,
    borderTopWidth: 1,
    borderColor: C.borderStrong,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.textMuted,
    opacity: 0.45,
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: C.text },
  sheetSub: { fontSize: 12, color: C.textMuted, marginTop: 2 },
  modelCard: {
    position: "relative",
    borderRadius: RADIUS.r12,
    padding: 14,
    backgroundColor: C.surface2,
    borderWidth: 1,
    borderColor: C.border,
    gap: 4,
  },
  modelCardActive: {
    borderColor: C.cyan,
    backgroundColor: C.cyanSoft,
  },
  modelCardTop: { flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 24 },
  modelCardTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: C.text },
  speedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  speedBadgeText: { fontSize: 10, fontWeight: "700" },
  modelCardMeta: { ...MONO, fontSize: 10, color: C.textSub },
  modelCardDesc: { fontSize: 12, color: C.textMuted, lineHeight: 17 },
  activeCheck: { position: "absolute", right: 12, bottom: 12 },
});
