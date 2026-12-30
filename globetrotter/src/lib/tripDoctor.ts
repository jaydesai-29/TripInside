import type { SplitExpense, Trip } from "../types";
import { daysBetween, getTripTotalSpentUsd, haversineKm } from "./utils";

export interface AuditFinding {
  id: string;
  severity: "critical" | "warning" | "tip";
  title: string;
  detail: string;
  deduction: number;
}

export interface TripAuditResult {
  score: number;
  label: "Trip-ready" | "Needs a tweak" | "Heavy risk";
  findings: AuditFinding[];
  stats: {
    overlaps: number;
    overpackedDays: number;
    openDays: number;
    missingLodging: number;
  };
}

function parseMinutes(hhmm: string): number | null {
  if (!hhmm || !hhmm.includes(":")) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

/**
 * Deterministic Itinerary Health Doctor:
 * Detects overlapping time slots, overpacked days, missing transit/lodging, and budget overruns.
 */
export function auditTrip(trip: Trip): TripAuditResult {
  const findings: AuditFinding[] = [];
  let overlaps = 0;
  let overpackedDays = 0;
  let openDays = 0;
  let missingLodging = 0;

  if (trip.cities.length === 0) {
    return {
      score: 40,
      label: "Needs a tweak",
      findings: [
        {
          id: "no-cities",
          severity: "critical",
          title: "No city stops added yet",
          detail: "Add at least one destination so TripInside can check pacing, transit, and safety.",
          deduction: 60,
        },
      ],
      stats: { overlaps: 0, overpackedDays: 0, openDays: 0, missingLodging: 0 },
    };
  }

  // 1. Check per-city overlaps, overpacked days, open days, and lodging
  trip.cities.forEach((city) => {
    const cityDays = daysBetween(city.arrivalDate, city.departureDate);
    const cityActs = trip.activities.filter((a) => a.cityId === city.id);
    const hasLodging = cityActs.some((a) => a.category === "lodging");

    if (cityDays >= 2 && !hasLodging) {
      missingLodging++;
      findings.push({
        id: `lodging-${city.id}`,
        severity: "warning",
        title: `No stay recorded for ${city.name}`,
        detail: `You're in ${city.name} for ${cityDays} days with no lodging item. Budget accuracy may be understated.`,
        deduction: 6,
      });
    }

    for (let d = 1; d <= cityDays; d++) {
      const dayActs = cityActs
        .filter((a) => a.dayIndex === d)
        .map((a) => ({
          ...a,
          s: parseMinutes(a.startTime),
          e: parseMinutes(a.endTime),
        }))
        .sort((a, b) => (a.s ?? 0) - (b.s ?? 0));

      if (dayActs.length === 0) {
        openDays++;
        findings.push({
          id: `open-${city.id}-${d}`,
          severity: "tip",
          title: `${city.name} Day ${d} is completely open`,
          detail: "Great for slow rest or buffer time — or drop in a neighborhood food walk.",
          deduction: 2,
        });
        continue;
      }

      let totalMinutes = 0;
      for (let i = 0; i < dayActs.length; i++) {
        const cur = dayActs[i];
        if (cur.s !== null && cur.e !== null && cur.e > cur.s) {
          totalMinutes += cur.e - cur.s;
        }
        if (i > 0) {
          const prev = dayActs[i - 1];
          if (
            prev.s !== null &&
            prev.e !== null &&
            cur.s !== null &&
            cur.e !== null &&
            cur.s < prev.e
          ) {
            overlaps++;
            findings.push({
              id: `overlap-${prev.id}-${cur.id}`,
              severity: "critical",
              title: `Time clash in ${city.name} (Day ${d})`,
              detail: `"${prev.title}" (${prev.startTime}–${prev.endTime}) overlaps with "${cur.title}" (${cur.startTime}–${cur.endTime}).`,
              deduction: 12,
            });
          }
        }
      }

      if (totalMinutes > 510) {
        overpackedDays++;
        findings.push({
          id: `pack-${city.id}-${d}`,
          severity: "warning",
          title: `${city.name} Day ${d} looks overpacked (${Math.round((totalMinutes / 60) * 10) / 10} hrs)`,
          detail: "Consider leaving 90+ minutes of transit and rest buffer to avoid travel fatigue.",
          deduction: 7,
        });
      }
    }
  });

  // 2. Long inter-city jumps without a transit entry
  for (let i = 1; i < trip.cities.length; i++) {
    const prev = trip.cities[i - 1];
    const next = trip.cities[i];
    const km = haversineKm(prev.lat, prev.lng, next.lat, next.lng);
    const hasTransit = trip.activities.some(
      (a) => a.cityId === next.id && a.category === "transit"
    );
    if (km > 350 && !hasTransit) {
      findings.push({
        id: `transit-${next.id}`,
        severity: "warning",
        title: `Missing transit leg: ${prev.name} → ${next.name} (${Math.round(km)} km)`,
        detail: "Add a train or flight item so travel time and ticket cost are included in your budget.",
        deduction: 8,
      });
    }
  }

  // 3. Budget overrun check
  const spent = getTripTotalSpentUsd(trip);
  if (trip.budgetUsd > 0 && spent > trip.budgetUsd) {
    const overPct = Math.round(((spent - trip.budgetUsd) / trip.budgetUsd) * 100);
    findings.push({
      id: "budget-over",
      severity: "critical",
      title: `Over budget by ${overPct}%`,
      detail: "Trim optional activities or adjust your target budget cap before booking.",
      deduction: Math.min(20, 8 + Math.round(overPct / 5)),
    });
  }

  const totalDeduction = findings.reduce((s, f) => s + f.deduction, 0);
  const score = Math.max(15, Math.min(100, 100 - totalDeduction));
  const label: TripAuditResult["label"] =
    score >= 82 ? "Trip-ready" : score >= 58 ? "Needs a tweak" : "Heavy risk";

  return {
    score,
    label,
    findings,
    stats: { overlaps, overpackedDays, openDays, missingLodging },
  };
}

export interface SettlementTransfer {
  from: string;
  to: string;
  amountUsd: number;
}

/**
 * Exact greedy min-cash-flow settlement algorithm for shared group expenses.
 */
export function computeSettlements(
  participants: string[],
  expenses: SplitExpense[]
): {
  totalUsd: number;
  sharePerPersonUsd: number;
  balances: Array<{ name: string; netUsd: number; paidUsd: number }>;
  transfers: SettlementTransfer[];
} {
  const cleanPeople = Array.from(new Set(participants.map((p) => p.trim()).filter(Boolean)));
  if (cleanPeople.length === 0) {
    return { totalUsd: 0, sharePerPersonUsd: 0, balances: [], transfers: [] };
  }

  const paidMap = new Map<string, number>();
  cleanPeople.forEach((p) => paidMap.set(p, 0));
  let totalUsd = 0;

  expenses.forEach((exp) => {
    totalUsd += exp.amountUsd;
    paidMap.set(exp.paidBy, (paidMap.get(exp.paidBy) ?? 0) + exp.amountUsd);
  });

  const sharePerPersonUsd = totalUsd / cleanPeople.length;
  const balances = cleanPeople.map((name) => {
    const paidUsd = paidMap.get(name) ?? 0;
    return { name, paidUsd, netUsd: paidUsd - sharePerPersonUsd };
  });

  const debtors = balances
    .filter((b) => b.netUsd < -0.01)
    .map((b) => ({ name: b.name, amt: -b.netUsd }))
    .sort((a, b) => b.amt - a.amt);
  const creditors = balances
    .filter((b) => b.netUsd > 0.01)
    .map((b) => ({ name: b.name, amt: b.netUsd }))
    .sort((a, b) => b.amt - a.amt);

  const transfers: SettlementTransfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const settle = Math.min(debtors[i].amt, creditors[j].amt);
    if (settle > 0.01) {
      transfers.push({
        from: debtors[i].name,
        to: creditors[j].name,
        amountUsd: Number(settle.toFixed(2)),
      });
    }
    debtors[i].amt -= settle;
    creditors[j].amt -= settle;
    if (debtors[i].amt <= 0.01) i++;
    if (creditors[j].amt <= 0.01) j++;
  }

  return { totalUsd, sharePerPersonUsd, balances, transfers };
}
