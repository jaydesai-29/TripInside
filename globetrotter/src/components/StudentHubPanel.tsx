import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Briefcase,
  CheckSquare,
  CloudDownload,
  CloudRain,
  CloudUpload,
  Compass,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  IndianRupee,
  Link2,
  MapPin,
  MessageCircle,
  Music,
  Plus,
  Search,
  Sparkles,
  Square,
  Ticket,
  TrainFront,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import type { CurrencyCode } from "../types";
import { compareTransitModes } from "../lib/routeCompare";
import { fetch7DayForecast, type DailyForecast } from "../lib/freeApis";
import { fetchRoadRoute, searchCities } from "../lib/services";
import { CURRENCY_RATES, formatMoney } from "../lib/utils";
import { RailCompanionTab } from "./RailCompanionTab";

type HubTab = "plan" | "rail" | "letters" | "journey";
type RailTierKey = "ur" | "2s" | "sl" | "bus";

interface JourneyEntry {
  id: string;
  semester: string;
  title: string;
  city: string;
  groupSize: number;
  mode: "UR Train" | "2S Train" | "SL/3AC Train" | "Bus" | "Road" | "Flight";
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

const LOG_KEY = "ti_student_journey_v1";
const CHECK_KEY = "ti_student_checklist_v1";
const SPLIT_KEY = "ti_student_split_v1";
const MEMBERS_KEY = "ti_student_members_v1";

const BLUEPRINTS: Array<{
  id: string;
  title: string;
  tag: string;
  mode: JourneyEntry["mode"];
  railTier: RailTierKey;
  groupSize: number;
  nights: number;
  distanceKm: number;
  overnight: boolean;
  stayPerNightUsd: number;
  foodPerDayUsd: number;
  estUsd: number;
  desc: string;
}> = [
  {
    id: "weekend",
    title: "Exam-Break Weekend",
    tag: "2D · Ultra Budget",
    mode: "UR Train",
    railTier: "ur",
    groupSize: 6,
    nights: 1,
    distanceKm: 165,
    overnight: false,
    stayPerNightUsd: 7,
    foodPerDayUsd: 5,
    estUsd: 23,
    desc: "Hostel dorm + street food + paperless UTS unreserved ticket.",
  },
  {
    id: "iv",
    title: "Industrial Visit (IV)",
    tag: "3D · Batch 20–40",
    mode: "SL/3AC Train",
    railTier: "sl",
    groupSize: 28,
    nights: 2,
    distanceKm: 540,
    overnight: true,
    stayPerNightUsd: 10,
    foodPerDayUsd: 7,
    estUsd: 75,
    desc: "Faculty-ready headcount split, shared bus transfers & group stay.",
  },
  {
    id: "fest",
    title: "College Fest / Hackathon",
    tag: "3D · Campus Hop",
    mode: "2S Train",
    railTier: "2s",
    groupSize: 4,
    nights: 2,
    distanceKm: 280,
    overnight: false,
    stayPerNightUsd: 6,
    foodPerDayUsd: 6,
    estUsd: 44,
    desc: "Guaranteed 2S seat + campus guesthouse + late-night food split.",
  },
  {
    id: "classic",
    title: "Semester-Break Classic",
    tag: "5D · Goa / Hills",
    mode: "SL/3AC Train",
    railTier: "sl",
    groupSize: 6,
    nights: 4,
    distanceKm: 680,
    overnight: true,
    stayPerNightUsd: 11,
    foodPerDayUsd: 8,
    estUsd: 118,
    desc: "Goa, Manali, Udaipur or Gokarna split evenly across 4–8 friends.",
  },
];

const DEFAULT_CHECKLIST: CheckItem[] = [
  { id: "s1", label: "Valid College ID card (for museum & student discounts)", done: true },
  { id: "s2", label: "UTS on Mobile app installed (paperless UR QR ticket)", done: false },
  { id: "s3", label: "20,000 mAh power bank + cable lock for train bags", done: false },
  { id: "s4", label: "Parent / mentor permission & live contact shared", done: false },
  { id: "s5", label: "Basic meds, water bottle & photocopies of ID", done: false },
];

const RAIL_EST_USD: Record<RailTierKey, { label: string; short: string }> = {
  ur: { label: "UR / GS Train (UTS)", short: "UR / GS" },
  "2s": { label: "2S Reserved Seat", short: "2S Seat" },
  sl: { label: "Reserved SL / 3AC", short: "SL / 3AC" },
  bus: { label: "AC Sleeper Bus", short: "Sleeper Bus" },
};

// Distance-slab one-way USD estimate (aligned 1:1 with backend _lib.ts & Android)
function estimateOneWayFareUsd(tier: RailTierKey, distanceKm: number): number {
  const km = Math.max(15, Math.min(5000, distanceKm));
  if (tier === "ur") return Math.round(Math.max(0.6, 0.35 + km * 0.0085) * 100) / 100;
  if (tier === "2s") return Math.round(Math.max(1.2, 0.75 + km * 0.0135) * 100) / 100;
  if (tier === "sl") return Math.round(Math.max(2.5, 1.8 + km * 0.029) * 100) / 100;
  return Math.round(Math.max(3.0, 2.2 + km * 0.036) * 100) / 100;
}

const AVATAR_TONES = [
  "bg-sky-100 text-sky-800 dark:bg-sky-400/20 dark:text-sky-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200",
];

const INPUT_CLS =
  "rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-[#0F1D2B] placeholder:text-[#94A3B8] focus:border-[#0B6E99] focus:outline-none focus:ring-2 focus:ring-[#0B6E99]/15 dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-500";

const BP_VISUAL: Record<string, { icon: typeof Zap; iconCls: string; activeCls: string }> = {
  weekend: {
    icon: Zap,
    iconCls: "bg-sky-100 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300",
    activeCls: "border-sky-500 bg-sky-50/80 ring-2 ring-sky-500/20 dark:border-sky-400 dark:bg-sky-950/40",
  },
  iv: {
    icon: Briefcase,
    iconCls: "bg-indigo-100 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300",
    activeCls: "border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-950/40",
  },
  fest: {
    icon: Music,
    iconCls: "bg-amber-100 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300",
    activeCls: "border-amber-500 bg-amber-50/80 ring-2 ring-amber-500/20 dark:border-amber-400 dark:bg-amber-950/40",
  },
  classic: {
    icon: Compass,
    iconCls: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300",
    activeCls: "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/20 dark:border-emerald-400 dark:bg-emerald-950/40",
  },
};

const DIST_PRESETS = [120, 260, 480, 750, 1100] as const;

function getRailRecommendation(distanceKm: number, overnight: boolean): {
  tier: RailTierKey;
  title: string;
  reason: string;
} {
  if (overnight || distanceKm >= 450) {
    return {
      tier: "sl",
      title: "Recommend SL / 3AC Reserved",
      reason: `For ${distanceKm} km${overnight ? " overnight" : ""}, a reserved berth protects sleep, luggage safety, and next-day energy.`,
    };
  }
  if (distanceKm >= 200) {
    return {
      tier: "2s",
      title: "Recommend 2S (Second Sitting)",
      reason: `Between 200–449 km, a low-cost reserved 2S chair avoids standing queues while keeping student fares very low.`,
    };
  }
  return {
    tier: "ur",
    title: "UR / GS (UTS) works great",
    reason: `Under 200 km daytime travel is ideal for paperless UTS unreserved tickets — reach 35–45 min early for window seats.`,
  };
}

function computeSettlements(members: string[], expenses: GroupExpense[]) {
  // Include any payer referenced by an expense so sum(balances) strictly equals 0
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
    if (pay >= 1) {
      transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: Math.round(pay) });
    }
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.5) i++;
    if (creditors[j].amt < 0.5) j++;
  }
  return { total, perHead, transfers };
}

export function StudentHubPanel({
  currency,
  onOpenRoutes,
  onOpenSafety,
}: {
  currency: CurrencyCode;
  onOpenRoutes?: (from: string, to: string) => void;
  onOpenSafety?: () => void;
}) {
  const sym = CURRENCY_RATES[currency]?.symbol ?? "₹";
  const [subTab, setSubTab] = useState<HubTab>("plan");
  const [activeBpId, setActiveBpId] = useState<string>("weekend");

  // Calculator state
  const [groupSize, setGroupSize] = useState(6);
  const [nights, setNights] = useState(2);
  const [distanceKm, setDistanceKm] = useState(260);
  const [overnight, setOvernight] = useState(false);
  const [railTier, setRailTier] = useState<RailTierKey>("ur");
  const [stayPerNightUsd, setStayPerNightUsd] = useState(8);
  const [foodPerDayUsd, setFoodPerDayUsd] = useState(6);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  // Live Real-Data Route & Weather state (OSRM + Open-Meteo, zero API key)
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
    faresUsd: Partial<Record<RailTierKey, number>>;
  } | null>(null);
  const [forecast, setForecast] = useState<DailyForecast[]>([]);

  // Permission letter state
  const [letterType, setLetterType] = useState<"parent" | "hod">("parent");
  const [collegeName, setCollegeName] = useState("");
  const [studentName, setStudentName] = useState("");
  const [tripDest, setTripDest] = useState("Mount Abu");
  const [coordPhone, setCoordPhone] = useState("");

  // Group expense split tracker state
  const [members, setMembers] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(MEMBERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return ["You", "Aarav", "Priya"];
  });
  const [newMember, setNewMember] = useState("");
  const [expenses, setExpenses] = useState<GroupExpense[]>(() => {
    try {
      const raw = localStorage.getItem(SPLIT_KEY);
      if (raw) return JSON.parse(raw) as GroupExpense[];
    } catch {
      // ignore
    }
    return [{ id: "ge_seed", label: "UTS Train Tickets", paidBy: "You", amountLocal: 900 }];
  });
  const [expLabel, setExpLabel] = useState("");
  const [expAmt, setExpAmt] = useState("");
  const [expPayer, setExpPayer] = useState("You");

  // College journey log + semester filter
  const [journeys, setJourneys] = useState<JourneyEntry[]>(() => {
    try {
      const raw = localStorage.getItem(LOG_KEY);
      if (raw) return JSON.parse(raw) as JourneyEntry[];
    } catch {
      // ignore
    }
    return [
      {
        id: "sj_seed",
        semester: "Sem 4",
        title: "Mount Abu Post-Exam Escape",
        city: "Mount Abu",
        groupSize: 6,
        mode: "UR Train",
        spentPerStudentUsd: 28,
        note: "Booked UTS QR outside station, reached 40m early, got window seats!",
      },
    ];
  });
  const [semFilter, setSemFilter] = useState<string>("All");
  const [jSem, setJSem] = useState("Sem 5");
  const [jTitle, setJTitle] = useState("");
  const [jCity, setJCity] = useState("");
  const [jMode, setJMode] = useState<JourneyEntry["mode"]>("UR Train");
  const [jNote, setJNote] = useState("");

  // Custom checklist
  const [checks, setChecks] = useState<CheckItem[]>(() => {
    try {
      const raw = localStorage.getItem(CHECK_KEY);
      if (raw) return JSON.parse(raw) as CheckItem[];
    } catch {
      // ignore
    }
    return DEFAULT_CHECKLIST;
  });
  const [newCheck, setNewCheck] = useState("");

  // Cloud Sync + Revocable Batch Share Links
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudMsg, setCloudMsg] = useState<string | null>(null);
  const [shares, setShares] = useState<
    Array<{ token: string; title: string; destination: string; viewCount: number; expiresAt: string | null }>
  >([]);

  const buildCloudPayload = () => ({
    calc: { groupSize, nights, distanceKm, overnight, railTier, stayPerNightUsd, foodPerDayUsd },
    journeys,
    checks,
    members,
    expenses,
  });

  const refreshShares = async () => {
    try {
      const res = await fetch("/api/student/shares", { credentials: "include" });
      if (!res.ok) return;
      const data = (await res.json()) as { shares?: typeof shares };
      if (Array.isArray(data.shares)) setShares(data.shares);
    } catch {
      // offline
    }
  };

  useEffect(() => {
    void refreshShares();
  }, []);

  const pushToCloud = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    try {
      const res = await fetch("/api/sync/student", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentHub: buildCloudPayload() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      setCloudMsg(res.ok && data.ok ? "Synced to cloud across Web & Android." : data.error || "Sign in to sync to cloud.");
    } catch {
      setCloudMsg("Server offline — saved locally in browser.");
    } finally {
      setCloudBusy(false);
    }
  };

  const pullFromCloud = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    try {
      const res = await fetch("/api/sync/student", { credentials: "include" });
      const data = (await res.json()) as {
        error?: string;
        studentHub?: ReturnType<typeof buildCloudPayload> | null;
      };
      if (!res.ok) {
        setCloudMsg(data.error || "Sign in to pull cloud data.");
        return;
      }
      const hub = data.studentHub;
      if (!hub) {
        setCloudMsg("No cloud Student Hub backup found yet.");
        return;
      }
      setGroupSize(hub.calc.groupSize);
      setNights(hub.calc.nights);
      setDistanceKm(hub.calc.distanceKm);
      setOvernight(hub.calc.overnight);
      setRailTier(hub.calc.railTier);
      setStayPerNightUsd(hub.calc.stayPerNightUsd);
      setFoodPerDayUsd(hub.calc.foodPerDayUsd);
      setJourneys(hub.journeys as JourneyEntry[]);
      setChecks(hub.checks);
      setMembers(hub.members);
      setExpenses(hub.expenses);
      setCloudMsg("Pulled latest Student Hub from cloud.");
    } catch {
      setCloudMsg("Server offline — keeping local data.");
    } finally {
      setCloudBusy(false);
    }
  };

  const publishBatchShare = async () => {
    setCloudBusy(true);
    setCloudMsg(null);
    try {
      const dest = tripDest.trim() || journeys[0]?.city || "Campus Trip";
      const res = await fetch("/api/student/shares", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${dest} (${groupSize} students)`,
          destination: dest,
          currency,
          expiresInDays: 30,
          studentHub: buildCloudPayload(),
        }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setCloudMsg(data.error || "Sign in to publish a shareable batch link.");
        return;
      }
      const shareUrl = `${window.location.origin}/?batch=${encodeURIComponent(data.token)}`;
      void navigator.clipboard?.writeText(shareUrl);
      setCloudMsg("Live 30-day batch share link copied!");
      void refreshShares();
    } catch {
      setCloudMsg("Server offline — could not publish share link.");
    } finally {
      setCloudBusy(false);
    }
  };

  const revokeBatchShare = async (token: string) => {
    setCloudBusy(true);
    try {
      const res = await fetch(`/api/student/shares?token=${encodeURIComponent(token)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setShares((p) => p.filter((s) => s.token !== token));
        setCloudMsg("Batch share link revoked.");
      }
    } finally {
      setCloudBusy(false);
    }
  };

  useEffect(() => {
    try { localStorage.setItem(LOG_KEY, JSON.stringify(journeys)); } catch { /* ignore */ }
  }, [journeys]);
  useEffect(() => {
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(checks)); } catch { /* ignore */ }
  }, [checks]);
  useEffect(() => {
    try { localStorage.setItem(SPLIT_KEY, JSON.stringify(expenses)); } catch { /* ignore */ }
  }, [expenses]);
  useEffect(() => {
    try { localStorage.setItem(MEMBERS_KEY, JSON.stringify(members)); } catch { /* ignore */ }
  }, [members]);

  const flashCopy = (tag: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedTag(tag);
    window.setTimeout(() => setCopiedTag(null), 1700);
  };

  const applyBlueprint = (bp: (typeof BLUEPRINTS)[number]) => {
    setActiveBpId(bp.id);
    setGroupSize(bp.groupSize);
    setNights(bp.nights);
    setDistanceKm(bp.distanceKm);
    setOvernight(bp.overnight);
    setRailTier(bp.railTier);
    setStayPerNightUsd(bp.stayPerNightUsd);
    setFoodPerDayUsd(bp.foodPerDayUsd);
    setJMode(bp.mode);
  };

  const railRec = useMemo(
    () => getRailRecommendation(distanceKm, overnight),
    [distanceKm, overnight]
  );

  const fetchLiveCampusData = async (fromQ = originQuery, toQ = destQuery) => {
    const aTxt = fromQ.trim();
    const bTxt = toQ.trim();
    if (!aTxt || !bTxt) return;
    setLiveBusy(true);
    setLiveErr(null);
    try {
      const [fromHits, toHits] = await Promise.all([searchCities(aTxt), searchCities(bTxt)]);
      const a = fromHits[0];
      const b = toHits[0];
      if (!a || !b) {
        setLiveErr("Could not locate one of those cities — try a nearby major city.");
        setLiveBusy(false);
        return;
      }
      const [road, fc] = await Promise.all([
        fetchRoadRoute(a, b),
        fetch7DayForecast(b.lat, b.lng),
      ]);
      const cmp = compareTransitModes(
        { name: a.name, country: a.country, lat: a.lat, lng: a.lng },
        { name: b.name, country: b.country, lat: b.lat, lng: b.lng },
        new Date().toISOString().slice(0, 10),
        "cost",
        road
      );
      const urMode = cmp.modes.find((m) => m.id === "train_ur" && m.available);
      const trMode = cmp.modes.find((m) => m.id === "train" && m.available);
      const busMode = cmp.modes.find((m) => m.id === "bus" && m.available);
      const faresUsd: Partial<Record<RailTierKey, number>> = {
        ur: urMode ? Math.max(1, Math.round(urMode.avgCostUsd)) : undefined,
        "2s": trMode ? Math.max(2, Math.round(trMode.minCostUsd * 0.65)) : undefined,
        sl: trMode ? Math.max(4, Math.round(trMode.avgCostUsd)) : undefined,
        bus: busMode ? Math.max(4, Math.round(busMode.avgCostUsd)) : undefined,
      };
      setDistanceKm(cmp.roadKm);
      setLiveRoute({
        fromName: a.name,
        toName: b.name,
        roadKm: cmp.roadKm,
        driveHours: road?.driveHours ?? Math.max(1, cmp.roadKm / 55),
        isOsrm: Boolean(road),
        faresUsd,
      });
      setForecast(fc.slice(0, 3));
      setTripDest(b.name);
      setJCity(b.name);
    } catch {
      setLiveErr("Offline — showing distance-based estimate.");
    } finally {
      setLiveBusy(false);
    }
  };

  useEffect(() => {
    void fetchLiveCampusData("Ahmedabad", "Udaipur");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLiveDistanceActive = Boolean(liveRoute && liveRoute.roadKm === distanceKm);
  const oneWayFareUsd = estimateOneWayFareUsd(railTier, distanceKm);
  const railCostUsd = oneWayFareUsd * 2;
  const stayCostUsd = nights * stayPerNightUsd;
  const foodCostUsd = (nights + 1) * foodPerDayUsd;
  const perStudentExact = railCostUsd + stayCostUsd + foodCostUsd;
  const perStudentUsd = useMemo(
    () => Math.round(perStudentExact * 100) / 100,
    [perStudentExact]
  );
  const railPct = perStudentExact > 0 ? Math.round((railCostUsd / perStudentExact) * 100) : 0;
  const stayPct = perStudentExact > 0 ? Math.round((stayCostUsd / perStudentExact) * 100) : 0;
  const foodPct = Math.max(0, 100 - railPct - stayPct);
  const totalBatchUsd = Math.round(perStudentExact * groupSize * 100) / 100;

  const settlement = useMemo(
    () => computeSettlements(members, expenses),
    [members, expenses]
  );

  const doneCount = checks.filter((c) => c.done).length;
  const checkPct = checks.length > 0 ? Math.round((doneCount / checks.length) * 100) : 0;

  const semOptions = useMemo(() => {
    const unique = Array.from(new Set(journeys.map((j) => j.semester)));
    return ["All", ...unique];
  }, [journeys]);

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
    const totalUsd = journeys.reduce((s, j) => s + j.spentPerStudentUsd, 0);
    return { count: journeys.length, cities, avgUsd, totalUsd };
  }, [journeys]);

  const letterText = useMemo(() => {
    const dest = tripDest.trim() || "[Destination]";
    const college = collegeName.trim() || "[College Name]";
    const name = studentName.trim() || "[Your Name]";
    const phone = coordPhone.trim() || "[Coordinator Phone]";
    const mode = RAIL_EST_USD[railTier].label;
    if (letterType === "parent") {
      return [
        `Hi Mom & Dad,`,
        ``,
        `Sharing details for our college group trip to ${dest} (${nights} night${nights > 1 ? "s" : ""}, ${groupSize} students).`,
        `• Travel mode: ${mode} (~${distanceKm} km)`,
        `• Estimated budget per student: ${formatMoney(perStudentUsd, currency)}`,
        `• Group contact: ${phone}`,
        `• Safety: Valid college ID carried, live SOS GPS pin enabled in TripInside.`,
        ``,
        `Will keep sharing updates once we reach. — ${name}`,
      ].join("\n");
    }
    return [
      `To,`,
      `The Head of Department / Faculty Coordinator,`,
      `${college}`,
      ``,
      `Subject: Permission for Student Group Journey / Industrial Visit to ${dest}`,
      ``,
      `Respected Sir/Madam,`,
      `We, a batch of ${groupSize} students led by ${name}, kindly request permission for a ${nights + 1}-day / ${nights}-night educational/student trip to ${dest} (~${distanceKm} km).`,
      ``,
      `• Transport: ${mode}`,
      `• Estimated cost per student: ${formatMoney(perStudentUsd, currency)} (self-funded / split equally)`,
      `• Emergency / Student Coordinator: ${name} (${phone})`,
      ``,
      `All participants will carry valid college ID cards and follow institutional safety guidelines.`,
      ``,
      `Yours sincerely,`,
      `${name}`,
      `On behalf of ${groupSize} students`,
    ].join("\n");
  }, [
    letterType,
    tripDest,
    collegeName,
    studentName,
    coordPhone,
    railTier,
    nights,
    groupSize,
    distanceKm,
    perStudentUsd,
    currency,
  ]);

  const addMember = (e: FormEvent) => {
    e.preventDefault();
    const nm = newMember.trim().slice(0, 20);
    if (!nm || members.some((m) => m.toLowerCase() === nm.toLowerCase())) return;
    setMembers((prev) => [...prev, nm]);
    setNewMember("");
  };

  const addExpense = (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmt);
    if (!expLabel.trim() || !Number.isFinite(amt) || amt <= 0) return;
    setExpenses((prev) => [
      {
        id: `ge_${Date.now()}`,
        label: expLabel.trim(),
        paidBy: expPayer,
        amountLocal: Math.round(amt),
        currency,
      },
      ...prev,
    ]);
    setExpLabel("");
    setExpAmt("");
  };

  const addJourney = (e: FormEvent) => {
    e.preventDefault();
    if (!jTitle.trim() || !jCity.trim()) return;
    setJourneys((prev) => [
      {
        id: `sj_${Date.now()}`,
        semester: jSem.trim() || "Sem",
        title: jTitle.trim(),
        city: jCity.trim(),
        groupSize,
        mode: jMode,
        spentPerStudentUsd: perStudentUsd,
        note: jNote.trim() || "Logged with Campus Mode.",
      },
      ...prev,
    ]);
    setJTitle("");
    setJCity("");
    setJNote("");
  };

  const addCheck = (e: FormEvent) => {
    e.preventDefault();
    if (!newCheck.trim()) return;
    setChecks((prev) => [...prev, { id: `ck_${Date.now()}`, label: newCheck.trim(), done: false }]);
    setNewCheck("");
  };

  const settlementText = useMemo(() => {
    const lines = [
      `College Trip Split — Total: ${sym}${Math.round(settlement.total).toLocaleString()} (${sym}${Math.round(settlement.perHead).toLocaleString()}/student)`,
      ...(settlement.transfers.length > 0
        ? settlement.transfers.map((t) => `• ${t.from} → ${t.to}: ${sym}${t.amount.toLocaleString()}`)
        : ["• Everyone is settled!"]),
    ];
    return lines.join("\n");
  }, [settlement, sym]);

  return (
    <div className="space-y-5">
      {/* Editorial Hero Banner with Dot Grid & Capability Pills */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-br from-[#071525] via-[#0B334E] to-[#085476] p-5 text-white shadow-lg sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage: "radial-gradient(rgba(255,255,255,0.45) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/30 bg-amber-400/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              Student &amp; College Journey Hub
            </span>
            <h2 className="mt-2.5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Plan semester breaks, IVs &amp; hostel escapes smarter.
            </h2>
            <p className="mt-1.5 text-xs text-sky-100/90 sm:text-sm">
              1-tap blueprints, UR/2S/SL rail recommender, batch UPI settlement splitter, Parent/HOD permission letters &amp; live shareable links.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {["UR / 2S / SL Smart", "2–40 Batch Split", "UPI Settlement", "Parent & HOD Letters"].map((pill) => (
                <span key={pill} className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-sky-100 ring-1 ring-white/15">
                  {pill}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://www.utsonmobile.indianrail.gov.in/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2.5 text-xs font-bold text-[#061829] shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-amber-300"
            >
              <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
              UTS Unreserved
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href="https://enquiry.indianrail.gov.in/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/20"
            >
              <TrainFront className="h-3.5 w-3.5" aria-hidden="true" />
              NTES Live
            </a>
            <a
              href="https://www.irctc.co.in/nget/train-search"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/20"
            >
              IRCTC 2S/SL
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            {onOpenSafety ? (
              <button
                type="button"
                onClick={onOpenSafety}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-500/20 px-3.5 py-2.5 text-xs font-bold text-rose-100 backdrop-blur-xs hover:bg-rose-500/30"
              >
                Live SOS Radar
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Cloud Sync & Live Batch Share Strip */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs dark:border-white/10 dark:bg-[#0F1D2B]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#085476] dark:text-sky-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Cloud Sync &amp; Live Batch Share Links
            </p>
            <p className="mt-0.5 text-xs text-[#4B6075] dark:text-slate-300">
              {cloudMsg || "Sync your Student Hub across Web & Android or publish a revocable 30-day batch split link."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => void pushToCloud()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#085476] transition-colors hover:bg-[#F0F9FF] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-sky-300"
            >
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              Push
            </button>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => void pullFromCloud()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#085476] transition-colors hover:bg-[#F0F9FF] disabled:opacity-50 dark:border-white/15 dark:bg-white/5 dark:text-sky-300"
            >
              <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
              Pull
            </button>
            <button
              type="button"
              disabled={cloudBusy}
              onClick={() => void publishBatchShare()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Publish Batch Link
            </button>
          </div>
        </div>
        {shares.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {shares.slice(0, 4).map((sh) => (
              <div
                key={sh.token}
                className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200"
              >
                <a href={`/?batch=${encodeURIComponent(sh.token)}`} className="hover:underline">
                  {sh.title}
                </a>
                <span className="font-mono text-emerald-700 dark:text-emerald-300">· {sh.viewCount} views</span>
                <button
                  type="button"
                  onClick={() => void revokeBatchShare(sh.token)}
                  className="cursor-pointer font-bold text-red-600 hover:underline dark:text-red-300"
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Segmented Sub-Navigation Bar */}
      <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F9] p-1.5 dark:border-white/10 dark:bg-white/5">
        {[
          { id: "plan" as const, label: "Plan & Group Split", icon: Users },
          { id: "rail" as const, label: "Train Tools (PNR · Rake · Alarm)", icon: TrainFront },
          { id: "letters" as const, label: "Letters, UR & Discounts", icon: FileText },
          { id: "journey" as const, label: `Journey & Check (${journeys.length})`, icon: GraduationCap },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
                active
                  ? "bg-white text-[#0B6E99] shadow-xs dark:bg-[#0B6E99] dark:text-white"
                  : "text-[#4B6075] hover:text-[#0F1D2B] dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {subTab === "plan" ? (
        <>
          {/* Interactive 1-tap Blueprints */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {BLUEPRINTS.map((bp) => {
              const active = activeBpId === bp.id;
              const vis = BP_VISUAL[bp.id] ?? BP_VISUAL.weekend;
              const Icon = vis.icon;
              return (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => applyBlueprint(bp)}
                  className={`cursor-pointer rounded-2xl border p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 ${
                    active
                      ? vis.activeCls
                      : "border-[#E2E8F0] bg-white hover:border-[#94A3B8] dark:border-white/10 dark:bg-[#0F1D2B]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${vis.iconCls}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-[#B45309] dark:text-amber-300">
                      ~{formatMoney(
                        estimateOneWayFareUsd(bp.railTier, bp.distanceKm) * 2 +
                          bp.nights * bp.stayPerNightUsd +
                          (bp.nights + 1) * bp.foodPerDayUsd,
                        currency
                      )}
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-display text-sm font-bold text-[#0F1D2B] dark:text-white">{bp.title}</h3>
                  <p className="mt-0.5 text-[11px] font-semibold text-[#0B6E99] dark:text-sky-300">{bp.tag}</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#4B6075] dark:text-slate-300">{bp.desc}</p>
                  <p className="mt-2 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    {active ? "✓ Loaded into calculator" : `Tap to load · ${bp.mode}`}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Batch Budget Calculator + UR/2S/SL Recommender */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                  <Users className="h-4 w-4 text-[#0B6E99] dark:text-sky-400" aria-hidden="true" />
                  Batch Split Calculator (2–40 Students)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    flashCopy(
                      "plan",
                      [
                        `College Trip Plan — ${groupSize} students · ${nights} nights (${RAIL_EST_USD[railTier].label})`,
                        `Distance: ~${distanceKm} km${overnight ? " (overnight)" : ""}`,
                        `Per student: ${formatMoney(perStudentUsd, currency)} | Total batch: ${formatMoney(totalBatchUsd, currency)}`,
                        `Book UR train tickets officially via UTS on Mobile: https://www.utsonmobile.indianrail.gov.in/`,
                      ].join("\n")
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1 text-xs font-semibold text-[#085476] transition-colors hover:bg-[#F0F9FF] dark:border-white/15 dark:text-sky-300 dark:hover:bg-white/5"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copiedTag === "plan" ? "Copied!" : "Copy for Group"}
                </button>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#4B6075] dark:text-slate-300">
                  Students: <strong className="tabular-nums text-[#0F1D2B] dark:text-white">{groupSize}</strong>
                  <input type="range" min={2} max={40} value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value))} className="mt-1 w-full accent-[#0B6E99]" />
                </label>
                <label className="text-xs font-semibold text-[#4B6075] dark:text-slate-300">
                  Nights: <strong className="tabular-nums text-[#0F1D2B] dark:text-white">{nights}</strong>
                  <input type="range" min={1} max={8} value={nights} onChange={(e) => setNights(Number(e.target.value))} className="mt-1 w-full accent-[#0B6E99]" />
                </label>
                <label className="text-xs font-semibold text-[#4B6075] dark:text-slate-300">
                  Hostel / Stay per night (USD · ≈{formatMoney(stayPerNightUsd, currency)})
                  <input type="number" min={2} max={80} value={stayPerNightUsd} onChange={(e) => setStayPerNightUsd(Math.max(0, Number(e.target.value) || 0))} className={`mt-1 h-9 w-full text-sm ${INPUT_CLS}`} />
                </label>
                <label className="text-xs font-semibold text-[#4B6075] dark:text-slate-300">
                  Food &amp; local per day (USD · ≈{formatMoney(foodPerDayUsd, currency)})
                  <input type="number" min={2} max={50} value={foodPerDayUsd} onChange={(e) => setFoodPerDayUsd(Math.max(0, Number(e.target.value) || 0))} className={`mt-1 h-9 w-full text-sm ${INPUT_CLS}`} />
                </label>
              </div>

              {/* Real-Data Route & Weather Lookup (OSRM + Open-Meteo) */}
              <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 dark:border-sky-400/25 dark:bg-sky-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#0369A1] dark:text-sky-300">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Real Route &amp; Weather (OSRM + Open-Meteo)
                  </span>
                  {liveRoute ? (
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      isLiveDistanceActive && liveRoute.isOsrm
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                    }`}>
                      {isLiveDistanceActive && liveRoute.isOsrm
                        ? `OSRM Live · ${distanceKm} km`
                        : `Custom Preset · ${distanceKm} km`}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 grid gap-1.5 sm:grid-cols-12">
                  <input value={originQuery} onChange={(e) => setOriginQuery(e.target.value)} placeholder="From city" className={`h-8 text-xs sm:col-span-4 ${INPUT_CLS}`} />
                  <input value={destQuery} onChange={(e) => setDestQuery(e.target.value)} placeholder="To city" className={`h-8 text-xs sm:col-span-4 ${INPUT_CLS}`} />
                  <button
                    type="button"
                    disabled={liveBusy}
                    onClick={() => void fetchLiveCampusData()}
                    className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0B6E99] text-xs font-bold text-white hover:bg-[#085476] disabled:opacity-50 sm:col-span-4"
                  >
                    <Search className="h-3 w-3" aria-hidden="true" />
                    {liveBusy ? "Fetching…" : "Fetch Live Data"}
                  </button>
                </div>
                {liveErr ? <p className="mt-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">{liveErr}</p> : null}
                {liveRoute ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#334155] dark:text-slate-200">
                    <span>
                      <strong>{liveRoute.fromName} → {liveRoute.toName}</strong> · ~{liveRoute.driveHours.toFixed(1)}h road · Rail times vary (check NTES)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(liveRoute.fromName)}&destination=${encodeURIComponent(liveRoute.toName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-[#0B6E99] hover:underline dark:text-sky-300"
                      >
                        Maps ↗
                      </a>
                      <a
                        href={`https://www.google.com/maps/search/hostel+in+${encodeURIComponent(liveRoute.toName)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold text-emerald-700 hover:underline dark:text-emerald-300"
                      >
                        Hostels ↗
                      </a>
                      {onOpenRoutes ? (
                        <button
                          type="button"
                          onClick={() => onOpenRoutes(liveRoute.fromName, liveRoute.toName)}
                          className="cursor-pointer font-bold text-[#085476] hover:underline dark:text-amber-300"
                        >
                          Compare all modes →
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("ti:ask-ai", {
                              detail: {
                                prompt: `Budget college group plan for ${groupSize} students from ${liveRoute.fromName} to ${liveRoute.toName} (${nights} nights, ${RAIL_EST_USD[railTier].short}). Include best stays, UR/2S tips & food spots.`,
                              },
                            })
                          )
                        }
                        className="cursor-pointer font-bold text-violet-700 hover:underline dark:text-violet-300"
                      >
                        Ask AI ↗
                      </button>
                    </div>
                  </div>
                ) : null}
                {forecast.length > 0 ? (
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    {forecast.map((d) => (
                      <div key={d.date} className="rounded-lg bg-white/85 px-2 py-1.5 text-[10px] dark:bg-black/25">
                        <p className="font-mono font-bold text-[#0F1D2B] dark:text-white">{d.date.slice(5)}</p>
                        <p className="font-semibold text-[#0369A1] dark:text-sky-300">{d.minC}°–{d.maxC}°C</p>
                        <p className="inline-flex items-center gap-0.5 text-[#4B6075] dark:text-slate-300">
                          <CloudRain className="h-2.5 w-2.5" aria-hidden="true" />
                          {d.rainProb}% rain
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Smart Distance + Overnight Rail Recommender */}
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 dark:border-amber-400/25 dark:bg-amber-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-[#92400E] dark:text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Smart UR vs 2S vs SL Recommender
                  </span>
                  <button
                    type="button"
                    onClick={() => setOvernight((v) => !v)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                      overnight
                        ? "border-[#92400E] bg-[#92400E] text-white dark:border-amber-400 dark:bg-amber-400 dark:text-[#061829]"
                        : "border-amber-300 bg-white text-[#92400E] dark:border-amber-400/35 dark:bg-transparent dark:text-amber-200"
                    }`}
                  >
                    {overnight ? "Overnight: ON" : "Overnight: OFF"}
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DIST_PRESETS.map((km) => (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setDistanceKm(km)}
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                        distanceKm === km
                          ? "border-[#B45309] bg-[#B45309] text-white dark:border-amber-400 dark:bg-amber-400 dark:text-[#061829]"
                          : "border-amber-200 bg-white text-[#78350F] dark:border-amber-400/25 dark:bg-white/5 dark:text-amber-100"
                      }`}
                    >
                      {km} km
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78350F] dark:text-amber-100/90">
                  <p>
                    <strong>{railRec.title}:</strong> {railRec.reason}
                  </p>
                  {railTier !== railRec.tier ? (
                    <button
                      type="button"
                      onClick={() => setRailTier(railRec.tier)}
                      className="cursor-pointer font-bold underline"
                    >
                      Use {RAIL_EST_USD[railRec.tier].short}
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {(Object.keys(RAIL_EST_USD) as RailTierKey[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRailTier(k)}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                      railTier === k
                        ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                        : "border-[#CBD5E1] bg-[#F8FAFC] text-[#4B6075] hover:border-[#0B6E99] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                    }`}
                  >
                    {RAIL_EST_USD[k].label}
                  </button>
                ))}
              </div>

              {/* Signature Campus Rail Pass Ticket Stub */}
              <div className="relative mt-4 overflow-hidden rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-[#F0F9FF] via-white to-[#ECFDF5] p-4 dark:border-sky-400/25 dark:from-[#0C2538] dark:via-[#0F1D2B] dark:to-[#0C241D]">
                <span aria-hidden="true" className="pointer-events-none absolute -left-2.5 top-[56px] h-5 w-5 rounded-full bg-white ring-1 ring-[#BAE6FD] dark:bg-[#0F1D2B] dark:ring-sky-400/25" />
                <span aria-hidden="true" className="pointer-events-none absolute -right-2.5 top-[56px] h-5 w-5 rounded-full bg-white ring-1 ring-[#BAE6FD] dark:bg-[#0F1D2B] dark:ring-sky-400/25" />
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[#0369A1] dark:text-sky-300">
                  <span className="font-mono">CAMPUS PASS · {RAIL_EST_USD[railTier].short}</span>
                  <span className="font-mono tabular-nums">{groupSize} PAX · {nights}N/{nights + 1}D</span>
                </div>
                <div className="my-2.5 border-t border-dashed border-[#7DD3FC] dark:border-sky-400/30" />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#0369A1] dark:text-sky-300">Per Student</p>
                    <p className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#0F1D2B] dark:text-white">
                      {formatMoney(perStudentUsd, currency)}
                    </p>
                  </div>
                  <div className="border-l border-dashed border-[#BAE6FD] pl-3 dark:border-white/15">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-300">
                      Total Batch ({groupSize})
                    </p>
                    <p className="font-mono text-3xl font-bold tracking-tight tabular-nums text-[#047857] dark:text-emerald-300">
                      {formatMoney(totalBatchUsd, currency)}
                    </p>
                  </div>
                </div>
                {/* Proportional Cost Breakdown Bar */}
                <div className="mt-3">
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-white/85 ring-1 ring-black/5 dark:bg-black/30 dark:ring-white/10">
                    <div className="bg-[#0B6E99] transition-all duration-300" style={{ width: `${railPct}%` }} title={`Rail ${railPct}%`} />
                    <div className="bg-emerald-500 transition-all duration-300" style={{ width: `${stayPct}%` }} title={`Hostel ${stayPct}%`} />
                    <div className="bg-amber-500 transition-all duration-300" style={{ width: `${foodPct}%` }} title={`Food ${foodPct}%`} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold tabular-nums text-[#334155] dark:text-slate-200">
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#0B6E99]" />Rail {railPct}% ({formatMoney(railCostUsd, currency)})</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />Stay {stayPct}% ({formatMoney(stayCostUsd, currency)})</span>
                    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" />Food {foodPct}% ({formatMoney(foodCostUsd, currency)})</span>
                  </div>
                  <p className="mt-2 text-[10px] text-[#64748B] dark:text-slate-400">
                    Distance-slab estimate ({distanceKm} km, exact batch sum before rounding). Verify final fares on UTS / IRCTC.
                  </p>
                </div>
              </div>
            </div>

            {/* Live Group Expense & UPI Settlement Tracker */}
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                  <IndianRupee className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Group UPI Split &amp; Settle
                </h3>
                <button
                  type="button"
                  onClick={() => flashCopy("settle", settlementText)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 dark:border-white/15 dark:text-emerald-300 dark:hover:bg-white/5"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  {copiedTag === "settle" ? "Copied!" : "Copy"}
                </button>
              </div>

              {/* Members with Initials Avatars */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {members.map((m, idx) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] py-0.5 pl-0.5 pr-2.5 text-[11px] font-semibold text-[#0F1D2B] dark:border-white/15 dark:bg-white/5 dark:text-white"
                  >
                    <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${AVATAR_TONES[idx % AVATAR_TONES.length]}`}>
                      {m.charAt(0).toUpperCase()}
                    </span>
                    {m}
                    {members.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMembers((p) => p.filter((x) => x !== m));
                          if (expPayer === m) setExpPayer(members.find((x) => x !== m) || "You");
                        }}
                        className="cursor-pointer text-[#94A3B8] hover:text-red-500"
                        aria-label={`Remove ${m}`}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>
              <form onSubmit={addMember} className="mt-2 flex gap-1.5">
                <input
                  value={newMember}
                  onChange={(e) => setNewMember(e.target.value)}
                  placeholder="Add friend name"
                  className={`h-8 flex-1 text-xs ${INPUT_CLS}`}
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg border border-[#0B6E99] px-2.5 text-xs font-bold text-[#0B6E99] transition-colors hover:bg-[#F0F9FF] dark:border-sky-400/50 dark:text-sky-300 dark:hover:bg-white/5"
                >
                  + Add
                </button>
              </form>

              {/* Add Expense */}
              <form onSubmit={addExpense} className="mt-3 grid grid-cols-12 gap-1.5">
                <input
                  value={expLabel}
                  onChange={(e) => setExpLabel(e.target.value)}
                  placeholder="Expense (e.g. Hostel)"
                  className={`col-span-5 h-9 px-2 text-xs ${INPUT_CLS}`}
                />
                <input
                  type="number"
                  value={expAmt}
                  onChange={(e) => setExpAmt(e.target.value)}
                  placeholder={`${sym} amt`}
                  className={`col-span-3 h-9 px-2 text-xs ${INPUT_CLS}`}
                />
                <select
                  value={expPayer}
                  onChange={(e) => setExpPayer(e.target.value)}
                  className={`col-span-4 h-9 px-1.5 text-xs ${INPUT_CLS}`}
                >
                  {members.map((m) => (
                    <option key={m} value={m}>{m} paid</option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="col-span-12 inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg bg-emerald-600 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Expense
                </button>
              </form>

              {/* Settlement Output */}
              <div className="mt-3 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200 dark:bg-emerald-400/10 dark:ring-emerald-400/25">
                <p className="text-[11px] font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                  Total: {sym}{Math.round(settlement.total).toLocaleString()} · {sym}{Math.round(settlement.perHead).toLocaleString()}/student
                </p>
                <div className="mt-2 space-y-1.5 text-xs">
                  {settlement.transfers.length === 0 ? (
                    <p className="font-semibold text-emerald-700 dark:text-emerald-200">✓ Everyone is all squared up!</p>
                  ) : (
                    settlement.transfers.map((t, i) => (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-white/85 px-2.5 py-1.5 dark:bg-black/20">
                        <span className="font-semibold text-[#0F1D2B] dark:text-white">
                          {t.from} <span className="text-emerald-600 dark:text-emerald-400">→</span> {t.to}
                        </span>
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                          {sym}{t.amount.toLocaleString()}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto">
                {expenses.map((ex) => (
                  <div key={ex.id} className="flex items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-xs dark:bg-white/5">
                    <span className="truncate font-medium text-[#0F1D2B] dark:text-slate-100">
                      {ex.label} <span className="text-[#64748B] dark:text-slate-400">({ex.paidBy})</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold tabular-nums text-[#0F1D2B] dark:text-white">
                        {CURRENCY_RATES[ex.currency ?? currency]?.symbol ?? sym}{ex.amountLocal.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpenses((p) => p.filter((x) => x.id !== ex.id))}
                        className="cursor-pointer text-[#94A3B8] hover:text-red-500"
                        aria-label={`Remove ${ex.label}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}

      {subTab === "letters" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Permission Letter Generator */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                <FileText className="h-4 w-4 text-[#0B6E99] dark:text-sky-400" aria-hidden="true" />
                Parent &amp; Faculty / HOD Letter Generator
              </h3>
              <div className="flex gap-1.5">
                {(["parent", "hod"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setLetterType(k)}
                    className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                      letterType === k
                        ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                        : "border-[#CBD5E1] bg-[#F8FAFC] text-[#4B6075] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                    }`}
                  >
                    {k === "parent" ? "Parent Note" : "HOD / IV Letter"}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Your Name / Batch Lead" className={`h-9 text-xs ${INPUT_CLS}`} />
              <input value={tripDest} onChange={(e) => setTripDest(e.target.value)} placeholder="Destination (e.g. Udaipur)" className={`h-9 text-xs ${INPUT_CLS}`} />
              <input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} placeholder="College / University Name" className={`h-9 text-xs ${INPUT_CLS}`} />
              <input value={coordPhone} onChange={(e) => setCoordPhone(e.target.value)} placeholder="Coordinator Phone" className={`h-9 text-xs ${INPUT_CLS}`} />
            </div>

            <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 font-sans text-xs leading-relaxed text-[#0F1D2B] dark:border-white/10 dark:bg-white/5 dark:text-slate-100">
              {letterText}
            </pre>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => flashCopy("letter", letterText)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B6E99] px-4 py-2 text-xs font-bold text-white hover:bg-[#085476]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copiedTag === "letter" ? "Letter Copied!" : "Copy Text"}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(letterText)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Share on WhatsApp
              </a>
            </div>
          </div>

          {/* Unreserved Guide + Student Discounts */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-400/25 dark:bg-amber-950/30">
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-[#92400E] dark:text-amber-300">
                <Ticket className="h-4 w-4 text-[#B45309] dark:text-amber-300" aria-hidden="true" />
                Unreserved (UR / GS / UTS) Playbook
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#78350F] dark:text-amber-100/90">
                <li>• Book paperless QR tickets via <strong>UTS on Mobile</strong> outside the station geofence (no print needed).</li>
                <li>• Arrive <strong>35–45 min early</strong> near the front/rear <strong>GS / UR coach indicator</strong>.</li>
                <li>• Avoid overpacking — one compact backpack + cable lock beats wheeled suitcases in UR coaches.</li>
                <li>• For 200+ km trips, compare <strong>2S (Second Sitting)</strong> or <strong>SL</strong> on IRCTC for guaranteed seats.</li>
              </ul>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B]">
              <h3 className="font-display text-base font-bold text-[#0F1D2B] dark:text-white">
                Student ID &amp; Concession Tips
              </h3>
              <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-[#4B6075] dark:text-slate-300">
                <li>• <strong>College ID at Monuments:</strong> Many Indian &amp; global museums/forts offer reduced student entry — always carry original ID.</li>
                <li>• <strong>Rail Concessions:</strong> Verify current student/educational tour concession rules directly at the station counter or official IRCTC portal.</li>
                <li>• <strong>Student Flight Baggage:</strong> Check official airline student fare pages for extra baggage or flexible date-change promos.</li>
                <li>• <strong>Hostels &amp; Dorms:</strong> Booking 4–8 bed dorms together often saves 40–60% vs split hotel rooms.</li>
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      {subTab === "rail" ? (
        <RailCompanionTab
          onUseStationDest={(city) => {
            setDestQuery(city);
            setSubTab("plan");
            void fetchLiveCampusData(originQuery, city);
          }}
          onOpenRoutes={onOpenRoutes}
        />
      ) : null}

      {subTab === "journey" ? (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-7">
            <h3 className="font-display text-base font-bold text-[#0F1D2B] dark:text-white">
              College Journey Memory Log
            </h3>

            {/* Journey Stats Strip */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#F0F9FF] p-3 text-center ring-1 ring-[#BAE6FD]/60 dark:bg-sky-400/10 dark:ring-sky-400/20">
                <p className="font-mono text-xl font-bold tabular-nums text-[#0B6E99] dark:text-sky-300">{journeyStats.count}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4B6075] dark:text-slate-400">Trips Logged</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 text-center ring-1 ring-emerald-200/70 dark:bg-emerald-400/10 dark:ring-emerald-400/20">
                <p className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{journeyStats.cities}</p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4B6075] dark:text-slate-400">Cities Hit</p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 text-center ring-1 ring-amber-200/70 dark:bg-amber-400/10 dark:ring-amber-400/20">
                <p className="font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-300">
                  {formatMoney(journeyStats.avgUsd, currency)}
                </p>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#4B6075] dark:text-slate-400">Avg / Student</p>
              </div>
            </div>

            <form onSubmit={addJourney} className="mt-3 grid gap-2 sm:grid-cols-12">
              <input value={jSem} onChange={(e) => setJSem(e.target.value)} placeholder="Sem 5" className={`h-9 text-xs sm:col-span-2 ${INPUT_CLS}`} />
              <input value={jTitle} onChange={(e) => setJTitle(e.target.value)} placeholder="Trip title (e.g. Diu Weekend)" className={`h-9 text-xs sm:col-span-4 ${INPUT_CLS}`} />
              <input value={jCity} onChange={(e) => setJCity(e.target.value)} placeholder="City" className={`h-9 text-xs sm:col-span-3 ${INPUT_CLS}`} />
              <select value={jMode} onChange={(e) => setJMode(e.target.value as JourneyEntry["mode"])} className={`h-9 px-2 text-xs sm:col-span-3 ${INPUT_CLS}`}>
                <option>UR Train</option>
                <option>2S Train</option>
                <option>SL/3AC Train</option>
                <option>Bus</option>
                <option>Road</option>
                <option>Flight</option>
              </select>
              <input value={jNote} onChange={(e) => setJNote(e.target.value)} placeholder="Memory or tip for juniors (optional)" className={`h-9 text-xs sm:col-span-9 ${INPUT_CLS}`} />
              <button type="submit" className="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0B6E99] text-xs font-bold text-white transition-colors hover:bg-[#085476] sm:col-span-3">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Log Trip
              </button>
            </form>

            {/* Semester Filter */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {semOptions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSemFilter(s)}
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                    semFilter === s
                      ? "border-[#0B6E99] bg-[#0B6E99] text-white"
                      : "border-[#CBD5E1] bg-[#F8FAFC] text-[#4B6075] dark:border-white/15 dark:bg-white/5 dark:text-slate-300"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            {/* Vertical Semester Timeline Rail */}
            <div className="relative mt-4 space-y-3 pl-5">
              <span aria-hidden="true" className="absolute bottom-2 left-[7px] top-2 w-0.5 rounded-full bg-gradient-to-b from-[#0B6E99] via-emerald-400 to-amber-400/50" />
              {visibleJourneys.length === 0 ? (
                <p className="rounded-xl bg-[#F8FAFC] p-4 text-center text-xs text-[#64748B] dark:bg-white/5 dark:text-slate-400">
                  No trips logged for {semFilter} yet. Log your first memory above!
                </p>
              ) : (
                visibleJourneys.map((j) => (
                  <div key={j.id} className="relative flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition-colors hover:border-[#0B6E99]/40 dark:border-white/10 dark:bg-white/5">
                    <span aria-hidden="true" className="absolute -left-[18px] top-5 h-3 w-3 rounded-full border-2 border-white bg-[#0B6E99] shadow-xs dark:border-[#0F1D2B] dark:bg-sky-400" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full bg-[#0B6E99]/10 px-2 py-0.5 font-mono font-bold text-[#085476] dark:bg-sky-400/15 dark:text-sky-300">
                          {j.semester}
                        </span>
                        <span className="font-semibold text-[#4B6075] dark:text-slate-300">
                          {j.city} · {j.mode} · {j.groupSize} students
                        </span>
                        <span className="font-mono font-bold tabular-nums text-[#047857] dark:text-emerald-300">
                          {formatMoney(j.spentPerStudentUsd, currency)}/ea
                        </span>
                      </div>
                      <p className="mt-1 font-display text-sm font-bold text-[#0F1D2B] dark:text-white">{j.title}</p>
                      <p className="text-xs text-[#4B6075] dark:text-slate-300">{j.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setJourneys((p) => p.filter((x) => x.id !== j.id))}
                      aria-label="Remove journey"
                      className="cursor-pointer rounded-lg p-1 text-[#94A3B8] hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Customizable Student Checklist + Progress Bar */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-white/10 dark:bg-[#0F1D2B] lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#0F1D2B] dark:text-white">Student Trip Checklist</h3>
              <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{doneCount}/{checks.length} ({checkPct}%)</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-[#0B6E99] to-emerald-500 transition-all duration-300" style={{ width: `${checkPct}%` }} />
            </div>

            <form onSubmit={addCheck} className="mt-3 flex gap-1.5">
              <input
                value={newCheck}
                onChange={(e) => setNewCheck(e.target.value)}
                placeholder="Add item (e.g. Lab record, hoodie)…"
                className={`h-9 flex-1 text-xs ${INPUT_CLS}`}
              />
              <button type="submit" className="cursor-pointer rounded-lg bg-[#0B6E99] px-3 text-xs font-bold text-white hover:bg-[#085476]">
                Add
              </button>
            </form>

            <div className="mt-3 space-y-2">
              {checks.map((c) => (
                <div key={c.id} className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs transition-colors hover:border-[#0B6E99]/40 dark:border-white/10 dark:bg-white/5">
                  <button
                    type="button"
                    onClick={() =>
                      setChecks((prev) => prev.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))
                    }
                    className="flex flex-1 cursor-pointer items-start gap-2.5 text-left"
                  >
                    {c.done ? (
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
                    )}
                    <span className={c.done ? "text-[#64748B] line-through dark:text-slate-500" : "font-medium text-[#0F1D2B] dark:text-slate-100"}>
                      {c.label}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChecks((p) => p.filter((x) => x.id !== c.id))}
                    className="cursor-pointer text-[#94A3B8] hover:text-red-500"
                    aria-label={`Delete ${c.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
