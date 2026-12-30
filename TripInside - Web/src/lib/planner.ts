import { DESTINATIONS } from "../data/destinations";
import type { ActivityItem, BudgetTier, CityStop, Trip, TripStyle } from "../types";
import { compareTransitModes, findKnownCity } from "./routeCompare";
import { addDays, uid } from "./utils";

const TIER_MULTIPLIER: Record<BudgetTier, number> = {
  backpacker: 0.65,
  balanced: 1.0,
  comfort: 1.55,
};

const CITY_COLORS = ["#0B6E99", "#0F766E", "#D97706", "#4338CA"];

export type TravelerPersona = "solo" | "couple" | "friends" | "family" | "seniors";
export type DailyPace = "slow" | "balanced" | "packed";
export type PlannerRegion =
  | "Any"
  | "India"
  | "Asia"
  | "Europe"
  | "Middle East"
  | "Africa"
  | "Americas"
  | "Oceania";

export interface PlannerParams {
  title: string;
  homeCity?: string;
  region: PlannerRegion;
  style: TripStyle;
  tier: BudgetTier;
  days: number;
  travelers: number;
  startDate: string;
  authorName: string;
  persona?: TravelerPersona;
  pace?: DailyPace;
  preferences?: string[];
  preferPeacefulTransit?: boolean;
}

function shiftStartTime(hhmm: string, shiftHours: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const nextH = Math.max(6, Math.min(22, h + shiftHours));
  return `${String(nextH).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Deterministic, live-previewable multi-city Trip Blueprint generator.
 * Adapts city count, transit recommendations (via real Haversine compareTransitModes),
 * daily rhythm, personas, preferences, and checklists.
 */
export function generateSmartTrip(params: PlannerParams): Trip {
  const persona = params.persona ?? "couple";
  const pace = params.pace ?? "balanced";
  const prefs = params.preferences ?? [];
  const noEarly = prefs.includes("No early wakeups") || pace === "slow" || persona === "seniors";
  const vegFriendly = prefs.includes("Veg-friendly");
  const hiddenGems = prefs.includes("Hidden gems");

  const candidates = DESTINATIONS.filter(
    (d) => params.region === "Any" || d.region === params.region
  ).sort((a, b) => {
    const aScore =
      (a.tags.includes(params.style) ? 2.2 : 0) +
      (persona === "seniors" && a.tags.includes("relaxed") ? 1.2 : 0) +
      (persona === "friends" && a.tags.includes("adventure") ? 0.8 : 0) +
      a.rating * 0.25;
    const bScore =
      (b.tags.includes(params.style) ? 2.2 : 0) +
      (persona === "seniors" && b.tags.includes("relaxed") ? 1.2 : 0) +
      (persona === "friends" && b.tags.includes("adventure") ? 0.8 : 0) +
      b.rating * 0.25;
    return bScore - aScore;
  });

  const cityCount =
    pace === "slow"
      ? params.days >= 8
        ? 3
        : params.days >= 5
          ? 2
          : 1
      : params.days >= 7
        ? 3
        : params.days >= 4
          ? 2
          : 1;

  const chosen = candidates.slice(0, Math.min(cityCount, candidates.length));
  if (chosen.length === 0) chosen.push(DESTINATIONS[0]);

  const baseDaysPerCity = Math.floor(params.days / chosen.length);
  let remainder = params.days % chosen.length;
  const mult = TIER_MULTIPLIER[params.tier];

  const cities: CityStop[] = [];
  const activities: ActivityItem[] = [];
  let cursor = params.startDate;
  let estimatedTotalUsd = 0;

  const homeHub = params.homeCity ? findKnownCity(params.homeCity) : null;

  chosen.forEach((dest, idx) => {
    const stayDays = baseDaysPerCity + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
    const arrivalDate = cursor;
    const departureDate = addDays(arrivalDate, Math.max(0, stayDays - 1));
    cursor = addDays(departureDate, 1);

    const cityId = uid("city");
    cities.push({
      id: cityId,
      name: dest.name,
      country: dest.country,
      lat: dest.lat,
      lng: dest.lng,
      arrivalDate,
      departureDate,
      notes: `${dest.tagline} Best season: ${dest.bestSeason}.`,
      color: CITY_COLORS[idx % CITY_COLORS.length],
      heroTone: dest.gradient,
    });

    // Lodging scaled by persona & budget tier
    const rooms = persona === "solo" ? 1 : Math.ceil(params.travelers / 2);
    const nightlyUsd = Math.round(dest.avgDailyUsd * 0.48 * mult * rooms);
    const lodgingCost = nightlyUsd * stayDays;
    estimatedTotalUsd += lodgingCost;
    activities.push({
      id: uid("act"),
      cityId,
      dayIndex: 1,
      title: `${
        params.tier === "comfort"
          ? "Boutique Heritage"
          : params.tier === "backpacker"
            ? "Cozy Guesthouse / Hostel"
            : "Central Boutique"
      } Stay (${stayDays}n)`,
      category: "lodging",
      startTime: "14:00",
      endTime: "15:00",
      costUsd: lodgingCost,
      notes: `Estimated for ${params.travelers} traveler(s)${persona === "family" ? " (family-friendly area)" : ""}.`,
      location: dest.name,
      votes: 2,
    });

    // Real smart transit leg recommendation (Home -> Stop 1 or Stop N-1 -> Stop N)
    const fromPoint =
      idx === 0
        ? homeHub && homeHub.name.toLowerCase() !== dest.name.toLowerCase()
          ? homeHub
          : null
        : {
            name: chosen[idx - 1].name,
            country: chosen[idx - 1].country,
            lat: chosen[idx - 1].lat,
            lng: chosen[idx - 1].lng,
          };

    if (fromPoint) {
      const comparison = compareTransitModes(
        fromPoint,
        { name: dest.name, country: dest.country, lat: dest.lat, lng: dest.lng },
        arrivalDate,
        params.preferPeacefulTransit || persona === "seniors" ? "peace" : params.tier === "backpacker" ? "cost" : "balanced"
      );
      const best = comparison.bestOverall;
      const transitCost = best ? best.avgCostUsd * params.travelers : Math.round(65 * mult * params.travelers);
      estimatedTotalUsd += transitCost;
      const transitHrs = best ? Math.max(1, Math.round(best.inTransitHours)) : 3;
      activities.push({
        id: uid("act"),
        cityId,
        dayIndex: 1,
        title: `${best?.label ?? "Transit"}: ${fromPoint.name} → ${dest.name}`,
        category: "transit",
        startTime: noEarly ? "09:30" : "07:30",
        endTime: shiftStartTime(noEarly ? "09:30" : "07:30", Math.min(12, transitHrs)),
        costUsd: transitCost,
        notes: best
          ? `${best.bestClass} • Est. ${Math.round(comparison.roadKm)} km • ${best.verdict}`
          : "Estimated inter-city transit leg.",
        votes: 1,
      });
    }

    // Add curated highlights paced to user preferences
    const highlights = dest.highlights.filter((h) => h.category !== "lodging");
    const limit = pace === "slow" ? Math.min(2, highlights.length) : highlights.length;
    highlights.slice(0, limit).forEach((h, hIdx) => {
      const dayIdx = (hIdx % stayDays) + 1;
      const cost = Math.round(h.costUsd * mult * params.travelers);
      estimatedTotalUsd += cost;
      const shift = noEarly && h.startTime < "09:00" ? 2 : 0;
      const extraNote = [
        h.notes,
        vegFriendly && h.category === "food" ? "Ask for pure-veg / local plant-based options." : "",
        hiddenGems ? "Tip: wander 2 blocks off the main gate for quieter local views." : "",
      ]
        .filter(Boolean)
        .join(" ");

      activities.push({
        id: uid("act"),
        cityId,
        dayIndex: dayIdx,
        title: h.title,
        category: h.category,
        startTime: shiftStartTime(h.startTime, shift),
        endTime: shiftStartTime(h.endTime, shift),
        costUsd: cost,
        notes: extraNote,
        location: dest.name,
        votes: 1,
      });
    });
  });

  const endDate = addDays(params.startDate, Math.max(0, params.days - 1));
  const now = new Date().toISOString();

  const checklist = [
    { id: uid("chk"), label: "Confirm stays with free-cancellation window", done: false },
    { id: uid("chk"), label: "Check live Flight / Train / Bus fares via Inside Tools", done: false },
    ...(prefs.includes("Sunrise views")
      ? [{ id: uid("chk"), label: "Pack light morning layer for sunrise viewpoints", done: false }]
      : []),
    ...(persona === "family"
      ? [{ id: uid("chk"), label: "Pack snacks, basic meds & kids' essentials", done: false }]
      : []),
    ...(vegFriendly
      ? [{ id: uid("chk"), label: "Bookmark verified vegetarian cafés along route", done: false }]
      : []),
  ];

  return {
    id: uid("trip"),
    title: params.title.trim() || `${chosen.map((c) => c.name).join(" & ")} Blueprint`,
    subtitle: `${chosen.map((c) => c.name).join(" → ")} • ${params.days} days`,
    description: `Tailored ${pace} ${params.style} blueprint for ${persona} travelers (${params.tier} budget)${
      prefs.length ? ` • Priorities: ${prefs.join(", ")}` : ""
    }.`,
    startDate: params.startDate,
    endDate,
    budgetUsd: Math.round(estimatedTotalUsd * 1.12),
    travelers: params.travelers,
    style: params.style,
    isPublic: false,
    authorName: params.authorName || "Traveler",
    likes: 0,
    coverGradient: chosen[0].gradient,
    coverLabel: `${params.region === "Any" ? chosen[0].region : params.region} • ${chosen.length} ${chosen.length === 1 ? "City" : "Cities"}`,
    cities,
    activities,
    comments: [],
    checklist,
    createdAt: now,
    updatedAt: now,
  };
}
