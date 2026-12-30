// Shared validation & authoritative server-side calculations for Student & College Hub

export type RailTierKey = "ur" | "2s" | "sl" | "bus";

export interface StudentJourneyEntry {
  id: string;
  semester: string;
  title: string;
  city: string;
  groupSize: number;
  mode: string;
  spentPerStudentUsd: number;
  note: string;
}

export interface StudentCheckItem {
  id: string;
  label: string;
  done: boolean;
}

export interface StudentExpense {
  id: string;
  label: string;
  paidBy: string;
  amountLocal: number;
}

export interface StudentCalcConfig {
  groupSize: number;
  nights: number;
  distanceKm: number;
  overnight: boolean;
  railTier: RailTierKey;
  stayPerNightUsd: number;
  foodPerDayUsd: number;
}

export interface StudentHubPayload {
  calc: StudentCalcConfig;
  journeys: StudentJourneyEntry[];
  checks: StudentCheckItem[];
  members: string[];
  expenses: StudentExpense[];
}

const RAIL_LABELS: Record<RailTierKey, string> = {
  ur: "UR / GS Train (UTS)",
  "2s": "2S Reserved Seat",
  sl: "Reserved SL / 3AC",
  bus: "AC Sleeper Bus",
};

/**
 * Honest distance-based one-way USD estimate (aligned across Web, Android, and Server).
 * Based on approximate Indian intercity slabs; always verify final fares on UTS / IRCTC.
 */
export function estimateOneWayFareUsd(tier: RailTierKey, distanceKm: number): number {
  const km = Math.max(15, Math.min(5000, distanceKm));
  if (tier === "ur") {
    return Math.round(Math.max(0.6, 0.35 + km * 0.0085) * 100) / 100;
  }
  if (tier === "2s") {
    return Math.round(Math.max(1.2, 0.75 + km * 0.0135) * 100) / 100;
  }
  if (tier === "sl") {
    return Math.round(Math.max(2.5, 1.8 + km * 0.029) * 100) / 100;
  }
  // AC sleeper bus
  return Math.round(Math.max(3.0, 2.2 + km * 0.036) * 100) / 100;
}

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  // Strip ASCII control characters to prevent log/display injection
  return val.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function cleanTier(val: unknown): RailTierKey {
  if (val === "ur" || val === "2s" || val === "sl" || val === "bus") return val;
  return "ur";
}

export function sanitizeStudentHubPayload(raw: unknown): StudentHubPayload {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const c = obj.calc && typeof obj.calc === "object" ? (obj.calc as Record<string, unknown>) : {};

  const calc: StudentCalcConfig = {
    groupSize: Math.round(clampNum(c.groupSize, 2, 40, 6)),
    nights: Math.round(clampNum(c.nights, 1, 14, 2)),
    distanceKm: Math.round(clampNum(c.distanceKm, 10, 5000, 260)),
    overnight: Boolean(c.overnight),
    railTier: cleanTier(c.railTier),
    stayPerNightUsd: clampNum(c.stayPerNightUsd, 0, 200, 8),
    foodPerDayUsd: clampNum(c.foodPerDayUsd, 0, 150, 6),
  };

  const journeysRaw = Array.isArray(obj.journeys) ? obj.journeys : [];
  const journeys: StudentJourneyEntry[] = journeysRaw.slice(0, 60).map((item, idx) => {
    const j = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      id: cleanStr(j.id, 40) || `sj_${idx}`,
      semester: cleanStr(j.semester, 20) || "Sem",
      title: cleanStr(j.title, 80) || "College Trip",
      city: cleanStr(j.city, 50) || "City",
      groupSize: Math.round(clampNum(j.groupSize, 1, 100, 4)),
      mode: cleanStr(j.mode, 24) || "UR Train",
      spentPerStudentUsd: Math.round(clampNum(j.spentPerStudentUsd, 0, 10000, 25)),
      note: cleanStr(j.note, 200),
    };
  });

  const checksRaw = Array.isArray(obj.checks) ? obj.checks : [];
  const checks: StudentCheckItem[] = checksRaw.slice(0, 50).map((item, idx) => {
    const ck = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      id: cleanStr(ck.id, 40) || `ck_${idx}`,
      label: cleanStr(ck.label, 120) || "Item",
      done: Boolean(ck.done),
    };
  });

  const membersRaw = Array.isArray(obj.members) ? obj.members : [];
  const members = Array.from(
    new Set(
      membersRaw
        .map((m) => cleanStr(m, 24))
        .filter(Boolean)
        .slice(0, 40)
    )
  );
  if (members.length === 0) members.push("You");

  const expRaw = Array.isArray(obj.expenses) ? obj.expenses : [];
  const expenses: StudentExpense[] = expRaw.slice(0, 100).map((item, idx) => {
    const e = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const paidBy = cleanStr(e.paidBy, 24);
    return {
      id: cleanStr(e.id, 40) || `ge_${idx}`,
      label: cleanStr(e.label, 60) || "Expense",
      paidBy: members.includes(paidBy) ? paidBy : members[0],
      amountLocal: Math.round(clampNum(e.amountLocal, 0, 1_000_000, 0)),
    };
  });

  return { calc, journeys, checks, members, expenses };
}

export function computeStudentEstimate(calc: StudentCalcConfig) {
  const oneWayUsd = estimateOneWayFareUsd(calc.railTier, calc.distanceKm);
  const perStudentExact =
    oneWayUsd * 2 + calc.nights * calc.stayPerNightUsd + (calc.nights + 1) * calc.foodPerDayUsd;
  const totalBatchExact = perStudentExact * calc.groupSize;

  let recommendedTier: RailTierKey = "ur";
  let recommendationReason = "Under 200 km daytime travel suits paperless UTS unreserved tickets.";
  if (calc.overnight || calc.distanceKm >= 450) {
    recommendedTier = "sl";
    recommendationReason = "Long or overnight journeys favor SL/3AC reserved berths for sleep and bag safety.";
  } else if (calc.distanceKm >= 200) {
    recommendedTier = "2s";
    recommendationReason = "Between 200–449 km, a reserved 2S seat prevents standing queues at low student cost.";
  }

  return {
    railLabel: RAIL_LABELS[calc.railTier],
    oneWayUsd,
    perStudentUsd: Math.round(perStudentExact * 100) / 100,
    totalBatchUsd: Math.round(totalBatchExact * 100) / 100,
    recommendedTier,
    recommendationReason,
  };
}

export function computeServerSettlements(members: string[], expenses: StudentExpense[]) {
  // Always include every expense payer so sum(balances) === 0 (never drops a removed payer's share)
  const participantSet = new Set(members.filter(Boolean));
  for (const e of expenses) {
    if (e.paidBy) participantSet.add(e.paidBy);
  }
  const cleanMembers = participantSet.size > 0 ? Array.from(participantSet) : ["You"];
  const totalLocal = expenses.reduce((sum, e) => sum + e.amountLocal, 0);
  const perHeadLocal = totalLocal / cleanMembers.length;
  const balances = new Map<string, number>();
  for (const m of cleanMembers) balances.set(m, -perHeadLocal);
  for (const e of expenses) {
    balances.set(e.paidBy, (balances.get(e.paidBy) ?? -perHeadLocal) + e.amountLocal);
  }
  const debtors: Array<{ name: string; amt: number }> = [];
  const creditors: Array<{ name: string; amt: number }> = [];
  balances.forEach((bal, name) => {
    if (bal < -0.5) debtors.push({ name, amt: -bal });
    else if (bal > 0.5) creditors.push({ name, amt: bal });
  });
  debtors.sort((a, b) => b.amt - a.amt);
  creditors.sort((a, b) => b.amt - a.amt);

  const transfers: Array<{ from: string; to: string; amountLocal: number }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay >= 1) {
      transfers.push({ from: debtors[i].name, to: creditors[j].name, amountLocal: Math.round(pay) });
    }
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if (debtors[i].amt < 0.5) i++;
    if (creditors[j].amt < 0.5) j++;
  }

  return {
    totalLocal: Math.round(totalLocal),
    perHeadLocal: Math.round(perHeadLocal * 100) / 100,
    participants: cleanMembers,
    transfers,
  };
}
