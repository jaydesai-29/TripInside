import React, { useEffect, useMemo, useState } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  createStudentShare,
  listStudentShares,
  pullStudentHub,
  pushStudentHub,
  revokeStudentShare,
  type StudentBatchShareSummary,
  type StudentHubCloudPayload,
} from "../lib/backendClient";
import { FX, money } from "../lib/format";
import { fetchLiveWeather, type LiveWeather } from "../lib/liveWeather";
import {
  compareTransitCoords,
  fetchLiveRoadRoute,
  resolveUniversalCity,
} from "../lib/routeEngine";
import { isSafeExternalUrl, sanitizeUserInput } from "../lib/security";
import { TopoBackdrop } from "./AtlasGraphics";
import { RailCompanionSection } from "./RailCompanionSection";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import type { CurrencyCode } from "../types";

type HubTab = "plan" | "rail" | "letters" | "journey";
type RailTierId = "ur" | "2s" | "sl" | "bus";

interface JourneyEntry {
  id: string;
  semester: string;
  title: string;
  city: string;
  groupSize: number;
  mode: "UR Train" | "2S Train" | "SL/3AC" | "Bus";
  spentPerStudentUsd: number;
  note: string;
}

interface CheckItem {
  id: string;
  label: string;
  done: boolean;
}

interface GroupExpense {
  id: string;
  label: string;
  paidBy: string;
  amountLocal: number;
  currency?: CurrencyCode;
}

const LOG_KEY = "ti_mob_student_journey_v1";
const CHECK_KEY = "ti_mob_student_checks_v1";
const SPLIT_KEY = "ti_mob_student_split_v1";
const MEMBERS_KEY = "ti_mob_student_members_v1";

const BLUEPRINTS = [
  {
    id: "wknd",
    title: "Exam-Break Escape",
    tag: "2D · UR Train",
    railTier: "ur" as RailTierId,
    groupSize: 6,
    nights: 1,
    distanceKm: 165,
    overnight: false,
    stayUsd: 7,
    foodUsd: 5,
    estUsd: 23,
    desc: "Hostel dorm + street food + UTS QR ticket.",
  },
  {
    id: "iv",
    title: "Industrial Visit (IV)",
    tag: "3D · Batch 20–40",
    railTier: "sl" as RailTierId,
    groupSize: 28,
    nights: 2,
    distanceKm: 540,
    overnight: true,
    stayUsd: 10,
    foodUsd: 7,
    estUsd: 75,
    desc: "Headcount split + shared bus + group stay.",
  },
  {
    id: "fest",
    title: "Fest / Hackathon",
    tag: "3D · 2S Seat",
    railTier: "2s" as RailTierId,
    groupSize: 4,
    nights: 2,
    distanceKm: 280,
    overnight: false,
    stayUsd: 6,
    foodUsd: 6,
    estUsd: 44,
    desc: "Reserved 2S seat + guesthouse + food split.",
  },
  {
    id: "classic",
    title: "Semester Classic",
    tag: "5D · Goa / Hills",
    railTier: "sl" as RailTierId,
    groupSize: 6,
    nights: 4,
    distanceKm: 680,
    overnight: true,
    stayUsd: 11,
    foodUsd: 8,
    estUsd: 118,
    desc: "Split cleanly across 4–8 hostel friends.",
  },
];

const DEFAULT_CHECKS: CheckItem[] = [
  { id: "s1", label: "Valid College ID (museum & student discounts)", done: true },
  { id: "s2", label: "UTS app ready (paperless UR QR ticket)", done: false },
  { id: "s3", label: "Power bank + cable lock for train bags", done: false },
  { id: "s4", label: "Parent / mentor notified with SOS contact", done: false },
  { id: "s5", label: "Basic meds, water bottle & ID photocopy", done: false },
];

const RAIL_TIERS: Array<{ id: RailTierId; label: string; short: string; roundTripUsd: number }> = [
  { id: "ur", label: "UR / GS", short: "UR / GS (UTS)", roundTripUsd: 6 },
  { id: "2s", label: "2S Seat", short: "2S Reserved", roundTripUsd: 14 },
  { id: "sl", label: "SL / 3AC", short: "SL / 3AC", roundTripUsd: 34 },
  { id: "bus", label: "Bus", short: "AC Sleeper Bus", roundTripUsd: 40 },
];

const DIST_PRESETS = [120, 260, 480, 750, 1100] as const;

const BP_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  wknd: "flash",
  iv: "briefcase",
  fest: "musical-notes",
  classic: "compass",
};
const BP_TINT: Record<string, { light: string; dark: string; accent: string }> = {
  wknd: { light: "#E0F2FE", dark: "#0C293B", accent: "#0284C7" },
  iv: { light: "#E0E7FF", dark: "#1C1F3A", accent: "#4F46E5" },
  fest: { light: "#FEF3C7", dark: "#2A210F", accent: "#D97706" },
  classic: { light: "#D1FAE5", dark: "#0D2920", accent: "#059669" },
};
const AVATAR_BG = ["#0284C7", "#059669", "#D97706", "#4F46E5", "#E11D48"];

function getRailRecommendation(distanceKm: number, overnight: boolean): {
  tier: RailTierId;
  title: string;
  reason: string;
} {
  if (overnight || distanceKm >= 450) {
    return {
      tier: "sl",
      title: "Recommend SL / 3AC",
      reason: `${distanceKm} km${overnight ? " overnight" : ""}: reserved berth keeps sleep & luggage safe.`,
    };
  }
  if (distanceKm >= 200) {
    return {
      tier: "2s",
      title: "Recommend 2S Seat",
      reason: `200–449 km: guaranteed low-cost seat avoids standing queues.`,
    };
  }
  return {
    tier: "ur",
    title: "UR / GS (UTS) fits great",
    reason: `Under 200 km daytime: reach 35–45m early for window seats.`,
  };
}

// Distance-slab one-way USD estimate (aligned 1:1 with Web & backend _lib.ts)
function estimateOneWayFareUsd(tier: RailTierId, distanceKm: number): number {
  const km = Math.max(15, Math.min(5000, distanceKm));
  if (tier === "ur") return Math.round(Math.max(0.6, 0.35 + km * 0.0085) * 100) / 100;
  if (tier === "2s") return Math.round(Math.max(1.2, 0.75 + km * 0.0135) * 100) / 100;
  if (tier === "sl") return Math.round(Math.max(2.5, 1.8 + km * 0.029) * 100) / 100;
  return Math.round(Math.max(3.0, 2.2 + km * 0.036) * 100) / 100;
}

function computeSettlements(members: string[], expenses: GroupExpense[]) {
  // Always include every expense payer so sum(balances) strictly equals 0
  const participantSet = new Set(members.filter(Boolean));
  for (const e of expenses) {
    if (e.paidBy) participantSet.add(e.paidBy);
  }
  const cleanMembers = participantSet.size > 0 ? Array.from(participantSet) : ["You"];
  const total = expenses.reduce((sum, e) => sum + e.amountLocal, 0);
  const perHead = total / cleanMembers.length;
  const balances = new Map<string, number>();
  for (const m of cleanMembers) balances.set(m, -perHead);
  for (const e of expenses) {
    balances.set(e.paidBy, (balances.get(e.paidBy) ?? -perHead) + e.amountLocal);
  }
  const debtors: Array<{ name: string; amt: number }> = [];
  const creditors: Array<{ name: string; amt: number }> = [];
  balances.forEach((bal, name) => {
    if (bal < -0.5) debtors.push({ name, amt: -bal });
    else if (bal > 0.5) creditors.push({ name, amt: bal });
  });
  debtors.sort((a, b) => b.amt - a.amt);
  creditors.sort((a, b) => b.amt - a.amt);

  const transfers: Array<{ from: string; to: string; amount: number }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay >= 1) transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(pay) });
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.5) i++;
    if (creditors[j].amt < 0.5) j++;
  }
  return { total, perHead, transfers };
}

interface StudentHubSheetProps {
  visible: boolean;
  currency: CurrencyCode;
  onClose: () => void;
  onOpenRoutes: (from?: string, to?: string) => void;
  onOpenSafety?: () => void;
}

export function StudentHubSheet({
  visible,
  currency,
  onClose,
  onOpenRoutes,
  onOpenSafety,
}: StudentHubSheetProps) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const sym = FX[currency].symbol;

  const [subTab, setSubTab] = useState<HubTab>("plan");
  const [activeBpId, setActiveBpId] = useState("wknd");
  const [copiedTag, setCopiedTag] = useState<string | null>(null);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [shares, setShares] = useState<StudentBatchShareSummary[]>([]);

  // Calculator state
  const [groupSize, setGroupSize] = useState(6);
  const [nights, setNights] = useState(2);
  const [distanceKm, setDistanceKm] = useState(260);
  const [overnight, setOvernight] = useState(false);
  const [railTier, setRailTier] = useState<RailTierId>("ur");
  const [stayUsd, setStayUsd] = useState(8);
  const [foodUsd, setFoodUsd] = useState(6);

  // Live Real-Data Route & Weather state (OSRM + Open-Meteo, zero key)
  const [originQuery, setOriginQuery] = useState("Ahmedabad");
  const [destQuery, setDestQuery] = useState("Udaipur");
  const [liveBusy, setLiveBusy] = useState(false);
  const [liveErr, setLiveErr] = useState<string | null>(null);
  const [liveRoute, setLiveRoute] = useState<{
    fromName: string;
    toName: string;
    roadKm: number;
    driveHours: number;
    isOsrm: boolean;
    faresRoundTripUsd: Partial<Record<RailTierId, number>>;
  } | null>(null);
  const [liveWeather, setLiveWeather] = useState<LiveWeather | null>(null);

  // Group UPI Split tracker
  const [members, setMembers] = useState<string[]>(["You", "Aarav", "Priya"]);
  const [newMember, setNewMember] = useState("");
  const [expenses, setExpenses] = useState<GroupExpense[]>([
    { id: "ge_seed", label: "UTS Train Tickets", paidBy: "You", amountLocal: 900 },
  ]);
  const [expLabel, setExpLabel] = useState("");
  const [expAmt, setExpAmt] = useState("");
  const [expPayerIdx, setExpPayerIdx] = useState(0);

  // Letters generator
  const [letterType, setLetterType] = useState<"parent" | "hod">("parent");
  const [studentName, setStudentName] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [tripDest, setTripDest] = useState("Mount Abu");
  const [coordPhone, setCoordPhone] = useState("");

  // College Journey log & checklist
  const [journeys, setJourneys] = useState<JourneyEntry[]>([
    {
      id: "sj_seed",
      semester: "Sem 4",
      title: "Mount Abu Post-Exam Escape",
      city: "Mount Abu",
      groupSize: 6,
      mode: "UR Train",
      spentPerStudentUsd: 28,
      note: "Booked UTS QR outside station, reached 40m early!",
    },
  ]);
  const [semFilter, setSemFilter] = useState("All");
  const [checks, setChecks] = useState<CheckItem[]>(DEFAULT_CHECKS);
  const [newCheck, setNewCheck] = useState("");
  const [jSem, setJSem] = useState("Sem 5");
  const [jTitle, setJTitle] = useState("");
  const [jCity, setJCity] = useState("");
  const [jNote, setJNote] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const [rawJ, rawC, rawS, rawM] = await Promise.all([
          AsyncStorage.getItem(LOG_KEY),
          AsyncStorage.getItem(CHECK_KEY),
          AsyncStorage.getItem(SPLIT_KEY),
          AsyncStorage.getItem(MEMBERS_KEY),
        ]);
        if (rawJ) setJourneys(JSON.parse(rawJ) as JourneyEntry[]);
        if (rawC) setChecks(JSON.parse(rawC) as CheckItem[]);
        if (rawS) setExpenses(JSON.parse(rawS) as GroupExpense[]);
        if (rawM) {
          const parsed = JSON.parse(rawM) as string[];
          if (Array.isArray(parsed) && parsed.length > 0) setMembers(parsed);
        }
      } catch {
        // ignore storage errors
      }
    })();
  }, []);

  useEffect(() => {
    if (!visible) return;
    void listStudentShares().then((res) => {
      if (res.shares.length > 0) setShares(res.shares);
    });
  }, [visible]);

  const buildCloudPayload = (): StudentHubCloudPayload => ({
    calc: {
      groupSize,
      nights,
      distanceKm,
      overnight,
      railTier,
      stayPerNightUsd: stayUsd,
      foodPerDayUsd: foodUsd,
    },
    journeys,
    checks,
    members,
    expenses,
  });

  const handleCloudPush = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    const res = await pushStudentHub(buildCloudPayload());
    setCloudBusy(false);
    setCloudMsg(res.ok ? "Synced to cloud." : res.error || "Sign in to sync across devices.");
    if (res.ok && Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleCloudPull = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    const res = await pullStudentHub();
    setCloudBusy(false);
    if (res.error) {
      setCloudMsg(res.error);
      return;
    }
    const hub = res.studentHub;
    if (!hub) {
      setCloudMsg("No cloud Student Hub backup yet.");
      return;
    }
    setGroupSize(hub.calc.groupSize);
    setNights(hub.calc.nights);
    setDistanceKm(hub.calc.distanceKm);
    setOvernight(hub.calc.overnight);
    setRailTier(hub.calc.railTier);
    setStayUsd(hub.calc.stayPerNightUsd);
    setFoodUsd(hub.calc.foodPerDayUsd);
    setJourneys(hub.journeys as JourneyEntry[]);
    setChecks(hub.checks);
    setMembers(hub.members);
    setExpenses(hub.expenses);
    void Promise.all([
      AsyncStorage.setItem(LOG_KEY, JSON.stringify(hub.journeys)),
      AsyncStorage.setItem(CHECK_KEY, JSON.stringify(hub.checks)),
      AsyncStorage.setItem(SPLIT_KEY, JSON.stringify(hub.expenses)),
      AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(hub.members)),
    ]);
    setCloudMsg("Pulled latest Student Hub from cloud.");
  };

  const handlePublishShare = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    const dest = sanitizeUserInput(tripDest, 40) || journeys[0]?.city || "Campus Trip";
    const res = await createStudentShare({
      title: `${dest} (${groupSize} students)`,
      destination: dest,
      currency,
      expiresInDays: 30,
      studentHub: buildCloudPayload(),
    });
    setCloudBusy(false);
    if (!res.shareUrl) {
      setCloudMsg(res.error || "Sign in to publish a live batch link.");
      return;
    }
    await Clipboard.setStringAsync(res.shareUrl);
    setCloudMsg("Live 30-day batch link copied!");
    const list = await listStudentShares();
    setShares(list.shares);
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleRevokeShare = async (token: string) => {
    setCloudBusy(true);
    const res = await revokeStudentShare(token);
    setCloudBusy(false);
    if (res.ok) {
      setShares((prev) => prev.filter((s) => s.token !== token));
      setCloudMsg("Batch share link revoked.");
    } else {
      setCloudMsg(res.error || "Could not revoke link.");
    }
  };

  const fetchLiveCampusData = async (fromQ = originQuery, toQ = destQuery) => {
    const aTxt = sanitizeUserInput(fromQ, 40);
    const bTxt = sanitizeUserInput(toQ, 40);
    if (!aTxt || !bTxt) return;
    setLiveBusy(true);
    setLiveErr(null);
    try {
      const [a, b] = await Promise.all([resolveUniversalCity(aTxt), resolveUniversalCity(bTxt)]);
      if (!a || !b) {
        setLiveErr("City not found — try a nearby major city.");
        setLiveBusy(false);
        return;
      }
      const [road, weather] = await Promise.all([
        fetchLiveRoadRoute(a, b),
        fetchLiveWeather(b.lat, b.lng),
      ]);
      const cmp = compareTransitCoords(a, b, "cost", road);
      if (!cmp) {
        setLiveErr("Could not compute transit route for those cities.");
        return;
      }
      const urOpt = cmp.options.find((o) => o.id === "train_ur" && o.available);
      const trOpt = cmp.options.find((o) => o.id === "train" && o.available);
      const busOpt = cmp.options.find((o) => o.id === "bus" && o.available);
      const faresRoundTripUsd: Partial<Record<RailTierId, number>> = {
        ur: urOpt ? Math.max(2, Math.round(urOpt.avgUsd * 2)) : undefined,
        "2s": trOpt ? Math.max(4, Math.round(trOpt.minUsd * 1.3)) : undefined,
        sl: trOpt ? Math.max(8, Math.round(trOpt.avgUsd * 2)) : undefined,
        bus: busOpt ? Math.max(8, Math.round(busOpt.avgUsd * 2)) : undefined,
      };
      setDistanceKm(cmp.roadKm);
      setLiveRoute({
        fromName: a.name,
        toName: b.name,
        roadKm: cmp.roadKm,
        driveHours: road?.driveHours ?? Math.max(1, cmp.roadKm / 55),
        isOsrm: cmp.isLiveRoad,
        faresRoundTripUsd,
      });
      setLiveWeather(weather);
      setTripDest(b.name);
      setJCity(b.name);
    } catch {
      setLiveErr("Offline — showing distance estimate.");
    } finally {
      setLiveBusy(false);
    }
  };

  useEffect(() => {
    if (visible && !liveRoute) {
      void fetchLiveCampusData("Ahmedabad", "Udaipur");
    }
  }, [visible]);

  const railObj = RAIL_TIERS.find((r) => r.id === railTier) ?? RAIL_TIERS[0];
  const railRec = useMemo(() => getRailRecommendation(distanceKm, overnight), [distanceKm, overnight]);
  const isLiveDistanceActive = Boolean(liveRoute && liveRoute.roadKm === distanceKm);
  const railCostUsd = estimateOneWayFareUsd(railTier, distanceKm) * 2;
  const stayCostUsd = nights * stayUsd;
  const foodCostUsd = (nights + 1) * foodUsd;
  const perStudentExact = railCostUsd + stayCostUsd + foodCostUsd;
  const perStudentUsd = Math.round(perStudentExact * 100) / 100;
  const railPct = perStudentExact > 0 ? Math.round((railCostUsd / perStudentExact) * 100) : 0;
  const stayPct = perStudentExact > 0 ? Math.round((stayCostUsd / perStudentExact) * 100) : 0;
  const foodPct = Math.max(0, 100 - railPct - stayPct);
  const totalBatchUsd = Math.round(perStudentExact * groupSize * 100) / 100;

  const settlement = useMemo(() => computeSettlements(members, expenses), [members, expenses]);
  const doneCount = checks.filter((c) => c.done).length;
  const checkPct = checks.length > 0 ? Math.round((doneCount / checks.length) * 100) : 0;

  const semOptions = useMemo(
    () => ["All", ...Array.from(new Set(journeys.map((j) => j.semester)))],
    [journeys]
  );
  const visibleJourneys = useMemo(
    () => (semFilter === "All" ? journeys : journeys.filter((j) => j.semester === semFilter)),
    [journeys, semFilter]
  );
  const journeyStats = useMemo(() => {
    const cities = new Set(journeys.map((j) => j.city.toLowerCase())).size;
    const avgUsd =
      journeys.length > 0
        ? journeys.reduce((s, j) => s + j.spentPerStudentUsd, 0) / journeys.length
        : 0;
    return { count: journeys.length, cities, avgUsd };
  }, [journeys]);

  const letterText = useMemo(() => {
    const dest = sanitizeUserInput(tripDest, 40) || "[Destination]";
    const college = sanitizeUserInput(collegeName, 60) || "[College Name]";
    const name = sanitizeUserInput(studentName, 40) || "[Your Name]";
    const phone = sanitizeUserInput(coordPhone, 20) || "[Coordinator Phone]";
    if (letterType === "parent") {
      return [
        "Hi Mom & Dad,",
        "",
        `Sharing details for our college trip to ${dest} (${nights} night${nights > 1 ? "s" : ""}, ${groupSize} students).`,
        `• Mode: ${railObj.short} (~${distanceKm} km)`,
        `• Est. budget/student: ${money(perStudentUsd, currency)}`,
        `• Group contact: ${phone}`,
        "• Safety: College ID carried & live SOS GPS pin active in TripInside.",
        "",
        `Will update once we reach! — ${name}`,
      ].join("\n");
    }
    return [
      "To,",
      "The Head of Department / Faculty Coordinator,",
      college,
      "",
      `Subject: Permission for Student Group Journey / IV to ${dest}`,
      "",
      "Respected Sir/Madam,",
      `We, a batch of ${groupSize} students led by ${name}, request permission for a ${nights + 1}-day / ${nights}-night trip to ${dest} (~${distanceKm} km).`,
      `• Transport: ${railObj.short}`,
      `• Est. cost/student: ${money(perStudentUsd, currency)}`,
      `• Student Coordinator: ${name} (${phone})`,
      "",
      "All students will carry valid college ID cards and follow safety guidelines.",
      "",
      `Yours sincerely,\n${name}`,
    ].join("\n");
  }, [letterType, tripDest, collegeName, studentName, coordPhone, nights, groupSize, distanceKm, railObj.short, perStudentUsd, currency]);

  const openUrl = (url: string) => {
    if (isSafeExternalUrl(url)) void Linking.openURL(url);
  };

  const copyText = async (tag: string, text: string) => {
    await Clipboard.setStringAsync(text);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedTag(tag);
    setTimeout(() => setCopiedTag(null), 1600);
  };

  const applyBlueprint = (bp: (typeof BLUEPRINTS)[number]) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setActiveBpId(bp.id);
    setGroupSize(bp.groupSize);
    setNights(bp.nights);
    setDistanceKm(bp.distanceKm);
    setOvernight(bp.overnight);
    setRailTier(bp.railTier);
    setStayUsd(bp.stayUsd);
    setFoodUsd(bp.foodUsd);
  };

  const sharePlan = async () => {
    try {
      await Share.share({
        message: [
          `🎓 College Trip Plan (${groupSize} students · ${nights} nights)`,
          `Transport: ${railObj.short} · ~${distanceKm} km`,
          `Per student: ${money(perStudentUsd, currency)} · Batch total: ${money(totalBatchUsd, currency)}`,
          `UTS Unreserved Ticket App: https://www.utsonmobile.indianrail.gov.in/`,
        ].join("\n"),
      });
    } catch {
      // ignore dismiss
    }
  };

  const shareSettlement = async () => {
    const text = [
      `College Trip Split — Total: ${sym}${Math.round(settlement.total).toLocaleString()} (${sym}${Math.round(settlement.perHead).toLocaleString()}/student)`,
      ...(settlement.transfers.length > 0
        ? settlement.transfers.map((t) => `• ${t.from} → ${t.to}: ${sym}${t.amount.toLocaleString()}`)
        : ["• Everyone is even!"]),
    ].join("\n");
    try {
      await Share.share({ message: text });
    } catch {
      // ignore
    }
  };

  const addMember = () => {
    const nm = sanitizeUserInput(newMember, 20);
    if (!nm || members.some((m) => m.toLowerCase() === nm.toLowerCase())) return;
    const next = [...members, nm];
    setMembers(next);
    void AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(next));
    setNewMember("");
  };

  const removeMember = (nm: string) => {
    if (members.length <= 1) return;
    const next = members.filter((m) => m !== nm);
    setMembers(next);
    setExpPayerIdx(0);
    void AsyncStorage.setItem(MEMBERS_KEY, JSON.stringify(next));
  };

  const addExpense = () => {
    const lbl = sanitizeUserInput(expLabel, 40);
    const amt = Number(expAmt);
    if (!lbl || !Number.isFinite(amt) || amt <= 0) return;
    const paidBy = members[expPayerIdx % members.length] ?? members[0];
    const next = [{ id: `ge_${Date.now()}`, label: lbl, paidBy, amountLocal: Math.round(amt), currency }, ...expenses];
    setExpenses(next);
    void AsyncStorage.setItem(SPLIT_KEY, JSON.stringify(next));
    setExpLabel("");
    setExpAmt("");
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const removeExpense = (id: string) => {
    const next = expenses.filter((x) => x.id !== id);
    setExpenses(next);
    void AsyncStorage.setItem(SPLIT_KEY, JSON.stringify(next));
  };

  const addJourney = () => {
    const t = sanitizeUserInput(jTitle, 60);
    const c = sanitizeUserInput(jCity, 40);
    if (!t || !c) return;
    const next: JourneyEntry[] = [
      {
        id: `sj_${Date.now()}`,
        semester: sanitizeUserInput(jSem, 16) || "Sem",
        title: t,
        city: c,
        groupSize,
        mode: railTier === "ur" ? "UR Train" : railTier === "2s" ? "2S Train" : railTier === "sl" ? "SL/3AC" : "Bus",
        spentPerStudentUsd: perStudentUsd,
        note: sanitizeUserInput(jNote, 120) || "Saved via Campus Mode.",
      },
      ...journeys,
    ];
    setJourneys(next);
    void AsyncStorage.setItem(LOG_KEY, JSON.stringify(next));
    setJTitle("");
    setJCity("");
    setJNote("");
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const toggleCheck = (id: string) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    const next = checks.map((x) => (x.id === id ? { ...x, done: !x.done } : x));
    setChecks(next);
    void AsyncStorage.setItem(CHECK_KEY, JSON.stringify(next));
  };

  const addCheck = () => {
    const lbl = sanitizeUserInput(newCheck, 60);
    if (!lbl) return;
    const next = [...checks, { id: `ck_${Date.now()}`, label: lbl, done: false }];
    setChecks(next);
    void AsyncStorage.setItem(CHECK_KEY, JSON.stringify(next));
    setNewCheck("");
  };

  const removeCheck = (id: string) => {
    const next = checks.filter((x) => x.id !== id);
    setChecks(next);
    void AsyncStorage.setItem(CHECK_KEY, JSON.stringify(next));
  };

  const removeJourney = (id: string) => {
    const next = journeys.filter((x) => x.id !== id);
    setJourneys(next);
    void AsyncStorage.setItem(LOG_KEY, JSON.stringify(next));
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View>
              <Text style={styles.kicker}>CAMPUS MODE · UNRESERVED RAIL</Text>
              <Text style={styles.title}>Student &amp; College Hub</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close Student Hub">
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          {/* Compact Segmented Sub-Tab Switcher with Icons */}
          <View style={styles.subTabTrack}>
            {[
              { id: "plan" as const, label: "Plan", icon: "people" as const },
              { id: "rail" as const, label: "Train Tools", icon: "train" as const },
              { id: "letters" as const, label: "Letters", icon: "document-text" as const },
              { id: "journey" as const, label: `Log (${journeys.length})`, icon: "school" as const },
            ].map((t) => {
              const active = subTab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setSubTab(t.id);
                  }}
                  style={[styles.subTabPill, active && { backgroundColor: C.cyan }]}
                >
                  <Ionicons name={t.icon} size={13} color={active ? C.onAccent : C.textSub} />
                  <Text style={[styles.subTabTxt, active && { color: C.onAccent }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {/* Editorial Hero Banner with Topographic Vector Backdrop */}
            <View style={styles.heroCard}>
              <LinearGradient
                colors={isDark ? ["#071726", "#0B2C45", "#0B4666"] : ["#0D2238", "#0B557B", "#0B6E99"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <TopoBackdrop opacity={0.22} />
              <Text style={styles.heroBadge}>SEMESTER BREAKS · IVs · HOSTEL ESCAPES</Text>
              <Text style={styles.heroTitle}>Travel big on a student budget</Text>
              <View style={styles.heroCapRow}>
                {["UR / 2S / SL", "2–40 Split", "UPI Settle"].map((cap) => (
                  <View key={cap} style={styles.heroCapPill}>
                    <Text style={styles.heroCapTxt}>{cap}</Text>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                <Pressable onPress={() => openUrl("https://www.utsonmobile.indianrail.gov.in/")} style={styles.utsBtn}>
                  <Ionicons name="ticket" size={14} color="#061829" />
                  <Text style={styles.utsTxt}>UTS App ↗</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const f = liveRoute?.fromName ?? originQuery.trim();
                    const t = liveRoute?.toName ?? destQuery.trim();
                    onClose();
                    onOpenRoutes(f || undefined, t || undefined);
                  }}
                  style={styles.routeBtn}
                >
                  <Ionicons name="train-outline" size={14} color="#FFFFFF" />
                  <Text style={styles.routeBtnTxt}>Compare UR Rail</Text>
                </Pressable>
                {onOpenSafety ? (
                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenSafety();
                    }}
                    style={[styles.routeBtn, { borderColor: "rgba(251,113,133,0.45)", backgroundColor: "rgba(244,63,94,0.2)" }]}
                  >
                    <Ionicons name="shield-checkmark" size={14} color="#FECDD3" />
                    <Text style={[styles.routeBtnTxt, { color: "#FFE4E6" }]}>Live SOS</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => openUrl("https://enquiry.indianrail.gov.in/")} style={styles.routeBtn}>
                  <Text style={styles.routeBtnTxt}>NTES Live ↗</Text>
                </Pressable>
              </View>
            </View>

            {/* Cloud Sync & Live Batch Share Bar */}
            <View style={styles.cloudBar}>
              <View style={styles.cardHead}>
                <Text style={styles.cloudLbl}>CLOUD SYNC &amp; BATCH SHARE</Text>
                {cloudBusy ? <Text style={[styles.cloudLbl, { color: C.cyan }]}>Syncing…</Text> : null}
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Pressable onPress={() => void handleCloudPush()} style={styles.cloudBtn} disabled={cloudBusy}>
                  <Ionicons name="cloud-upload-outline" size={13} color={C.cyan} />
                  <Text style={styles.cloudBtnTxt}>Push</Text>
                </Pressable>
                <Pressable onPress={() => void handleCloudPull()} style={styles.cloudBtn} disabled={cloudBusy}>
                  <Ionicons name="cloud-download-outline" size={13} color={C.cyan} />
                  <Text style={styles.cloudBtnTxt}>Pull</Text>
                </Pressable>
                <Pressable onPress={() => void handlePublishShare()} style={[styles.cloudBtn, { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` }]} disabled={cloudBusy}>
                  <Ionicons name="link-outline" size={13} color={C.emerald} />
                  <Text style={[styles.cloudBtnTxt, { color: C.emerald }]}>Publish Link</Text>
                </Pressable>
              </View>
              {cloudMsg ? <Text style={styles.cloudMsg}>{cloudMsg}</Text> : null}
              {shares.slice(0, 3).map((sh) => (
                <View key={sh.token} style={styles.shareRow}>
                  <Text style={styles.shareMeta} numberOfLines={1}>
                    {`${sh.title} · ${sh.viewCount} views`}
                  </Text>
                  <Pressable onPress={() => void handleRevokeShare(sh.token)} hitSlop={6}>
                    <Text style={styles.revokeTxt}>Revoke</Text>
                  </Pressable>
                </View>
              ))}
            </View>

            {subTab === "plan" ? (
              <>
                {/* 1-Tap Interactive Blueprints */}
                <View style={{ gap: 8 }}>
                  {[BLUEPRINTS.slice(0, 2), BLUEPRINTS.slice(2, 4)].map((pair, rIdx) => (
                    <View key={rIdx} style={styles.gridRow}>
                      {pair.map((b) => {
                        const active = activeBpId === b.id;
                        const tint = BP_TINT[b.id] ?? BP_TINT.wknd;
                        return (
                          <Pressable
                            key={b.id}
                            onPress={() => applyBlueprint(b)}
                            style={[
                              styles.bpCard,
                              active && { borderColor: tint.accent, backgroundColor: isDark ? tint.dark : tint.light },
                            ]}
                          >
                            <View style={styles.cardHead}>
                              <View style={[styles.bpIconBadge, { backgroundColor: isDark ? tint.dark : tint.light }]}>
                                <Ionicons name={BP_ICON[b.id] ?? "compass"} size={14} color={tint.accent} />
                              </View>
                              <Text style={[styles.bpPrice, { color: active ? tint.accent : C.emerald }]}>
                                {active
                                  ? "✓ Loaded"
                                  : `~${money(
                                      estimateOneWayFareUsd(b.railTier, b.distanceKm) * 2 +
                                        b.nights * b.stayUsd +
                                        (b.nights + 1) * b.foodUsd,
                                      currency
                                    )}`}
                              </Text>
                            </View>
                            <Text style={styles.bpTitle}>{b.title}</Text>
                            <Text style={styles.bpTag}>{b.tag}</Text>
                            <Text style={styles.bpDesc}>{b.desc}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>

                {/* Batch Calculator + Smart Recommender */}
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardTitle}>Batch Split Calculator</Text>
                    <Pressable onPress={() => void sharePlan()} hitSlop={8}>
                      <Text style={styles.linkTxt}>Share ↗</Text>
                    </Pressable>
                  </View>

                  <View style={styles.stepRow}>
                    <View style={styles.stepper}>
                      <Text style={styles.stepLbl}>Students</Text>
                      <View style={styles.stepCtrl}>
                        <Pressable onPress={() => setGroupSize((n) => Math.max(2, n - 1))} style={styles.pmBtn}>
                          <Ionicons name="remove" size={14} color={C.text} />
                        </Pressable>
                        <Text style={styles.stepVal}>{groupSize}</Text>
                        <Pressable onPress={() => setGroupSize((n) => Math.min(40, n + 1))} style={styles.pmBtn}>
                          <Ionicons name="add" size={14} color={C.text} />
                        </Pressable>
                      </View>
                    </View>
                    <View style={styles.stepper}>
                      <Text style={styles.stepLbl}>Nights</Text>
                      <View style={styles.stepCtrl}>
                        <Pressable onPress={() => setNights((n) => Math.max(1, n - 1))} style={styles.pmBtn}>
                          <Ionicons name="remove" size={14} color={C.text} />
                        </Pressable>
                        <Text style={styles.stepVal}>{nights}</Text>
                        <Pressable onPress={() => setNights((n) => Math.min(8, n + 1))} style={styles.pmBtn}>
                          <Ionicons name="add" size={14} color={C.text} />
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  <View style={styles.stepRow}>
                    <View style={styles.stepper}>
                      <Text style={styles.stepLbl}>Hostel / night</Text>
                      <View style={styles.stepCtrl}>
                        <Pressable onPress={() => setStayUsd((n) => Math.max(2, n - 2))} style={styles.pmBtn}>
                          <Ionicons name="remove" size={14} color={C.text} />
                        </Pressable>
                        <Text style={styles.stepValSm}>{money(stayUsd, currency)}</Text>
                        <Pressable onPress={() => setStayUsd((n) => Math.min(50, n + 2))} style={styles.pmBtn}>
                          <Ionicons name="add" size={14} color={C.text} />
                        </Pressable>
                      </View>
                    </View>
                    <View style={styles.stepper}>
                      <Text style={styles.stepLbl}>Food / day</Text>
                      <View style={styles.stepCtrl}>
                        <Pressable onPress={() => setFoodUsd((n) => Math.max(2, n - 1))} style={styles.pmBtn}>
                          <Ionicons name="remove" size={14} color={C.text} />
                        </Pressable>
                        <Text style={styles.stepValSm}>{money(foodUsd, currency)}</Text>
                        <Pressable onPress={() => setFoodUsd((n) => Math.min(35, n + 1))} style={styles.pmBtn}>
                          <Ionicons name="add" size={14} color={C.text} />
                        </Pressable>
                      </View>
                    </View>
                  </View>

                  {/* Live Real-Data Route & Weather Lookup */}
                  <View style={[styles.liveBox, { backgroundColor: isDark ? "#0C2434" : "#F0F9FF", borderColor: `${C.cyan}55` }]}>
                    <View style={styles.cardHead}>
                      <Text style={[styles.recTitle, { color: C.cyan }]}>Live Route &amp; Weather</Text>
                      {liveRoute ? (
                        <Text style={[styles.liveBadge, { color: isLiveDistanceActive && liveRoute.isOsrm ? C.emerald : C.amber }]}>
                          {isLiveDistanceActive && liveRoute.isOsrm
                            ? `OSRM ${distanceKm} km`
                            : `Custom ${distanceKm} km`}
                        </Text>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      <TextInput value={originQuery} onChangeText={setOriginQuery} placeholder="From city" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1, height: 38 }]} />
                      <TextInput value={destQuery} onChangeText={setDestQuery} placeholder="To city" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1, height: 38 }]} />
                    </View>
                    <Pressable onPress={() => void fetchLiveCampusData()} style={[styles.saveBtn, { height: 36 }]} disabled={liveBusy}>
                      <Ionicons name="navigate" size={14} color={C.onAccent} />
                      <Text style={[styles.saveTxt, { fontSize: 12 }]}>{liveBusy ? "Fetching live data…" : "Fetch Live Route & Weather"}</Text>
                    </Pressable>
                    {liveErr ? <Text style={[styles.tipLine, { color: C.amber }]}>{liveErr}</Text> : null}
                    {liveRoute ? (
                      <View style={styles.liveInfoRow}>
                        <Text style={[styles.tipLineMuted, { flex: 1 }]}>
                          {`${liveRoute.fromName} → ${liveRoute.toName} · ~${liveRoute.driveHours.toFixed(1)}h road (check NTES for rail)${liveWeather ? ` · ${liveWeather.tempC}°C ${liveWeather.label}` : ""}`}
                        </Text>
                        <Pressable onPress={() => openUrl(`https://www.google.com/maps/search/hostel+in+${encodeURIComponent(liveRoute.toName)}`)} hitSlop={6}>
                          <Text style={[styles.linkTxt, { color: C.emerald, fontSize: 11 }]}>Hostels ↗</Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  {/* Smart UR vs 2S vs SL Recommender */}
                  <View style={[styles.recBox, { backgroundColor: isDark ? "#231B0E" : "#FFFBEB", borderColor: `${C.amber}66` }]}>
                    <View style={styles.cardHead}>
                      <Text style={[styles.recTitle, { color: C.amber }]}>UR / 2S / SL Recommender</Text>
                      <Pressable
                        onPress={() => setOvernight((v) => !v)}
                        style={[styles.nightPill, overnight && { backgroundColor: C.amber }]}
                      >
                        <Text style={[styles.nightTxt, overnight && { color: "#061829" }]}>
                          {overnight ? "Overnight ON" : "Daytime"}
                        </Text>
                      </Pressable>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                      {DIST_PRESETS.map((km) => (
                        <Pressable
                          key={km}
                          onPress={() => setDistanceKm(km)}
                          style={[styles.distPill, distanceKm === km && { backgroundColor: C.amber, borderColor: C.amber }]}
                        >
                          <Text style={[styles.distTxt, distanceKm === km && { color: "#061829" }]}>{`${km} km`}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <Text style={styles.recDesc}>
                      <Text style={{ fontWeight: "700" }}>{railRec.title}: </Text>
                      {railRec.reason}
                    </Text>
                    {railTier !== railRec.tier ? (
                      <Pressable onPress={() => setRailTier(railRec.tier)} hitSlop={6}>
                        <Text style={[styles.linkTxt, { color: C.amber }]}>Apply recommended tier →</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {RAIL_TIERS.map((r) => (
                      <Pressable
                        key={r.id}
                        onPress={() => {
                          if (Platform.OS !== "web") void Haptics.selectionAsync();
                          setRailTier(r.id);
                        }}
                        style={[styles.tierPill, railTier === r.id && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                      >
                        <Text style={[styles.tierTxt, railTier === r.id && { color: C.onAccent }]}>{r.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.resultBox}>
                    <View style={[styles.ticketNotch, { left: -9 }]} />
                    <View style={[styles.ticketNotch, { right: -9 }]} />
                    <View style={styles.ticketTopRow}>
                      <Text style={styles.ticketSerial}>{`CAMPUS PASS · ${railObj.label}`}</Text>
                      <Text style={styles.ticketSerial}>{`${groupSize} PAX · ${nights}N/${nights + 1}D`}</Text>
                    </View>
                    <View style={styles.ticketDash} />
                    <View style={{ flexDirection: "row" }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resLbl}>PER STUDENT</Text>
                        <Text style={styles.resVal}>{money(perStudentUsd, currency)}</Text>
                      </View>
                      <View style={{ flex: 1, paddingLeft: 12, borderLeftWidth: 1, borderStyle: "dashed", borderColor: C.borderStrong }}>
                        <Text style={[styles.resLbl, { color: C.emerald }]}>{`TOTAL (${groupSize})`}</Text>
                        <Text style={[styles.resVal, { color: C.emerald }]}>{money(totalBatchUsd, currency)}</Text>
                      </View>
                    </View>
                    <View style={styles.breakTrack}>
                      <View style={{ width: `${railPct}%`, height: "100%", backgroundColor: C.cyan }} />
                      <View style={{ width: `${stayPct}%`, height: "100%", backgroundColor: C.emerald }} />
                      <View style={{ width: `${foodPct}%`, height: "100%", backgroundColor: C.amber }} />
                    </View>
                    <View style={styles.breakLegend}>
                      <Text style={[styles.breakTxt, { color: C.cyan }]}>{`● Rail ${railPct}%`}</Text>
                      <Text style={[styles.breakTxt, { color: C.emerald }]}>{`● Stay ${stayPct}%`}</Text>
                      <Text style={[styles.breakTxt, { color: C.amber }]}>{`● Food ${foodPct}%`}</Text>
                    </View>
                    <Text style={{ fontSize: 10, color: C.textMuted }}>
                      {`Distance-slab est. (${distanceKm} km) · Verify final fares on UTS / IRCTC`}
                    </Text>
                  </View>
                </View>

                {/* Live Group UPI Split & Settle */}
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardTitle}>Group UPI Split &amp; Settle</Text>
                    <Pressable onPress={() => void shareSettlement()} hitSlop={8}>
                      <Text style={[styles.linkTxt, { color: C.emerald }]}>Share Split ↗</Text>
                    </Pressable>
                  </View>

                  <View style={styles.chipWrap}>
                    {members.map((m, idx) => (
                      <Pressable key={m} onPress={() => removeMember(m)} style={styles.memberChip}>
                        <View style={[styles.avatarDot, { backgroundColor: AVATAR_BG[idx % AVATAR_BG.length] }]}>
                          <Text style={styles.avatarTxt}>{m.charAt(0).toUpperCase()}</Text>
                        </View>
                        <Text style={styles.memberTxt}>{m}{members.length > 1 ? " ×" : ""}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={newMember} onChangeText={setNewMember} placeholder="Add friend name" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                    <Pressable onPress={addMember} style={styles.miniAddBtn}>
                      <Text style={styles.miniAddTxt}>+ Add</Text>
                    </Pressable>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={expLabel} onChangeText={setExpLabel} placeholder="Item (Hostel)" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1.3 }]} />
                    <TextInput value={expAmt} onChangeText={setExpAmt} keyboardType="numeric" placeholder={`${sym} amt`} placeholderTextColor={C.textMuted} style={[styles.input, { flex: 0.7 }]} />
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Pressable
                      onPress={() => setExpPayerIdx((i) => (i + 1) % members.length)}
                      style={styles.payerBtn}
                    >
                      <Text style={styles.payerTxt}>{`Paid by: ${members[expPayerIdx % members.length]} ↻`}</Text>
                    </Pressable>
                    <Pressable onPress={addExpense} style={[styles.saveBtn, { flex: 1, backgroundColor: C.emerald }]}>
                      <Text style={styles.saveTxt}>Add Expense</Text>
                    </Pressable>
                  </View>

                  <View style={[styles.settleBox, { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` }]}>
                    <Text style={[styles.settleHead, { color: C.emerald }]}>
                      {`Total ${sym}${Math.round(settlement.total).toLocaleString()} · ${sym}${Math.round(settlement.perHead).toLocaleString()}/student`}
                    </Text>
                    {settlement.transfers.length === 0 ? (
                      <Text style={[styles.tipLine, { color: C.emerald }]}>✓ Everyone is all squared up!</Text>
                    ) : (
                      settlement.transfers.map((t, i) => (
                        <View key={i} style={styles.transferRow}>
                          <Text style={[styles.transferTxt, { color: C.text }]}>
                            {`${t.from} → ${t.to}`}
                          </Text>
                          <View style={[styles.transferPill, { backgroundColor: C.emerald }]}>
                            <Text style={styles.transferAmt}>{`${sym}${t.amount.toLocaleString()}`}</Text>
                          </View>
                        </View>
                      ))
                    )}
                  </View>

                  {expenses.map((ex) => (
                    <View key={ex.id} style={styles.jRow}>
                      <Text style={[styles.jNote, { flex: 1, color: C.text }]}>
                        {ex.label} <Text style={{ color: C.textMuted }}>({ex.paidBy})</Text>
                      </Text>
                      <Text style={[styles.jMeta, { color: C.emerald }]}>{`${FX[ex.currency ?? currency].symbol}${ex.amountLocal.toLocaleString()}`}</Text>
                      <Pressable onPress={() => removeExpense(ex.id)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={15} color={C.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            {subTab === "letters" ? (
              <>
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardTitle}>Permission Letter Generator</Text>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {(["parent", "hod"] as const).map((k) => (
                        <Pressable
                          key={k}
                          onPress={() => setLetterType(k)}
                          style={[styles.miniPill, letterType === k && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                        >
                          <Text style={[styles.miniPillTxt, letterType === k && { color: C.onAccent }]}>
                            {k === "parent" ? "Parent" : "HOD / IV"}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={studentName} onChangeText={setStudentName} placeholder="Your Name" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                    <TextInput value={tripDest} onChangeText={setTripDest} placeholder="Destination" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={collegeName} onChangeText={setCollegeName} placeholder="College Name" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                    <TextInput value={coordPhone} onChangeText={setCoordPhone} keyboardType="phone-pad" placeholder="Coord. Phone" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                  </View>

                  <View style={styles.letterBox}>
                    <Text style={styles.letterTxt}>{letterText}</Text>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={() => void copyText("letter", letterText)} style={[styles.saveBtn, { flex: 1 }]}>
                      <Ionicons name={copiedTag === "letter" ? "checkmark" : "copy-outline"} size={15} color={C.onAccent} />
                      <Text style={styles.saveTxt}>{copiedTag === "letter" ? "Copied!" : "Copy"}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openUrl(`https://wa.me/?text=${encodeURIComponent(letterText)}`)}
                      style={[styles.saveBtn, { flex: 1, backgroundColor: "#15803D" }]}
                    >
                      <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
                      <Text style={[styles.saveTxt, { color: "#FFFFFF" }]}>WhatsApp</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.card, { borderColor: `${C.amber}66`, backgroundColor: isDark ? "#231B0E" : "#FFFBEB" }]}>
                  <Text style={[styles.cardTitle, { color: C.amber }]}>Unreserved (UR / GS / UTS) Playbook</Text>
                  <Text style={styles.tipLine}>• Book paperless QR ticket in UTS app outside the station geofence.</Text>
                  <Text style={styles.tipLine}>• Reach platform 35–45 min early near front/rear GS coach markers.</Text>
                  <Text style={styles.tipLine}>• Compact backpack + cable lock beats big wheeled bags in UR coaches.</Text>
                  <Text style={styles.tipLine}>• For trips over 200 km, compare 2S / SL on IRCTC for guaranteed seats.</Text>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Student ID &amp; Concession Tips</Text>
                  <Text style={styles.tipLineMuted}>• Carry original College ID for reduced entry at forts &amp; museums.</Text>
                  <Text style={styles.tipLineMuted}>• Verify current rail concession eligibility directly at station counters / IRCTC.</Text>
                  <Text style={styles.tipLineMuted}>• Check official airline student fare pages for extra baggage promos.</Text>
                </View>
              </>
            ) : null}

            {subTab === "rail" ? (
              <RailCompanionSection
                onUseStationDest={(city) => {
                  setDestQuery(city);
                  setTripDest(city);
                  setSubTab("plan");
                }}
                onOpenRoutes={(from, to) => {
                  onClose();
                  onOpenRoutes(from, to);
                }}
              />
            ) : null}

            {subTab === "journey" ? (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>College Journey Log</Text>
                  <View style={styles.statsRow}>
                    <View style={styles.statBox}>
                      <Text style={styles.statVal}>{journeyStats.count}</Text>
                      <Text style={styles.statLbl}>TRIPS</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={[styles.statVal, { color: C.emerald }]}>{journeyStats.cities}</Text>
                      <Text style={styles.statLbl}>CITIES</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={[styles.statVal, { color: C.amber }]}>{money(journeyStats.avgUsd, currency)}</Text>
                      <Text style={styles.statLbl}>AVG/EA</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={jSem} onChangeText={setJSem} placeholder="Sem 5" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 0.45 }]} />
                    <TextInput value={jCity} onChangeText={setJCity} placeholder="City" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 0.55 }]} />
                  </View>
                  <TextInput value={jTitle} onChangeText={setJTitle} placeholder="Trip title (e.g. Diu Weekend)" placeholderTextColor={C.textMuted} style={styles.input} />
                  <TextInput value={jNote} onChangeText={setJNote} placeholder="Memory or tip for juniors" placeholderTextColor={C.textMuted} style={styles.input} />
                  <Pressable onPress={addJourney} style={styles.saveBtn}>
                    <Ionicons name="add-circle" size={16} color={C.onAccent} />
                    <Text style={styles.saveTxt}>Log College Trip</Text>
                  </Pressable>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    {semOptions.map((s) => (
                      <Pressable
                        key={s}
                        onPress={() => setSemFilter(s)}
                        style={[styles.miniPill, semFilter === s && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                      >
                        <Text style={[styles.miniPillTxt, semFilter === s && { color: C.onAccent }]}>{s}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>

                  <View style={styles.timelineWrap}>
                    {visibleJourneys.length === 0 ? (
                      <Text style={styles.tipLineMuted}>{`No trips logged for ${semFilter} yet.`}</Text>
                    ) : (
                      visibleJourneys.map((j, idx) => (
                        <View key={j.id} style={styles.tlItem}>
                          <View style={styles.tlRail}>
                            <View style={styles.tlDot} />
                            {idx < visibleJourneys.length - 1 ? <View style={styles.tlLine} /> : null}
                          </View>
                          <View style={[styles.jRow, { flex: 1 }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.jMeta}>{`${j.semester} · ${j.city} · ${j.mode} · ${money(j.spentPerStudentUsd, currency)}/ea`}</Text>
                              <Text style={styles.jTitle}>{j.title}</Text>
                              <Text style={styles.jNote}>{j.note}</Text>
                            </View>
                            <Pressable onPress={() => removeJourney(j.id)} hitSlop={8}>
                              <Ionicons name="trash-outline" size={16} color={C.textMuted} />
                            </Pressable>
                          </View>
                        </View>
                      ))
                    )}
                  </View>
                </View>

                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Text style={styles.cardTitle}>Student Checklist</Text>
                    <Text style={[styles.jMeta, { color: C.emerald }]}>{`${doneCount}/${checks.length} (${checkPct}%)`}</Text>
                  </View>
                  <View style={styles.progTrack}>
                    <View style={[styles.progFill, { width: `${checkPct}%`, backgroundColor: C.emerald }]} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput value={newCheck} onChangeText={setNewCheck} placeholder="Add item (Lab record, hoodie…)" placeholderTextColor={C.textMuted} style={[styles.input, { flex: 1 }]} />
                    <Pressable onPress={addCheck} style={styles.miniAddBtn}>
                      <Text style={styles.miniAddTxt}>+ Add</Text>
                    </Pressable>
                  </View>
                  {checks.map((ck) => (
                    <View key={ck.id} style={styles.chkRow}>
                      <Pressable onPress={() => toggleCheck(ck.id)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <Ionicons name={ck.done ? "checkbox" : "square-outline"} size={18} color={ck.done ? C.emerald : C.textMuted} />
                        <Text style={[styles.chkTxt, ck.done && { textDecorationLine: "line-through", color: C.textMuted }]}>
                          {ck.label}
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => removeCheck(ck.id)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={14} color={C.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.68)", justifyContent: "flex-end" },
    sheet: {
      maxHeight: "93%", backgroundColor: C.bg,
      borderTopLeftRadius: RADIUS.r24, borderTopRightRadius: RADIUS.r24,
      borderWidth: 1, borderColor: C.border, paddingBottom: 20,
    },
    handle: { alignSelf: "center", width: 42, height: 4, borderRadius: 2, backgroundColor: C.textMuted, opacity: 0.4, marginTop: 10 },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
    kicker: { ...MONO, fontSize: 10, color: C.amber, fontWeight: "700", letterSpacing: 1.1 },
    title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
    closeBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    subTabTrack: {
      flexDirection: "row", gap: 4, marginHorizontal: 16, marginBottom: 10,
      padding: 4, borderRadius: RADIUS.full, backgroundColor: C.surface2,
      borderWidth: 1, borderColor: C.border,
    },
    subTabPill: {
      flex: 1, height: 34, borderRadius: RADIUS.full,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
    },
    subTabTxt: { fontSize: 11, fontWeight: "700", color: C.textSub },
    body: { paddingHorizontal: 16, gap: 12, paddingBottom: 24 },
    heroCard: { borderRadius: RADIUS.r16, overflow: "hidden", padding: 16, gap: 6 },
    heroCapRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    heroCapPill: {
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full,
      backgroundColor: "rgba(255,255,255,0.12)", borderWidth: 1, borderColor: "rgba(255,255,255,0.18)",
    },
    heroCapTxt: { ...MONO, fontSize: 9.5, fontWeight: "700", color: "#E0F2FE" },
    cloudBar: {
      borderRadius: RADIUS.r12, padding: 12,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, gap: 8,
    },
    cloudLbl: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.textMuted, letterSpacing: 0.8 },
    cloudBtn: {
      flex: 1, height: 34, borderRadius: RADIUS.full,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    cloudBtnTxt: { fontSize: 11, fontWeight: "700", color: C.cyan },
    cloudMsg: { fontSize: 11, fontWeight: "600", color: C.cyan },
    shareRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, paddingTop: 2 },
    shareMeta: { flex: 1, ...MONO, fontSize: 10.5, color: C.textSub },
    revokeTxt: { fontSize: 11, fontWeight: "700", color: C.coral },
    heroBadge: { ...MONO, fontSize: 9.5, fontWeight: "700", color: "#FDE68A", letterSpacing: 0.9 },
    heroTitle: { fontSize: 20, fontWeight: "700", color: "#FFFFFF" },
    utsBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: "#FBBF24" },
    utsTxt: { fontSize: 12, fontWeight: "700", color: "#061829" },
    routeBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full, backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.24)" },
    routeBtnTxt: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
    gridRow: { flexDirection: "row", gap: 8 },
    bpCard: { flex: 1, padding: 12, borderRadius: RADIUS.r12, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, gap: 3 },
    bpIconBadge: { width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center" },
    bpTag: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.cyan },
    bpTitle: { fontSize: 13.5, fontWeight: "700", color: C.text, marginTop: 2 },
    bpDesc: { fontSize: 11, color: C.textSub, lineHeight: 15 },
    bpPrice: { ...MONO, fontSize: 11, fontWeight: "700", color: C.emerald },
    card: { backgroundColor: C.surface, borderRadius: RADIUS.r16, padding: 14, borderWidth: 1, borderColor: C.border, gap: 10 },
    cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: "700", color: C.text },
    linkTxt: { fontSize: 12, fontWeight: "700", color: C.cyan },
    stepRow: { flexDirection: "row", gap: 10 },
    stepper: { flex: 1, padding: 10, borderRadius: RADIUS.r12, backgroundColor: C.surface2, gap: 6 },
    stepLbl: { fontSize: 11, fontWeight: "600", color: C.textSub },
    stepCtrl: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    pmBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
    stepVal: { ...MONO, fontSize: 16, fontWeight: "700", color: C.text },
    stepValSm: { ...MONO, fontSize: 13, fontWeight: "700", color: C.text },
    recBox: { borderRadius: RADIUS.r12, padding: 10, borderWidth: 1, gap: 7 },
    liveBox: { borderRadius: RADIUS.r12, padding: 10, borderWidth: 1, gap: 7 },
    liveBadge: { ...MONO, fontSize: 9.5, fontWeight: "700" },
    liveInfoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    recTitle: { fontSize: 12, fontWeight: "700" },
    recDesc: { fontSize: 11.5, color: isDark ? "#FDE68A" : "#78350F", lineHeight: 16 },
    nightPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: C.surface, borderWidth: 1, borderColor: `${C.amber}77` },
    nightTxt: { fontSize: 10, fontWeight: "700", color: C.amber },
    distPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full, backgroundColor: C.surface, borderWidth: 1, borderColor: `${C.amber}55` },
    distTxt: { ...MONO, fontSize: 10.5, fontWeight: "700", color: C.amber },
    tierPill: { flex: 1, height: 34, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center", backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
    tierTxt: { fontSize: 10.5, fontWeight: "700", color: C.textSub },
    resultBox: {
      position: "relative", overflow: "hidden", gap: 8, padding: 14,
      borderRadius: RADIUS.r16, backgroundColor: isDark ? "#0D202C" : "#F0F9FF",
      borderWidth: 1, borderColor: C.borderStrong,
    },
    ticketNotch: {
      position: "absolute", top: 30, width: 18, height: 18, borderRadius: 9,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderStrong,
    },
    ticketTopRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    ticketSerial: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.cyan, letterSpacing: 0.8 },
    ticketDash: { borderTopWidth: 1, borderStyle: "dashed", borderColor: C.borderStrong },
    breakTrack: { flexDirection: "row", height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: C.surface2 },
    breakLegend: { flexDirection: "row", justifyContent: "space-between", gap: 6 },
    breakTxt: { ...MONO, fontSize: 10, fontWeight: "700" },
    resLbl: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.cyan },
    resVal: { ...MONO, fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
    chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    memberChip: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingLeft: 3, paddingRight: 10, paddingVertical: 3,
      borderRadius: RADIUS.full, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    avatarDot: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
    avatarTxt: { fontSize: 10, fontWeight: "700", color: "#FFFFFF" },
    memberTxt: { fontSize: 11.5, fontWeight: "700", color: C.text },
    miniAddBtn: { height: 42, paddingHorizontal: 14, borderRadius: RADIUS.r8, alignItems: "center", justifyContent: "center", backgroundColor: C.cyan },
    miniAddTxt: { fontSize: 12, fontWeight: "700", color: C.onAccent },
    payerBtn: { height: 42, paddingHorizontal: 12, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center", backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
    payerTxt: { fontSize: 11.5, fontWeight: "700", color: C.text },
    settleBox: { borderRadius: RADIUS.r12, padding: 11, borderWidth: 1, gap: 6 },
    settleHead: { fontSize: 12, fontWeight: "700" },
    settleLine: { ...MONO, fontSize: 12, fontWeight: "700" },
    transferRow: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      backgroundColor: isDark ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.85)",
      borderRadius: RADIUS.r8, paddingHorizontal: 10, paddingVertical: 6,
    },
    transferTxt: { fontSize: 12.5, fontWeight: "700" },
    transferPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: RADIUS.full },
    transferAmt: { ...MONO, fontSize: 11, fontWeight: "700", color: "#FFFFFF" },
    timelineWrap: { gap: 6 },
    tlItem: { flexDirection: "row", alignItems: "stretch", gap: 8 },
    tlRail: { width: 12, alignItems: "center", paddingTop: 14 },
    tlDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.cyan, borderWidth: 2, borderColor: C.surface },
    tlLine: { width: 2, flex: 1, backgroundColor: `${C.cyan}44`, marginTop: 2 },
    miniPill: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
    miniPillTxt: { fontSize: 11, fontWeight: "700", color: C.textSub },
    letterBox: { padding: 12, borderRadius: RADIUS.r12, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
    letterTxt: { fontSize: 12, color: C.text, lineHeight: 18 },
    statsRow: { flexDirection: "row", gap: 8 },
    statBox: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.r12, backgroundColor: C.surface2, alignItems: "center" },
    statVal: { ...MONO, fontSize: 16, fontWeight: "700", color: C.cyan },
    statLbl: { ...MONO, fontSize: 9, fontWeight: "700", color: C.textMuted, marginTop: 1 },
    progTrack: { height: 6, borderRadius: 3, backgroundColor: C.surface2, overflow: "hidden" },
    progFill: { height: "100%", borderRadius: 3 },
    tipLine: { fontSize: 12, color: isDark ? "#FDE68A" : "#78350F", lineHeight: 17 },
    tipLineMuted: { fontSize: 12, color: C.textSub, lineHeight: 17 },
    input: { height: 42, borderRadius: RADIUS.r8, paddingHorizontal: 12, backgroundColor: C.surface2, color: C.text, fontSize: 13, borderWidth: 1, borderColor: C.border },
    saveBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 42, borderRadius: RADIUS.full, backgroundColor: C.cyan },
    saveTxt: { fontSize: 13, fontWeight: "700", color: C.onAccent },
    jRow: { flexDirection: "row", alignItems: "center", gap: 8, padding: 11, borderRadius: RADIUS.r12, backgroundColor: C.surface2 },
    jMeta: { ...MONO, fontSize: 10, fontWeight: "700", color: C.cyan },
    jTitle: { fontSize: 14, fontWeight: "700", color: C.text, marginTop: 1 },
    jNote: { fontSize: 11.5, color: C.textSub, marginTop: 1 },
    chkRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 },
    chkTxt: { flex: 1, fontSize: 12.5, color: C.text },
  });
